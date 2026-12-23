import type { YTokenBinaryOp, YTokenUnaryOp } from "../YToken";

export enum OpCode {
    LOAD_CONST = "LOAD_CONST",
    LOAD_VAR = "LOAD_VAR",
    STORE_VAR = "STORE_VAR",
    POP = "POP",
    DUP = "DUP",
    ENTER_SCOPE = "ENTER_SCOPE",
    EXIT_SCOPE = "EXIT_SCOPE",
    BINARY = "BINARY",
    UNARY = "UNARY",
    JUMP = "JUMP",
    JUMP_IF_FALSE = "JUMP_IF_FALSE",
    JUMP_IF_TRUE = "JUMP_IF_TRUE",
    MAKE_ARRAY = "MAKE_ARRAY",
    ARRAY_GET = "ARRAY_GET",
    ARRAY_SET = "ARRAY_SET",
    CALL = "CALL",
    CALL_METHOD = "CALL_METHOD",
    GET_PROP = "GET_PROP",
    DEF_FN = "DEF_FN",
    RET = "RET",
    PRINT = "PRINT",
    HALT = "HALT",
}

export type VMConstValue = string | number | boolean | null;

export interface SourceMapEntry {
    line: number;
    column: number;
    endLine: number;
    endColumn: number;
    startIndex: number;
    endIndex: number;
}

export interface IndexMeta {
    indexVar?: string;
    indexVars?: string[];
    indexExpr?: string;
}

export type Instruction =
    | { op: OpCode.LOAD_CONST; value: VMConstValue }
    | { op: OpCode.LOAD_VAR; name: string }
    | { op: OpCode.STORE_VAR; name: string; declare: boolean; isConst?: boolean; hidden?: boolean; incDelta?: number; deltaHint?: number }
    | { op: OpCode.POP }
    | { op: OpCode.DUP }
    | { op: OpCode.ENTER_SCOPE }
    | { op: OpCode.EXIT_SCOPE }
    | { op: OpCode.BINARY; operator: YTokenBinaryOp }
    | { op: OpCode.UNARY; operator: YTokenUnaryOp }
    | { op: OpCode.JUMP; target: number }
    | { op: OpCode.JUMP_IF_FALSE; target: number; keep?: boolean }
    | { op: OpCode.JUMP_IF_TRUE; target: number; keep?: boolean }
    | { op: OpCode.MAKE_ARRAY; count: number }
    | ({ op: OpCode.ARRAY_GET; arrayName?: string } & IndexMeta)
    | ({ op: OpCode.ARRAY_SET; arrayName?: string } & IndexMeta)
    | { op: OpCode.CALL; name: string; argCount: number }
    | {
        op: OpCode.CALL_METHOD;
        method: string;
        argCount: number;
        targetVar?: string;
        argVars?: Array<string | undefined>;
        argVarLists?: string[][];
        argExprs?: Array<string | undefined>;
    }
    | { op: OpCode.GET_PROP; name: string }
    | { op: OpCode.DEF_FN; name: string; params: string[]; entryIp: number; startLine?: number; endLine?: number }
    | { op: OpCode.RET }
    | { op: OpCode.PRINT; argCount: number }
    | { op: OpCode.HALT };

export interface CompiledProgram {
    instructions: Instruction[];
    sourceMap: SourceMapEntry[];
}
