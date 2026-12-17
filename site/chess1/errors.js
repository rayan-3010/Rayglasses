export class RecorderError extends Error {
    code;
    constructor(code, message = code, options) {
        super(message, options);
        this.name = "RecorderError";
        this.code = code;
    }
}
export const toRecorderError = (error) => (error instanceof RecorderError) ? error
    : new RecorderError("detection-failed", (error instanceof Error) ? error.message : String(error), { cause: error });
