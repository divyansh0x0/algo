import type { ExpCallNode, YNode } from "../YNode";

export type YRuntimeErrorType =
    | "TypeError"
    | "ReferenceError"
    | "RuntimeError"
    | "ArityError";

export class YRuntimeError extends Error {
    constructor(
        message: string,
        public node: YNode | null = null,
        public kind: YRuntimeErrorType = "RuntimeError"
    ) {
        super(message);
        this.name = "YRuntimeError";
        Object.setPrototypeOf(this, YRuntimeError.prototype);
    }
}

export class YRuntimeContext {
    error: YRuntimeError | null = null;

    raise(error: YRuntimeError | { message: string; node: YNode | null; kind: YRuntimeErrorType }): void {
        if (!this.error) {
            this.error = error instanceof YRuntimeError
                ? error
                : new YRuntimeError(error.message, error.node, error.kind);
        }
    }

    hasError(): boolean {
        return this.error !== null;
    }

    raiseMethodNotFound(node: ExpCallNode): void {
        this.raise(new YRuntimeError("Method not found", node, "ReferenceError"));
    }

    getError(): YRuntimeError | null {
        return this.error;
    }
}
