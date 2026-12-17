import { parseSan } from "../rules/san.js";
import { GameBoard, makeBoard } from "../chess/board.js";
import { getMovesPairs } from "../chess/moves.js";
import { BayesianTracker, DEFAULT_BAYESIAN_OPTIONS } from "./bayesianTracker.js";
// Tuned on the 95-game validation split and verified on the 78-game held-out test split (F2c):
// wider beam, larger margin, and no horizon cutoff keep the true line alive through brief occlusions.
const DEFAULT_BEAM_OPTIONS = { width: 8, margin: 60 };
export class BeamTracker {
    #options;
    #trackerOptions;
    // The game up to the moves that are final, and the histories on from it. Null until the first frame.
    #start = "";
    #final = [];
    #finalTimes = [];
    #histories = null;
    // The moves the app's game had when this tracker last checked or changed it, to see if anything else changed it
    #known = null;
    // The game last shown, as SAN with the provisional move, to show a change only once
    #shown = "";
    // Moves and replies from each position, by FEN, shared between histories
    #pairs = new Map();
    constructor(trackerOptions = {}, options = {}) {
        this.#options = { ...DEFAULT_BEAM_OPTIONS, ...options };
        this.#trackerOptions = { ...DEFAULT_BAYESIAN_OPTIONS, ...trackerOptions };
    }
    get histories() {
        return this.#histories ?? [];
    }
    // `update` is a 64x13 state in square order for one frame, `now` its time in ms, and `game` the game as it is
    // now. Returns the game to show, if it changed.
    update(update, now, game) {
        let histories = this.#histories;
        if (histories === null || game.start !== this.#start || game.moves !== this.#known) {
            histories = this.#restart(game);
        }
        const next = [];
        for (const history of histories) {
            const move = history.tracker.update(update, now, { movesPairs: history.movesPairs, position: history.position });
            history.score += history.tracker.frameLogLikelihood;
            if (move === null) {
                next.push(history);
            }
            else if (move.greedy) {
                history.greedy = move.san;
                next.push(history);
            }
            else {
                // Split: a copy plays the move, and this history goes on without it
                const played = history.tracker.clone();
                const share = history.tracker.exclude(move.san);
                const position = history.position.clone();
                const chessMove = parseSan(position, move.san);
                if (chessMove === undefined) {
                    throw new Error(`The tracker played ${move.san}, which is illegal here`);
                }
                position.play(chessMove);
                next.push({
                    sans: [...history.sans, move.san], times: [...history.times, now], position,
                    movesPairs: this.#movesPairs(position), tracker: played, score: history.score + Math.log(share), greedy: null
                });
                if (share < 1) {
                    history.score += Math.log(1 - share);
                    history.greedy = null;
                    next.push(history);
                }
            }
        }
        const kept = this.#prune(next);
        this.#finalise(kept);
        this.#histories = kept;
        const best = kept[0];
        const sans = [...this.#final, ...best.sans, ...((best.greedy === null) ? [] : [best.greedy])];
        const shown = sans.join(" ");
        if (shown === this.#shown) {
            return null;
        }
        this.#shown = shown;
        const board = new GameBoard(this.#start);
        for (const san of sans) {
            board.playSan(san);
        }
        this.#known = board.moves;
        const times = [...this.#finalTimes, ...best.times, ...((best.greedy === null) ? [] : [null])];
        return { board, times };
    }
    // One history from the app's game, all of whose moves are final
    #restart(game) {
        const board = makeBoard(game);
        this.#start = game.start;
        this.#final = board.history.map(({ san }) => san);
        this.#finalTimes = this.#final.map(() => null);
        this.#known = game.moves;
        this.#shown = this.#final.join(" ");
        const position = board.position.clone();
        return [{
                sans: [], times: [], position, movesPairs: this.#movesPairs(position),
                tracker: new BayesianTracker(this.#trackerOptions), score: 0, greedy: null
            }];
    }
    // The best histories, best first, one per position, with scores relative to the best
    #prune(histories) {
        histories.sort((a, b) => b.score - a.score);
        const margin = this.#options.margin;
        const seen = new Set();
        const kept = [];
        for (const history of histories) {
            const key = positionKey(history.position);
            if (seen.has(key) || history.score < histories[0].score - margin) {
                continue;
            }
            seen.add(key);
            kept.push(history);
            if (kept.length === this.#options.width)
                break;
        }
        const best = kept[0].score;
        for (const history of kept)
            history.score -= best;
        return kept;
    }
    // Moves every history has are final
    #finalise(histories) {
        let shared = 0;
        while (histories.every((h) => shared < h.sans.length && h.sans[shared] === histories[0].sans[shared])) {
            shared += 1;
        }
        if (shared === 0)
            return;
        this.#final.push(...histories[0].sans.slice(0, shared));
        this.#finalTimes.push(...histories[0].times.slice(0, shared));
        for (const history of histories) {
            history.sans = history.sans.slice(shared);
            history.times = history.times.slice(shared);
        }
    }
    #movesPairs(position) {
        const key = positionKey(position);
        let pairs = this.#pairs.get(key);
        if (pairs === undefined) {
            if (this.#pairs.size > 500)
                this.#pairs.clear();
            pairs = getMovesPairs(position);
            this.#pairs.set(key, pairs);
        }
        return pairs;
    }
}
// The position, without the move counters, which differ between move orders that reach it
const positionKey = (position) => position.fen().split(" ").slice(0, 4).join(" ");
