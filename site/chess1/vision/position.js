import { Board } from "../rules/board.js";
import { emptySetup, makeFen, Position } from "../rules/position.js";
import { EMPTY, LABEL_MAP, NUM_LABELS, PIECE_SYMBOLS, labelToPiece, zeros } from "../constants.js";
import { RecorderError } from "../errors.js";
import { videoReady } from "./video.js";
const NUM_FRAMES = 3;
const BLACK_KING = LABEL_MAP.k;
const WHITE_KING = LABEL_MAP.K;
// Kings are placed separately, so every board has exactly one of each
const OTHER_PIECES = Array.from({ length: NUM_LABELS }, (_, j) => j)
    .filter(j => j !== EMPTY && j !== BLACK_KING && j !== WHITE_KING);
// The two squares the model rates highest for the label, best first
const topTwoSquares = (state, label) => {
    let first = -1;
    let second = -1;
    for (let i = 0; i < 64; i++) {
        if (first === -1 || state[i][label] > state[first][label]) {
            second = first;
            first = i;
        }
        else if (second === -1 || state[i][label] > state[second][label]) {
            second = i;
        }
    }
    return [first, second];
};
// King squares with the highest combined score. Only a shared best square needs
// a runner-up, so the best pair always uses each king's best or second best square.
export const kingSquares = (state) => {
    const [black1, black2] = topTwoSquares(state, BLACK_KING);
    const [white1, white2] = topTwoSquares(state, WHITE_KING);
    if (black1 !== white1) {
        return [black1, white1];
    }
    const blackMoves = state[black2][BLACK_KING] + state[white1][WHITE_KING];
    const whiteMoves = state[black1][BLACK_KING] + state[white2][WHITE_KING];
    return (blackMoves > whiteMoves) ? [black2, white1] : [black1, white2];
};
// Model state -> most likely board, with exactly one king per side
export const stateToBoard = (state) => {
    const board = Board.empty();
    const [blackKing, whiteKing] = kingSquares(state);
    board.set(blackKing, labelToPiece(BLACK_KING));
    board.set(whiteKing, labelToPiece(WHITE_KING));
    // Then assign the remaining pieces
    for (let i = 0; i < 64; i++) {
        // Square has already been assigned
        if (board.has(i)) {
            continue;
        }
        const backRank = (i < 8) || (i >= 56);
        // A piece is only placed if the model rates it above an empty square
        let bestIdx = null;
        let bestScore = state[i][EMPTY];
        OTHER_PIECES.forEach(j => {
            if (backRank && (PIECE_SYMBOLS[j % 6] === "pawn")) {
                return;
            }
            const score = state[i][j];
            if (score > bestScore) {
                bestIdx = j;
                bestScore = score;
            }
        });
        if (bestIdx !== null) {
            board.set(i, labelToPiece(bestIdx));
        }
    }
    return board;
};
// Reads the position on the board, averaged over a few frames so one blurry frame doesn't decide it, with `turn` to
// move. Use it to start a game from a position other than the start.
export const readPosition = async (model, video, roi = null, turn = "white") => {
    const average = zeros(64, NUM_LABELS);
    for (let frame = 0; frame < NUM_FRAMES; frame++) {
        if (frame > 0) {
            await new Promise(requestAnimationFrame);
        }
        if (!videoReady(video)) {
            throw new RecorderError("not-ready", "The video has no frame to read");
        }
        const { update } = await model.detect(video, roi);
        for (let i = 0; i < 64; i++) {
            for (let j = 0; j < NUM_LABELS; j++) {
                average[i][j] += update[i][j] / NUM_FRAMES;
            }
        }
    }
    const setup = emptySetup();
    setup.board = stateToBoard(average);
    setup.turn = turn;
    const problem = Position.validate(setup);
    if (problem !== null) {
        return { ok: false, problem };
    }
    return { ok: true, fen: makeFen(setup) };
};
