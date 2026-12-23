/**
 * A tracer interface and enum for different tracer types. These tracers are used to
 * monitor the execution of YASL code, capturing events such as function calls,
 * returns, line executions, and exceptions.
 *
 * Each tracer will be used for visualization purpose.
 */
import type { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import type { YGraphSnapshot } from "../natives/YGraphObj";
import type { YTreeSnapshot } from "../natives/YTreeObj";
import type { YTokenBinaryOp, YTokenUnaryOp } from "../YToken";

export interface ValueOrigin {
    name: string;
    index?: number;
}

export enum TracerType {
    DECLARE_VARIABLE,
    DECLARE_FUNCTION,
    ASSIGN_VARIABLE,
    INCREMENT_VARIABLE,
    DECREMENT_VARIABLE,
    COPY_VALUE,

    BINARY_OPERATION,
    UNARY_OPERATION,

    CALL,
    RETURN,
    JUMP,

    ENTER_BLOCK,
    EXIT_BLOCK,
    EXIT_SCOPE,

    ARRAY_READ,
    ARRAY_WRITE,
    ARRAY_SWAP,

    GRAPH_UPDATE,
    GRAPH_TRAVERSE,

    CONDITION_EVALUATION,
    COMPARE,
}

export interface TraceSpan {
    line: number;
    startCol: number;
    endCol: number;
}

export interface FunctionCallContext {
    name: string;
    signature: string;
    lines: string[];
    activeLineOffset: number;
}

export interface YTracer {
    type: TracerType;
    line: number;
    span?: TraceSpan;
    in_function?: boolean;
    fn_context?: FunctionCallContext;
}

export interface YTracerDeclareVariable extends YTracer {
    type: TracerType.DECLARE_VARIABLE;
    line: number;
    variable_name: string;
    assigned_value?: YNativeValueWrapper;
    scope_depth?: number;
    source?: ValueOrigin;
}

export interface YTracerAssignVariable extends YTracer {
    type: TracerType.ASSIGN_VARIABLE;
    variable_name: string;
    value: YNativeValueWrapper;
    previous_value?: YNativeValueWrapper;
    delta?: number;
    source?: ValueOrigin;
    scope_depth?: number;
}

export interface YTracerIncrementVariable extends YTracer {
    type: TracerType.INCREMENT_VARIABLE;
    variable_name: string;
    delta: number;
    previous_value: number;
    value: number;
}

export interface YTracerDecrementVariable extends YTracer {
    type: TracerType.DECREMENT_VARIABLE;
    variable_name: string;
    delta: number;
    previous_value: number;
    value: number;
}

export interface YTracerCopyValue extends YTracer {
    type: TracerType.COPY_VALUE;
    from: ValueOrigin;
    to: ValueOrigin;
    value: YNativeValueWrapper;
    previous_value?: YNativeValueWrapper;
}

export interface YTracerExitScope extends YTracer {
    type: TracerType.EXIT_SCOPE;
    scope_depth: number;
}

export interface YTracerBinaryOperation extends YTracer {
    type: TracerType.BINARY_OPERATION;
    operator: YTokenBinaryOp;
    left: YNativeValueWrapper;
    right: YNativeValueWrapper;
    result: YNativeValueWrapper;
}

export interface YTracerUnaryOperation extends YTracer {
    type: TracerType.UNARY_OPERATION;
    operator: YTokenUnaryOp;
    operand: YNativeValueWrapper;
    result: YNativeValueWrapper;
}

export interface YTracerArrayWrite extends YTracer {
    type: TracerType.ARRAY_WRITE;
    array_name: string;
    value: YNativeValueWrapper;
    index?: number;
    index_var?: string;
    index_vars?: string[];
    index_expr?: string;
    previous_value?: YNativeValueWrapper;
    source?: ValueOrigin;
}

export interface YTracerArrayRead extends YTracer {
    type: TracerType.ARRAY_READ;
    array_name: string;
    read_index: number;
    index_var?: string;
    index_vars?: string[];
    index_expr?: string;
    value?: YNativeValueWrapper;
}

export interface YTracerArraySwap extends YTracer {
    type: TracerType.ARRAY_SWAP;
    array_name: string;
    index1: number;
    index2: number;
    index_var1?: string;
    index_var2?: string;
    index_vars1?: string[];
    index_vars2?: string[];
    index_expr1?: string;
    index_expr2?: string;
}

export interface YTracerJump extends YTracer {
    type: TracerType.JUMP;
    target_line: number;
}

export interface YTracerConditionEvaluation extends YTracer {
    type: TracerType.CONDITION_EVALUATION;
    condition_value: boolean;
}

export interface YTracerGraphUpdate extends YTracer {
    type: TracerType.GRAPH_UPDATE;
    graph_name: string;
    snapshot: YGraphSnapshot | YTreeSnapshot;
    is_tree: boolean;
    operation: string;
    active_node?: string;
    active_edge?: { from: string; to: string };
}

export interface YTracerGraphTraverse extends YTracer {
    type: TracerType.GRAPH_TRAVERSE;
    graph_name: string;
    from: string;
    to: string;
    operation: string;
    is_tree: boolean;
    snapshot: YGraphSnapshot | YTreeSnapshot;
}
