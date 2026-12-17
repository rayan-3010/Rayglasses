import { MODEL_SIZE, LABEL_MAP, NUM_LABELS, zeros } from "../constants.js";
import { RecorderError } from "../errors.js";
import { fitBoard } from "./board.js";
// Model classes, in output order
const CLASS_SYMBOLS = [".", "P", "N", "B", "R", "Q", "K", "p", "n", "b", "r", "q", "k"];
const NUM_PROBS = 64 * CLASS_SYMBOLS.length;
// Region corners clockwise from the top left when rank 8 is at the top
const CORNERS = ["a8", "h8", "h1", "a1"];
// chesscam-mobilenetv4-320-v5-cal, a MobileNetV4 Conv-M model with baked temperature calibration (T = 1.8160, about
// 100 ms a frame on a Pixel 7a's CPU, 21.8 MB) that also gives each square's position, so the recorder can find the
// board itself. Pinned to a commit so a new upload cannot change the model under a deployed app.
export const DEFAULT_MODEL_URL = "https://huggingface.co/PBatch23888/chesscam-mobilenetv4/resolve/32f77664af84a98363d0b6e9988ebb3535fe59c2/chesscam-mobilenetv4-320-v5-cal-fp16.tflite";
// The LiteRT.js runtime must match the library exactly, so the dependency is pinned to this version
export const LITERT_VERSION = "2.6.0";
export const DEFAULT_WASM_URL = `https://cdn.jsdelivr.net/npm/@litertjs/core@${LITERT_VERSION}/wasm/`;
let canvas = null;
// Output order is up to the converter, so they are told apart by size
const toOutputs = (arrays) => {
    const probs = arrays.find((array) => array.length === NUM_PROBS);
    if (probs === undefined) {
        throw new Error("Model has no square probabilities");
    }
    return { probs, centroids: arrays.find((array) => array.length === 64 * 2) ?? null,
        positions: arrays.find((array) => array.length === 64 * 3) ?? null };
};
// The CPU model runs in a worker, as each run blocks its thread for the whole inference. The URL is relative to the
// built file, which bundlers (e.g. Vite, webpack) follow to bundle the worker.
const loadWorker = async (wasmUrl, modelUrl) => {
    const worker = new Worker(URL.createObjectURL(new Blob(
        // Ray glasses change: the page comes from the glasses, and a worker may only start from the page's own address
        [`import ${JSON.stringify(new URL("./worker.js", import.meta.url).href)}`], { type: "text/javascript" })), { type: "module" });
    const pending = new Map();
    let nextId = 0;
    // Set once the worker has stopped, so later runs fail rather than wait forever
    let stopped = null;
    const stop = (error) => {
        stopped = error;
        worker.terminate();
        pending.forEach(({ reject }) => {
            reject(error);
        });
        pending.clear();
    };
    worker.onmessage = (event) => {
        const response = event.data;
        const request = pending.get(response.id);
        pending.delete(response.id);
        if ("error" in response) {
            request?.reject(new Error(response.error));
        }
        else {
            request?.resolve(response.arrays);
        }
    };
    // e.g. the worker failed to start, or ran out of memory
    worker.onerror = (event) => {
        console.error("Piece detection worker failed", event.message);
        stop(new RecorderError("worker-stopped", event.message));
    };
    const send = (call, transfer = []) => {
        if (stopped !== null) {
            return Promise.reject(stopped);
        }
        const id = nextId++;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
            const request = { ...call, id };
            worker.postMessage(request, transfer);
        });
    };
    let warmup;
    try {
        // The worker's URL is not the page's, so the URLs are made absolute
        warmup = await send({ type: "load", wasmUrl: new URL(wasmUrl, document.baseURI).href,
            modelUrl: new URL(modelUrl, document.baseURI).href });
    }
    catch (error) {
        stop(error);
        throw error;
    }
    const locates = toOutputs(warmup).positions !== null;
    return {
        run: async (video, roi) => {
            const pixels = getPixels(video, roi);
            return toOutputs(await send({ type: "run", pixels }, [pixels.buffer]));
        },
        locates,
        delete: () => stop(new RecorderError("unloaded", "The model was unloaded"))
    };
};
let loaded = null;
const makeModel = (pieceModel) => {
    let current = pieceModel;
    return {
        locates: pieceModel.locates,
        detect: async (video, roi = null) => {
            if (current === null) {
                throw new RecorderError("not-ready", "The model is not loaded");
            }
            const { probs, centroids, positions } = await current.run(video, roi);
            const rect = roi ?? { x: 0, y: 0, width: video.videoWidth, height: video.videoHeight };
            return {
                update: toUpdate(probs),
                direction: (centroids === null) ? null : toDirection(centroids, rect.width, rect.height),
                board: (positions === null) ? null : fitBoard(positions, rect)
            };
        },
        delete: () => {
            const model = current;
            current = null;
            loaded = null;
            model?.delete();
        }
    };
};
// Loads the model on the CPU in a worker, warmed up so the first frame is quick. A page has one model: calling again
// gives the same one, until it is deleted.
export const loadModel = (options = {}) => {
    const modelUrl = options.modelUrl ?? DEFAULT_MODEL_URL;
    const wasmUrl = options.wasmUrl ?? DEFAULT_WASM_URL;
    const key = JSON.stringify([modelUrl, wasmUrl]);
    if (loaded !== null) {
        return (loaded.key === key) ? loaded.model
            : Promise.reject(new Error("A different model is already loaded; delete it first"));
    }
    const model = loadWorker(wasmUrl, modelUrl).then(makeModel);
    loaded = { key, model };
    void model.catch(() => {
        if (loaded?.model === model) {
            loaded = null;
        }
    });
    return model;
};
// RGBA bytes as the model takes them, viewing the canvas data without a copy.
const getPixels = (video, roi) => {
    if (canvas === null) {
        canvas = new OffscreenCanvas(MODEL_SIZE, MODEL_SIZE);
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx === null) {
        throw new Error("Canvas is not ready");
    }
    // The model was trained on square-resized images, so the aspect ratio is not kept
    ctx.imageSmoothingQuality = "high";
    if (roi === null) {
        ctx.drawImage(video, 0, 0, MODEL_SIZE, MODEL_SIZE);
    }
    else {
        // The whole frame is drawn, placed so that the region fills the canvas, rather than the region as a source
        // rectangle: Firefox takes a source rectangle in the video's stored pixels, before any rotation it is tagged with
        // (e.g. a phone video filmed upside down), and so reads the wrong part of the picture. Whatever of the region is
        // past the video's edges stays black, as in training.
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE);
        const sx = MODEL_SIZE / roi.width, sy = MODEL_SIZE / roi.height;
        ctx.drawImage(video, -roi.x * sx, -roi.y * sy, video.videoWidth * sx, video.videoHeight * sy);
    }
    const imageData = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE);
    return new Uint8Array(imageData.data.buffer);
};
// Direction of rank 8 in video pixels, from the attention centroids in FEN order (a8..h1).
// The centroids are pulled towards the board centre, so only the rank and file directions are used.
export const toDirection = (centroids, width, height) => {
    const up = [0, 0];
    const right = [0, 0];
    for (let i = 0; i < 64; i++) {
        const rank = 7 - Math.floor(i / 8) - 3.5;
        const file = (i % 8) - 3.5;
        const x = centroids[2 * i] * width;
        const y = centroids[2 * i + 1] * height;
        up[0] += rank * x;
        up[1] += rank * y;
        right[0] += file * x;
        right[1] += file * y;
    }
    // Camera images are never mirrored, so the a->h direction turned 90 degrees anticlockwise is also rank 8
    const upNorm = Math.hypot(up[0], up[1]) || 1;
    const rightNorm = Math.hypot(right[0], right[1]) || 1;
    return [up[0] / upNorm + right[1] / rightNorm, up[1] / upNorm - right[0] / rightNorm];
};
// Rank 8 direction -> square names of the region corners, clockwise from the top left
export const getOrientation = (direction) => {
    // Quarter turns clockwise from rank 8 at the top
    const turns = Math.round(Math.atan2(direction[0], -direction[1]) / (Math.PI / 2));
    return CORNERS.map((_, i) => CORNERS[(((i - turns) % 4) + 4) % 4]);
};
// Probabilities in FEN order (a8..h1) -> 64x13 state in square order (a1..h8)
export const toUpdate = (probs) => {
    const update = zeros(64, NUM_LABELS);
    for (let i = 0; i < 64; i++) {
        const rank = 7 - Math.floor(i / 8);
        const file = i % 8;
        const square = 8 * rank + file;
        for (let j = 0; j < CLASS_SYMBOLS.length; j++) {
            update[square][LABEL_MAP[CLASS_SYMBOLS[j]]] = probs[i * CLASS_SYMBOLS.length + j];
        }
    }
    return update;
};
