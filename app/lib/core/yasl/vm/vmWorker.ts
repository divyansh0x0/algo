import { compileAndRunYasl } from "../runner";

interface WorkerRequest {
    code: string;
    maxSteps?: number;
}

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
    const { code, maxSteps } = event.data;
    const result = compileAndRunYasl(code, undefined, { maxSteps });
    self.postMessage(result);
});
