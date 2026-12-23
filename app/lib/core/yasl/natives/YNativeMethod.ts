import type { YTraceList } from "../tracer/YTraceList";
import type { YNativeValueWrapper } from "./YNativeValueWrapper";

export interface YNativeMethodContext {
    line: number;
    tracer: YTraceList;
    identifier?: string;
    argVars?: Array<string | undefined>;
    argVarLists?: string[][];
    argExprs?: Array<string | undefined>;
    error?: string;
}

export type YNativeMethod<T> = (target: T, args: YNativeValueWrapper[], context: YNativeMethodContext) => YNativeValueWrapper;