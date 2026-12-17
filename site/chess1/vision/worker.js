// Runs the model on the CPU, off the main thread. A CPU run blocks its thread for the whole
// inference (about 0.2 s with threads and 1.2 s without on a desktop), which would freeze the page.
import { loadAndCompile, loadLiteRt, supportsFeature, Tensor } from "../litert/core.js";
import { MODEL_SIZE } from "../constants.js";
const INPUT_SHAPE = [1, MODEL_SIZE, MODEL_SIZE, 4];
// More threads were slower on a Pixel 7a (8 cores): 4 threads took 67 ms a frame and 8 took 92-100 ms
const MAX_THREADS = 4;
let model = null;
// Requests are handled one at a time, so runs never overlap on the model
let queue = Promise.resolve();
const run = async (pixels) => {
    if (model === null) {
        throw new Error("Piece detection is not ready");
    }
    const input = new Tensor(pixels, INPUT_SHAPE);
    let outputs;
    try {
        outputs = await model.run(input);
    }
    finally {
        input.delete();
    }
    return outputs.map((output) => {
        try {
            return output.toTypedArray();
        }
        finally {
            output.delete();
        }
    });
};
// LiteRT.js's runtime is an Emscripten script made for a page, so it is patched to run in a module worker
const patchRuntime = (wasmUrl) => {
    const scope = self;
    // The last runtime script run, which its threads start from
    let runtimeUrl = "";
    // LiteRT.js runs the runtime with importScripts, which module workers do not allow, so it is fetched
    // and run globally instead. The fetch must be synchronous, as LiteRT.js does not wait for importScripts.
    scope.importScripts = (...urls) => {
        for (const url of urls) {
            const request = new XMLHttpRequest();
            request.open("GET", url, false);
            request.send();
            if (request.status !== 200) {
                throw new Error(`Unable to load ${url} (${request.status})`);
            }
            runtimeUrl = url;
            // Called through globalThis, so the script's top-level vars become globals, as with importScripts
            // biome-ignore lint/security/noGlobalEval: runs LiteRT.js's own runtime script
            globalThis.eval(`${request.responseText}\n//# sourceURL=${url}`);
        }
    };
    // In a worker, the runtime looks for its .wasm next to the running script, which is this file
    scope.Module = { locateFile: (path) => new URL(path, wasmUrl).href };
    // and starts its threads from this file too, so they are pointed at the runtime
    const NativeWorker = scope.Worker;
    scope.Worker = class extends NativeWorker {
        constructor(url, options) {
            super((options?.name === "em-pthread") ? runtimeUrl : url, options);
        }
    };
};
const load = async (wasmUrl, modelUrl) => {
    patchRuntime(wasmUrl);
    // Threads need SharedArrayBuffer (a cross-origin isolated page) and relaxed SIMD, and start their workers from the
    // runtime's script, which a browser only allows from the page's origin, so a runtime on a CDN runs on one thread
    const sameOrigin = new URL(wasmUrl).origin === self.location.origin;
    const threaded = crossOriginIsolated && sameOrigin && await supportsFeature("relaxedSimd");
    await loadLiteRt(wasmUrl, { jspi: !threaded && "Suspending" in WebAssembly, threads: threaded });
    model = await loadAndCompile(modelUrl, {
        accelerator: "wasm",
        cpuOptions: { numThreads: threaded ? Math.min(MAX_THREADS, navigator.hardwareConcurrency) : 1 }
    });
    // Warm up, so the first frame is not slow; return the outputs so loadModel can see whether the model locates
    return run(new Uint8Array(MODEL_SIZE * MODEL_SIZE * 4));
};
self.onmessage = (event) => {
    const request = event.data;
    queue = queue
        .then(() => (request.type === "load") ? load(request.wasmUrl, request.modelUrl) : run(request.pixels))
        .then((arrays) => {
        const response = { id: request.id, arrays };
        self.postMessage(response, { transfer: arrays.map((array) => array.buffer) });
    })
        .catch((error) => {
        const response = { id: request.id, error: (error instanceof Error) ? error.message : String(error) };
        self.postMessage(response);
    });
};
