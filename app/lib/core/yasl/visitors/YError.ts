import { YRuntimeError } from "../tracer/YRuntimeError";

export class YError extends YRuntimeError {
    constructor(message: string) {
        super(message, null, "RuntimeError");
        this.name = "YError";
        Object.setPrototypeOf(this, YError.prototype);
    }
}
