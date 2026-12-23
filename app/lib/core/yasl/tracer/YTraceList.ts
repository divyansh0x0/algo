import type { YGraphSnapshot } from "../natives/YGraphObj";
import type { YTreeSnapshot } from "../natives/YTreeObj";
import type { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import type { YTokenBinaryOp, YTokenUnaryOp } from "../YToken";
import {
    TracerType,
    type FunctionCallContext,
    type TraceSpan,
    type ValueOrigin,
    type YTracer,
    type YTracerArrayRead,
    type YTracerArraySwap,
    type YTracerArrayWrite,
    type YTracerAssignVariable,
    type YTracerBinaryOperation,
    type YTracerConditionEvaluation,
    type YTracerCopyValue,
    type YTracerDeclareVariable,
    type YTracerDecrementVariable,
    type YTracerExitScope,
    type YTracerGraphTraverse,
    type YTracerGraphUpdate,
    type YTracerIncrementVariable,
    type YTracerJump,
    type YTracerUnaryOperation,
} from "./YTracers";

export interface ArrayAccessMeta {
    index_var?: string;
    index_vars?: string[];
    index_expr?: string;
    previous_value?: YNativeValueWrapper;
    source?: ValueOrigin;
}

export interface ArraySwapMeta {
    index_var1?: string;
    index_var2?: string;
    index_vars1?: string[];
    index_vars2?: string[];
    index_expr1?: string;
    index_expr2?: string;
}

export class YTraceList {
    traces: YTracer[] = [];
    listener: ((trace: YTracer) => void) | null = null;
    private activeSpan: TraceSpan | undefined;
    private activeFnContext: FunctionCallContext | undefined;
    private activeInFunction = false;

    setActiveSpan(span: TraceSpan | undefined): void {
        this.activeSpan = span;
    }

    setActiveFnContext(ctx: FunctionCallContext | undefined, inFunction: boolean): void {
        this.activeFnContext = ctx;
        this.activeInFunction = inFunction;
    }

    get last() {
        return this.traces[this.traces.length - 1];
    }

    emitDeclareVariable(
        variable_name: string,
        line: number,
        assigned_value?: YNativeValueWrapper,
        meta?: { scope_depth?: number; source?: ValueOrigin },
    ) {
        this.emit({
            type: TracerType.DECLARE_VARIABLE,
            line,
            variable_name,
            assigned_value: assigned_value?.copy(),
            scope_depth: meta?.scope_depth,
            source: meta?.source ? { ...meta.source } : undefined,
        } as YTracerDeclareVariable);
    }

    emitAssignVariable(
        variable_name: string,
        value: YNativeValueWrapper,
        line: number,
        meta?: {
            previous_value?: YNativeValueWrapper;
            delta?: number;
            source?: ValueOrigin;
            scope_depth?: number;
        },
    ) {
        this.emit({
            type: TracerType.ASSIGN_VARIABLE,
            line,
            variable_name,
            value: value.copy(),
            previous_value: meta?.previous_value?.copy(),
            delta: meta?.delta,
            source: meta?.source ? { ...meta.source } : undefined,
            scope_depth: meta?.scope_depth,
        } as YTracerAssignVariable);
    }

    emitIncrementVariable(
        variable_name: string,
        delta: number,
        previous_value: number,
        value: number,
        line: number,
    ) {
        this.emit({
            type: TracerType.INCREMENT_VARIABLE,
            line,
            variable_name,
            delta,
            previous_value,
            value,
        } as YTracerIncrementVariable);
    }

    emitDecrementVariable(
        variable_name: string,
        delta: number,
        previous_value: number,
        value: number,
        line: number,
    ) {
        this.emit({
            type: TracerType.DECREMENT_VARIABLE,
            line,
            variable_name,
            delta,
            previous_value,
            value,
        } as YTracerDecrementVariable);
    }

    emitCopyValue(
        from: ValueOrigin,
        to: ValueOrigin,
        value: YNativeValueWrapper,
        line: number,
        previous_value?: YNativeValueWrapper,
    ) {
        this.emit({
            type: TracerType.COPY_VALUE,
            line,
            from: { ...from },
            to: { ...to },
            value: value.copy(),
            previous_value: previous_value?.copy(),
        } as YTracerCopyValue);
    }

    emitExitScope(scope_depth: number, line: number) {
        this.emit({
            type: TracerType.EXIT_SCOPE,
            line,
            scope_depth,
        } as YTracerExitScope);
    }

    emitBinaryOperation(
        operator: YTokenBinaryOp,
        left: YNativeValueWrapper,
        right: YNativeValueWrapper,
        result: YNativeValueWrapper,
        line: number,
    ) {
        this.emit({
            type: TracerType.BINARY_OPERATION,
            line,
            operator,
            left: left.copy(),
            right: right.copy(),
            result: result.copy(),
        } as YTracerBinaryOperation);
    }

    emitUnaryOperation(
        operator: YTokenUnaryOp,
        operand: YNativeValueWrapper,
        result: YNativeValueWrapper,
        line: number,
    ) {
        this.emit({
            type: TracerType.UNARY_OPERATION,
            line,
            operator,
            operand: operand.copy(),
            result: result.copy(),
        } as YTracerUnaryOperation);
    }

    emitArrayWrite(
        array_name: string,
        value: YNativeValueWrapper,
        line: number,
        index?: number,
        meta?: ArrayAccessMeta,
    ) {
        this.emit({
            type: TracerType.ARRAY_WRITE,
            array_name,
            value: value.copy(),
            index,
            index_var: meta?.index_var,
            index_vars: meta?.index_vars ? [...meta.index_vars] : undefined,
            index_expr: meta?.index_expr,
            previous_value: meta?.previous_value?.copy(),
            source: meta?.source ? { ...meta.source } : undefined,
            line,
        } as YTracerArrayWrite);
    }

    emitArrayRead(
        array_name: string,
        read_index: number,
        line: number,
        meta?: ArrayAccessMeta & { value?: YNativeValueWrapper },
    ) {
        this.emit({
            type: TracerType.ARRAY_READ,
            array_name,
            read_index,
            index_var: meta?.index_var,
            index_vars: meta?.index_vars ? [...meta.index_vars] : undefined,
            index_expr: meta?.index_expr,
            value: meta?.value?.copy(),
            line,
        } as YTracerArrayRead);
    }

    emitArraySwap(
        array_name: string,
        index1: number,
        index2: number,
        line: number,
        meta?: ArraySwapMeta,
    ) {
        this.emit({
            type: TracerType.ARRAY_SWAP,
            array_name,
            index1,
            index2,
            index_var1: meta?.index_var1,
            index_var2: meta?.index_var2,
            index_vars1: meta?.index_vars1 ? [...meta.index_vars1] : undefined,
            index_vars2: meta?.index_vars2 ? [...meta.index_vars2] : undefined,
            index_expr1: meta?.index_expr1,
            index_expr2: meta?.index_expr2,
            line,
        } as YTracerArraySwap);
    }

    emitJump(target_line: number, line: number) {
        this.emit({
            type: TracerType.JUMP,
            target_line,
            line,
        } as YTracerJump);
    }

    emitConditionEvaluation(condition_value: boolean, line: number) {
        this.emit({
            type: TracerType.CONDITION_EVALUATION,
            condition_value,
            line,
        } as YTracerConditionEvaluation);
    }

    emitGraphUpdate(
        graph_name: string,
        snapshot: YGraphSnapshot | YTreeSnapshot,
        is_tree: boolean,
        operation: string,
        line: number,
        active_node?: string,
        active_edge?: { from: string; to: string },
    ) {
        this.emit({
            type: TracerType.GRAPH_UPDATE,
            graph_name,
            snapshot: cloneGraphSnapshot(snapshot),
            is_tree,
            operation,
            active_node,
            active_edge: active_edge ? { ...active_edge } : undefined,
            line,
        } as YTracerGraphUpdate);
    }

    emitGraphTraverse(
        graph_name: string,
        from: string,
        to: string,
        operation: string,
        is_tree: boolean,
        snapshot: YGraphSnapshot | YTreeSnapshot,
        line: number,
    ) {
        this.emit({
            type: TracerType.GRAPH_TRAVERSE,
            graph_name,
            from,
            to,
            operation,
            is_tree,
            snapshot: cloneGraphSnapshot(snapshot),
            line,
        } as YTracerGraphTraverse);
    }

    setListener(param: (trace: YTracer) => void): void {
        this.listener = param;
    }

    private emit(trace: YTracer) {
        if (this.activeSpan && !trace.span) {
            trace.span = { ...this.activeSpan };
        }
        if (this.activeInFunction) {
            trace.in_function = true;
        }
        if (this.activeFnContext && !trace.fn_context) {
            trace.fn_context = {
                ...this.activeFnContext,
                lines: [...this.activeFnContext.lines],
            };
        }
        this.traces.push(trace);
        if (this.listener) {
            this.listener(trace);
        }
    }
}

function cloneGraphSnapshot(snapshot: YGraphSnapshot | YTreeSnapshot): YGraphSnapshot | YTreeSnapshot {
    const base: YGraphSnapshot = {
        bidirectional: snapshot.bidirectional,
        nodes: [...snapshot.nodes],
        edges: snapshot.edges.map(e => (e.weight !== undefined ? { from: e.from, to: e.to, weight: e.weight } : { from: e.from, to: e.to })),
    };
    if ("root" in snapshot) {
        return {
            ...base,
            root: snapshot.root,
            parents: snapshot.parents.map(([c, p]) => [c, p]),
        };
    }
    return base;
}
