import { compileAndRunYasl, type YaslRunResult } from "../runner";

export interface YaslWorkerHandle {
    promise: Promise<YaslRunResult>;
    cancel: () => void;
}

export function runYaslInWorker(code: string, maxSteps = 50_000): YaslWorkerHandle {
    if (typeof Worker === "undefined") {
        return {
            promise: Promise.resolve(compileAndRunYasl(code, undefined, { maxSteps })),
            cancel: () => {},
        };
    }

    const worker = new Worker(new URL("./vmWorker.ts", import.meta.url), { type: "module" });
    let settled = false;
    let rejectPromise: ((err: Error) => void) | null = null;

    const promise = new Promise<YaslRunResult>((resolve, reject) => {
        rejectPromise = reject;
        worker.addEventListener("message", (event: MessageEvent<YaslRunResult>) => {
            if (settled) return;
            settled = true;
            worker.terminate();
            resolve(event.data);
        });
        worker.addEventListener("error", (event: ErrorEvent) => {
            if (settled) return;
            settled = true;
            worker.terminate();
            reject(new Error(event.message || "Worker execution failed"));
        });
        worker.postMessage({ code, maxSteps });
    });

    return {
        promise,
        cancel: () => {
            if (settled) return;
            settled = true;
            worker.terminate();
            rejectPromise?.(new Error("Execution cancelled"));
        },
    };
}
