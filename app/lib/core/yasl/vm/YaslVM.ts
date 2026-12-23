import { OpCode, type CompiledProgram, type Instruction } from "../compiler/Bytecode";
import { YArrayObj } from "../natives/YArrayObj";
import { YGraphObj, type YGraphSnapshot } from "../natives/YGraphObj";
import { YTreeObj, type YTreeSnapshot } from "../natives/YTreeObj";
import { createYNativeFunctions, type YNativeFunction } from "../natives/YNativeFunction";
import { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import { YArrayNativeMethods } from "../natives/methods/YArrayNativeMethods";
import { YGraphNativeMethods } from "../natives/methods/YGraphNativeMethods";
import { YTreeNativeMethods } from "../natives/methods/YTreeNativeMethods";
import { YTraceList } from "../tracer/YTraceList";
import type { ValueOrigin, YTracer } from "../tracer/YTracers";
import type { YStdIO } from "../visitors/YStdIO";
import { YTokenType } from "../YToken";

export interface VMFlags {
    halted: boolean;
    zero: boolean;
    negative: boolean;
    error: string | null;
}

export interface VMFunction {
    name: string;
    params: string[];
    entryIp: number;
    startLine: number;
    endLine: number;
}

export interface VMCallFrame {
    name: string;
    returnIp: number;
    returnScopeId: number;
    returnLine: number;
}

interface VMScope {
    id: number;
    parentId: number | null;
    vars: Map<string, YNativeValueWrapper>;
    consts: Set<string>;
}

interface VarUndoRecord {
    scopeId: number;
    name: string;
    existed: boolean;
    prevValue?: YNativeValueWrapper;
    prevConst: boolean;
}

interface ArrayUndoRecord {
    array: YArrayObj;
    prevItems: YNativeValueWrapper[];
}

interface GraphUndoRecord {
    graph: YGraphObj;
    prevSnapshot: YGraphSnapshot;
}

interface TreeUndoRecord {
    tree: YTreeObj;
    prevSnapshot: YTreeSnapshot;
}

interface UndoEntry {
    prevIp: number;
    prevFlags: VMFlags;
    prevScopeId: number;
    stackPushed: number;
    stackPopped: YNativeValueWrapper[];
    originsPopped: Array<ValueOrigin | null>;
    varChanges: VarUndoRecord[];
    arrayChanges: ArrayUndoRecord[];
    graphChanges: GraphUndoRecord[];
    treeChanges: TreeUndoRecord[];
    createdScopeId: number | null;
    removedScopes: VMScope[];
    pushedFrame: boolean;
    poppedFrame: VMCallFrame | null;
    prevFn: { name: string; fn: VMFunction | undefined } | null;
    prevTraceCount: number;
    prevOutputCount: number;
}

export interface VMSnapshot {
    ip: number;
    sp: number;
    line: number;
    column: number;
    steps: number;
    halted: boolean;
    error: string | null;
    flags: VMFlags;
    variables: Record<string, string>;
    callStack: Array<{ name: string; returnLine: number }>;
    traces: YTracer[];
    output: string[];
}

export interface YaslVMOptions {
    stdIO?: YStdIO;
    maxSteps?: number;
    sourceCode?: string;
}

function isTruthy(val: YNativeValueWrapper): boolean {
    if (val.isBoolean()) return val.value;
    if (val.isNull()) return false;
    if (val.isNumber()) return val.value !== 0;
    if (val.isString()) return val.value.length > 0;
    return true;
}

const MUTATING_ARRAY_METHODS = new Set([
    "swap",
    "push",
    "pop",
    "insert",
    "remove",
    "reverse",
    "clear",
]);

const MUTATING_GRAPH_METHODS = new Set([
    "addNode",
    "addEdge",
    "attach",
    "removeNode",
    "removeEdge",
]);

const MUTATING_TREE_METHODS = new Set([
    "setRoot",
    "addChild",
    "attach",
    "removeNode",
]);

function formatValueForWatch(val: YNativeValueWrapper): string {
    if (val.isNull()) return "null";
    if (val.isArray() || val.isGraph() || val.isTree()) return val.value.toString();
    return String(val.value);
}

export class YaslVM {
    private ip = 0;
    private stack: YNativeValueWrapper[] = [];
    private originStack: Array<ValueOrigin | null> = [];
    private callStack: VMCallFrame[] = [];
    private scopes = new Map<number, VMScope>();
    private nextScopeId = 1;
    private currentScopeId = 0;
    private functions = new Map<string, VMFunction>();
    private flags: VMFlags = { halted: false, zero: false, negative: false, error: null };
    private steps = 0;
    private readonly maxSteps: number;
    private undoLog: UndoEntry[] = [];
    private traceList = new YTraceList();
    private outputLines: string[] = [];
    private readonly stdIO: YStdIO;
    private readonly nativeFunctions: Record<string, YNativeFunction>;
    private readonly sourceLines: string[];

    constructor(
        private readonly program: CompiledProgram,
        options: YaslVMOptions = {},
    ) {
        this.maxSteps = options.maxSteps ?? 50_000;
        this.sourceLines = options.sourceCode ? options.sourceCode.split(/\r?\n/) : [];
        const userIo = options.stdIO;
        this.stdIO = {
            write: (text: string) => {
                this.outputLines.push(text);
                userIo?.write(text);
            },
            read: () => userIo?.read() ?? "",
        };
        this.nativeFunctions = createYNativeFunctions(this.stdIO);
        this.scopes.set(0, { id: 0, parentId: null, vars: new Map(), consts: new Set() });
    }

    get isHalted(): boolean {
        return this.flags.halted;
    }

    get canStepBack(): boolean {
        return this.undoLog.length > 0;
    }

    getTracers(): YTraceList {
        return this.traceList;
    }

    getOutput(): string[] {
        return [...this.outputLines];
    }

    getCurrentLine(): number {
        return this.program.sourceMap[this.ip]?.line ?? 0;
    }

    snapshot(): VMSnapshot {
        const loc = this.program.sourceMap[this.ip] ?? { line: 0, column: 0 };
        const variables: Record<string, string> = {};
        const chain: VMScope[] = [];
        let sid: number | null = this.currentScopeId;
        while (sid !== null) {
            const scope = this.scopes.get(sid);
            if (!scope) break;
            chain.push(scope);
            sid = scope.parentId;
        }
        // Walk from root to current so inner variables shadow outer ones cleanly
        for (let i = chain.length - 1; i >= 0; i--) {
            for (const [k, v] of chain[i]!.vars.entries()) {
                if (!k.startsWith("__")) {
                    variables[k] = formatValueForWatch(v);
                }
            }
        }

        return {
            ip: this.ip,
            sp: this.stack.length,
            line: loc.line,
            column: loc.column,
            steps: this.steps,
            halted: this.flags.halted,
            error: this.flags.error,
            flags: { ...this.flags },
            variables,
            callStack: this.callStack.map(frame => ({ name: frame.name, returnLine: frame.returnLine })),
            traces: [...this.traceList.traces],
            output: [...this.outputLines],
        };
    }

    run(): VMSnapshot {
        while (!this.flags.halted) {
            this.step();
        }
        return this.snapshot();
    }

    step(): boolean {
        if (this.flags.halted) return false;
        if (this.steps >= this.maxSteps) {
            this.flags.halted = true;
            this.flags.error = `Execution stopped: exceeded maximum step limit (${this.maxSteps})`;
            throw new Error(this.flags.error);
        }

        const inst = this.program.instructions[this.ip];
        if (!inst) {
            this.flags.halted = true;
            return false;
        }

        const loc = this.program.sourceMap[this.ip];
        const line = loc?.line ?? 0;
        this.traceList.setActiveSpan(
            loc
                ? {
                    line: loc.line,
                    startCol: loc.column,
                    endCol: loc.endLine === loc.line ? Math.max(loc.column + 1, loc.endColumn) : loc.column + 1,
                }
                : undefined,
        );
        const topFrame = this.callStack[this.callStack.length - 1];
        if (topFrame) {
            const fn = this.functions.get(topFrame.name);
            if (fn && this.sourceLines.length > 0 && fn.endLine >= fn.startLine) {
                const rawLines = this.sourceLines.slice(fn.startLine, fn.endLine + 1);
                const maxLines = 8;
                const trimmed = rawLines.length > maxLines ? [...rawLines.slice(0, maxLines - 1), "..."] : rawLines;
                this.traceList.setActiveFnContext(
                    {
                        name: fn.name,
                        signature: `fn ${fn.name}(${fn.params.join(", ")})`,
                        lines: trimmed,
                        activeLineOffset: Math.max(0, Math.min(trimmed.length - 1, line - fn.startLine)),
                    },
                    true,
                );
            } else {
                this.traceList.setActiveFnContext(
                    {
                        name: topFrame.name,
                        signature: `fn ${topFrame.name}(...)`,
                        lines: [],
                        activeLineOffset: 0,
                    },
                    true,
                );
            }
        } else {
            this.traceList.setActiveFnContext(undefined, false);
        }
        const undo: UndoEntry = {
            prevIp: this.ip,
            prevFlags: { ...this.flags },
            prevScopeId: this.currentScopeId,
            stackPushed: 0,
            stackPopped: [],
            originsPopped: [],
            varChanges: [],
            arrayChanges: [],
            graphChanges: [],
            treeChanges: [],
            createdScopeId: null,
            removedScopes: [],
            pushedFrame: false,
            poppedFrame: null,
            prevFn: null,
            prevTraceCount: this.traceList.traces.length,
            prevOutputCount: this.outputLines.length,
        };

        try {
            this.execute(inst, line, undo);
            this.steps++;
            this.undoLog.push(undo);
            return true;
        } catch (err) {
            this.flags.halted = true;
            this.flags.error = err instanceof Error ? err.message : String(err);
            throw err;
        }
    }

    stepBack(): boolean {
        const undo = this.undoLog.pop();
        if (!undo) return false;

        this.ip = undo.prevIp;
        this.flags = { ...undo.prevFlags };
        this.steps = Math.max(0, this.steps - 1);

        // Undo stack pushes then restore popped values
        for (let i = 0; i < undo.stackPushed; i++) {
            this.stack.pop();
            this.originStack.pop();
        }
        for (let i = undo.stackPopped.length - 1; i >= 0; i--) {
            this.stack.push(undo.stackPopped[i]!);
            this.originStack.push(undo.originsPopped[i] ?? null);
        }

        // Restore removed scopes before restoring vars inside them
        for (const scope of undo.removedScopes) {
            this.scopes.set(scope.id, scope);
        }
        if (undo.createdScopeId !== null) {
            this.scopes.delete(undo.createdScopeId);
        }
        this.currentScopeId = undo.prevScopeId;

        // Restore variable bindings
        for (let i = undo.varChanges.length - 1; i >= 0; i--) {
            const change = undo.varChanges[i]!;
            const scope = this.scopes.get(change.scopeId);
            if (!scope) continue;
            if (!change.existed) {
                scope.vars.delete(change.name);
                scope.consts.delete(change.name);
            } else {
                scope.vars.set(change.name, change.prevValue!);
                if (change.prevConst) {
                    scope.consts.add(change.name);
                } else {
                    scope.consts.delete(change.name);
                }
            }
        }

        // Restore mutated array contents in-place so shared refs stay valid
        for (let i = undo.arrayChanges.length - 1; i >= 0; i--) {
            const rec = undo.arrayChanges[i]!;
            rec.array.clear();
            for (const item of rec.prevItems) {
                rec.array.push(item);
            }
        }

        for (let i = undo.graphChanges.length - 1; i >= 0; i--) {
            const rec = undo.graphChanges[i]!;
            rec.graph.restoreSnapshot(rec.prevSnapshot);
        }

        for (let i = undo.treeChanges.length - 1; i >= 0; i--) {
            const rec = undo.treeChanges[i]!;
            rec.tree.restoreSnapshot(rec.prevSnapshot);
        }

        // Restore call stack
        if (undo.pushedFrame) {
            this.callStack.pop();
        }
        if (undo.poppedFrame) {
            this.callStack.push(undo.poppedFrame);
        }

        // Restore function definitions
        if (undo.prevFn) {
            if (undo.prevFn.fn) {
                this.functions.set(undo.prevFn.name, undo.prevFn.fn);
            } else {
                this.functions.delete(undo.prevFn.name);
            }
        }

        // Truncate traces and output lines emitted by this step
        if (this.traceList.traces.length > undo.prevTraceCount) {
            this.traceList.traces.length = undo.prevTraceCount;
        }
        if (this.outputLines.length > undo.prevOutputCount) {
            this.outputLines.length = undo.prevOutputCount;
        }

        return true;
    }

    private push(val: YNativeValueWrapper, undo: UndoEntry, origin: ValueOrigin | null = null): void {
        this.stack.push(val);
        this.originStack.push(origin);
        undo.stackPushed++;
    }

    private pop(undo: UndoEntry): YNativeValueWrapper {
        return this.popWithOrigin(undo).value;
    }

    private popWithOrigin(undo: UndoEntry): { value: YNativeValueWrapper; origin: ValueOrigin | null } {
        const val = this.stack.pop();
        const origin = this.originStack.pop() ?? null;
        if (val === undefined) {
            throw new Error("VM stack underflow");
        }
        undo.stackPopped.push(val);
        undo.originsPopped.push(origin);
        return { value: val, origin };
    }

    private getScopeDepth(scopeId: number): number {
        let depth = 0;
        let sid: number | null = scopeId;
        while (sid !== null && sid !== 0) {
            depth++;
            sid = this.scopes.get(sid)?.parentId ?? null;
        }
        return depth;
    }

    private findScopeWithVar(name: string): VMScope | null {
        let sid: number | null = this.currentScopeId;
        while (sid !== null) {
            const scope = this.scopes.get(sid);
            if (!scope) return null;
            if (scope.vars.has(name)) return scope;
            sid = scope.parentId;
        }
        return null;
    }

    private recordArrayState(arr: YArrayObj, undo: UndoEntry): void {
        undo.arrayChanges.push({
            array: arr,
            prevItems: arr.getArray().map(item => item.copy()),
        });
    }

    private updateNumericFlags(val: YNativeValueWrapper): void {
        if (val.isNumber()) {
            this.flags.zero = val.value === 0;
            this.flags.negative = val.value < 0;
        } else if (val.isBoolean()) {
            this.flags.zero = !val.value;
            this.flags.negative = false;
        }
    }

    private execute(inst: Instruction, line: number, undo: UndoEntry): void {
        switch (inst.op) {
            case OpCode.LOAD_CONST:
                this.push(new YNativeValueWrapper(inst.value), undo);
                this.ip++;
                break;

            case OpCode.LOAD_VAR: {
                const scope = this.findScopeWithVar(inst.name);
                if (!scope) {
                    throw new Error(`Undefined variable '${inst.name}'`);
                }
                const val = scope.vars.get(inst.name)!;
                const origin: ValueOrigin | null = inst.name.startsWith("__") ? null : { name: inst.name };
                this.push(val, undo, origin);
                this.ip++;
                break;
            }

            case OpCode.STORE_VAR: {
                const { value: val, origin: rawOrigin } = this.popWithOrigin(undo);
                const source = rawOrigin && rawOrigin.name !== inst.name ? rawOrigin : undefined;
                if (inst.declare) {
                    const scope = this.scopes.get(this.currentScopeId)!;
                    const existed = scope.vars.has(inst.name);
                    undo.varChanges.push({
                        scopeId: scope.id,
                        name: inst.name,
                        existed,
                        prevValue: existed ? scope.vars.get(inst.name) : undefined,
                        prevConst: scope.consts.has(inst.name),
                    });
                    scope.vars.set(inst.name, val);
                    if (inst.isConst) {
                        scope.consts.add(inst.name);
                    }
                    if (!inst.hidden) {
                        const scopeDepth = this.getScopeDepth(scope.id);
                        if (source && !val.isArray()) {
                            // Spawn the box empty first, then fly the copied value into it.
                            this.traceList.emitDeclareVariable(inst.name, line, YNativeValueWrapper.NULL, {
                                scope_depth: scopeDepth,
                                source,
                            });
                            this.traceList.emitCopyValue(source, { name: inst.name }, val, line, YNativeValueWrapper.NULL);
                        } else {
                            this.traceList.emitDeclareVariable(inst.name, line, val, {
                                scope_depth: scopeDepth,
                                source,
                            });
                        }
                    }
                } else {
                    const scope = this.findScopeWithVar(inst.name);
                    if (!scope) {
                        throw new Error(`Cannot assign to undefined variable '${inst.name}'`);
                    }
                    if (scope.consts.has(inst.name)) {
                        throw new Error(`Cannot reassign const binding '${inst.name}'`);
                    }
                    const prevValue = scope.vars.get(inst.name);
                    undo.varChanges.push({
                        scopeId: scope.id,
                        name: inst.name,
                        existed: true,
                        prevValue,
                        prevConst: false,
                    });
                    scope.vars.set(inst.name, val);
                    if (!inst.hidden) {
                        const scopeDepth = this.getScopeDepth(scope.id);
                        const explicitDelta = inst.incDelta ?? inst.deltaHint;
                        if (
                            explicitDelta !== undefined
                            && prevValue?.isNumber()
                            && val.isNumber()
                            && explicitDelta !== 0
                        ) {
                            const delta = val.value - prevValue.value;
                            if (delta > 0) {
                                this.traceList.emitIncrementVariable(inst.name, delta, prevValue.value, val.value, line);
                            } else if (delta < 0) {
                                this.traceList.emitDecrementVariable(inst.name, Math.abs(delta), prevValue.value, val.value, line);
                            } else {
                                this.traceList.emitAssignVariable(inst.name, val, line, { previous_value: prevValue, scope_depth: scopeDepth });
                            }
                        } else if (source && !val.isArray()) {
                            this.traceList.emitCopyValue(source, { name: inst.name }, val, line, prevValue);
                        } else {
                            this.traceList.emitAssignVariable(inst.name, val, line, {
                                previous_value: prevValue,
                                source,
                                scope_depth: scopeDepth,
                            });
                        }
                    }
                }
                this.ip++;
                break;
            }

            case OpCode.POP:
                this.pop(undo);
                this.ip++;
                break;

            case OpCode.DUP: {
                const top = this.stack[this.stack.length - 1];
                const topOrigin = this.originStack[this.originStack.length - 1] ?? null;
                if (top === undefined) {
                    throw new Error("VM stack underflow on DUP");
                }
                this.push(top, undo, topOrigin);
                this.ip++;
                break;
            }

            case OpCode.ENTER_SCOPE: {
                const newId = this.nextScopeId++;
                this.scopes.set(newId, {
                    id: newId,
                    parentId: this.currentScopeId,
                    vars: new Map(),
                    consts: new Set(),
                });
                undo.createdScopeId = newId;
                this.currentScopeId = newId;
                this.ip++;
                break;
            }

            case OpCode.EXIT_SCOPE: {
                if (this.currentScopeId === 0) {
                    this.ip++;
                    break;
                }
                const exitingDepth = this.getScopeDepth(this.currentScopeId);
                const scope = this.scopes.get(this.currentScopeId);
                if (scope) {
                    undo.removedScopes.push(scope);
                    this.scopes.delete(scope.id);
                    this.currentScopeId = scope.parentId ?? 0;
                    this.traceList.emitExitScope(exitingDepth, line);
                }
                this.ip++;
                break;
            }

            case OpCode.UNARY: {
                const operand = this.pop(undo);
                let result: YNativeValueWrapper;
                switch (inst.operator) {
                    case YTokenType.MINUS:
                        if (!operand.isNumber()) throw new Error("Unary '-' expects a number");
                        result = new YNativeValueWrapper(-operand.value);
                        break;
                    case YTokenType.BIT_NOT:
                        if (!operand.isNumber()) throw new Error("Unary '~' expects a number");
                        result = new YNativeValueWrapper(~operand.value);
                        break;
                    case YTokenType.NEGATE:
                    case YTokenType.NOT:
                        result = new YNativeValueWrapper(!isTruthy(operand));
                        break;
                    default:
                        throw new Error("Unsupported unary operator");
                }
                this.updateNumericFlags(result);
                this.push(result, undo);
                this.ip++;
                break;
            }

            case OpCode.BINARY: {
                const right = this.pop(undo);
                const left = this.pop(undo);
                const result = this.evalBinary(inst.operator, left, right);
                this.updateNumericFlags(result);
                this.push(result, undo);
                this.ip++;
                break;
            }

            case OpCode.JUMP:
                this.ip = inst.target;
                break;

            case OpCode.JUMP_IF_FALSE: {
                const cond = inst.keep ? this.stack[this.stack.length - 1] : this.pop(undo);
                if (!cond) throw new Error("VM stack underflow on JUMP_IF_FALSE");
                const truth = isTruthy(cond);
                this.flags.zero = !truth;
                this.ip = truth ? this.ip + 1 : inst.target;
                break;
            }

            case OpCode.JUMP_IF_TRUE: {
                const cond = inst.keep ? this.stack[this.stack.length - 1] : this.pop(undo);
                if (!cond) throw new Error("VM stack underflow on JUMP_IF_TRUE");
                const truth = isTruthy(cond);
                this.flags.zero = !truth;
                this.ip = truth ? inst.target : this.ip + 1;
                break;
            }

            case OpCode.MAKE_ARRAY: {
                const items: YNativeValueWrapper[] = new Array(inst.count);
                for (let i = inst.count - 1; i >= 0; i--) {
                    items[i] = this.pop(undo);
                }
                this.push(new YNativeValueWrapper(new YArrayObj(items)), undo);
                this.ip++;
                break;
            }

            case OpCode.ARRAY_GET: {
                const idx = this.pop(undo);
                const target = this.pop(undo);
                if (!target.isArray()) {
                    throw new Error("Cannot index a non-array value");
                }
                if (!idx.isNumber() || !Number.isInteger(idx.value)) {
                    throw new Error("Array index must be an integer");
                }
                const val = target.value.get(idx.value);
                const origin: ValueOrigin | null = inst.arrayName && !inst.arrayName.startsWith("__")
                    ? { name: inst.arrayName, index: idx.value }
                    : null;
                if (inst.arrayName && !inst.arrayName.startsWith("__")) {
                    this.traceList.emitArrayRead(inst.arrayName, idx.value, line, {
                        index_var: inst.indexVar,
                        index_vars: inst.indexVars,
                        index_expr: inst.indexExpr,
                        value: val,
                    });
                }
                this.push(val, undo, origin);
                this.ip++;
                break;
            }

            case OpCode.ARRAY_SET: {
                const { value, origin: rawOrigin } = this.popWithOrigin(undo);
                const idx = this.pop(undo);
                const target = this.pop(undo);
                if (!target.isArray()) {
                    throw new Error("Cannot assign index on a non-array value");
                }
                if (!idx.isNumber() || !Number.isInteger(idx.value)) {
                    throw new Error("Array index must be an integer");
                }
                const prevVal = target.value.get(idx.value).copy();
                this.recordArrayState(target.value, undo);
                target.value.set(idx.value, value);
                if (inst.arrayName && !inst.arrayName.startsWith("__")) {
                    const source = rawOrigin && (rawOrigin.name !== inst.arrayName || rawOrigin.index !== idx.value)
                        ? rawOrigin
                        : undefined;
                    this.traceList.emitArrayWrite(inst.arrayName, new YNativeValueWrapper(target.value), line, idx.value, {
                        index_var: inst.indexVar,
                        index_vars: inst.indexVars,
                        index_expr: inst.indexExpr,
                        previous_value: prevVal,
                        source,
                    });
                    if (source && !value.isArray()) {
                        this.traceList.emitCopyValue(source, { name: inst.arrayName, index: idx.value }, value, line, prevVal);
                    }
                }
                this.push(value, undo);
                this.ip++;
                break;
            }

            case OpCode.PRINT: {
                const args: YNativeValueWrapper[] = new Array(inst.argCount);
                for (let i = inst.argCount - 1; i >= 0; i--) {
                    args[i] = this.pop(undo);
                }
                const res = this.nativeFunctions.print!(...args);
                this.push(res, undo);
                this.ip++;
                break;
            }

            case OpCode.CALL: {
                const args: YNativeValueWrapper[] = new Array(inst.argCount);
                for (let i = inst.argCount - 1; i >= 0; i--) {
                    args[i] = this.pop(undo);
                }
                const fn = this.functions.get(inst.name);
                if (fn) {
                    if (args.length !== fn.params.length) {
                        throw new Error(`Function '${fn.name}' expects ${fn.params.length} arguments, got ${args.length}`);
                    }
                    const frame: VMCallFrame = {
                        name: fn.name,
                        returnIp: this.ip + 1,
                        returnScopeId: this.currentScopeId,
                        returnLine: line,
                    };
                    this.callStack.push(frame);
                    undo.pushedFrame = true;

                    const fnScopeId = this.nextScopeId++;
                    const vars = new Map<string, YNativeValueWrapper>();
                    for (let i = 0; i < fn.params.length; i++) {
                        vars.set(fn.params[i]!, args[i]!);
                    }
                    this.scopes.set(fnScopeId, { id: fnScopeId, parentId: 0, vars, consts: new Set() });
                    undo.createdScopeId = fnScopeId;
                    this.currentScopeId = fnScopeId;
                    this.ip = fn.entryIp;
                    break;
                }

                const nativeFn = this.nativeFunctions[inst.name];
                if (nativeFn) {
                    const res = nativeFn(...args);
                    this.push(res, undo);
                    this.ip++;
                    break;
                }

                throw new Error(`Unknown function '${inst.name}'`);
            }

            case OpCode.CALL_METHOD: {
                const args: YNativeValueWrapper[] = new Array(inst.argCount);
                for (let i = inst.argCount - 1; i >= 0; i--) {
                    args[i] = this.pop(undo);
                }
                const target = this.pop(undo);
                const methodCtx = {
                    tracer: this.traceList,
                    line,
                    identifier: inst.targetVar,
                    argVars: inst.argVars,
                    argVarLists: inst.argVarLists,
                    argExprs: inst.argExprs,
                };
                if (target.isArray()) {
                    if (MUTATING_ARRAY_METHODS.has(inst.method)) {
                        this.recordArrayState(target.value, undo);
                    }
                    const result = YArrayNativeMethods.call(inst.method, target.value, args, methodCtx);
                    this.push(result, undo);
                    this.ip++;
                    break;
                }
                if (target.value instanceof YTreeObj) {
                    if (MUTATING_TREE_METHODS.has(inst.method)) {
                        undo.treeChanges.push({ tree: target.value, prevSnapshot: target.value.getSnapshot() });
                    }
                    const result = YTreeNativeMethods.call(inst.method, target.value, args, methodCtx);
                    this.push(result, undo);
                    this.ip++;
                    break;
                }
                if (target.value instanceof YGraphObj) {
                    if (MUTATING_GRAPH_METHODS.has(inst.method)) {
                        undo.graphChanges.push({ graph: target.value, prevSnapshot: target.value.getSnapshot() });
                    }
                    const result = YGraphNativeMethods.call(inst.method, target.value, args, methodCtx);
                    this.push(result, undo);
                    this.ip++;
                    break;
                }
                throw new Error(`Method '${inst.method}' is only supported on arrays, graphs, and trees`);
            }

            case OpCode.GET_PROP: {
                const target = this.pop(undo);
                if (target.isArray() && inst.name === "length") {
                    this.push(new YNativeValueWrapper(target.value.length()), undo);
                    this.ip++;
                    break;
                }
                if ((target.isGraph() || target.isTree()) && inst.name === "length") {
                    this.push(new YNativeValueWrapper(target.value.size()), undo);
                    this.ip++;
                    break;
                }
                throw new Error(`Property '${inst.name}' does not exist`);
            }

            case OpCode.DEF_FN:
                undo.prevFn = { name: inst.name, fn: this.functions.get(inst.name) };
                this.functions.set(inst.name, {
                    name: inst.name,
                    params: inst.params,
                    entryIp: inst.entryIp,
                    startLine: inst.startLine ?? line,
                    endLine: inst.endLine ?? line,
                });
                this.ip++;
                break;

            case OpCode.RET: {
                const frame = this.callStack.pop();
                if (!frame) {
                    this.flags.halted = true;
                    break;
                }
                undo.poppedFrame = frame;
                // Remove scopes created inside this call frame up to returnScopeId
                let sid: number | null = this.currentScopeId;
                while (sid !== null && sid !== 0 && sid !== frame.returnScopeId) {
                    const scope = this.scopes.get(sid);
                    if (!scope) break;
                    undo.removedScopes.push(scope);
                    this.scopes.delete(sid);
                    sid = scope.parentId;
                }
                this.currentScopeId = frame.returnScopeId;
                this.ip = frame.returnIp;
                break;
            }

            case OpCode.HALT:
                this.flags.halted = true;
                break;
        }
    }

    private evalBinary(op: YTokenType, left: YNativeValueWrapper, right: YNativeValueWrapper): YNativeValueWrapper {
        switch (op) {
            case YTokenType.PLUS:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value + right.value);
                }
                if (left.isString() && right.isString()) {
                    return new YNativeValueWrapper(left.value + right.value);
                }
                if (left.isString() || right.isString()) {
                    return new YNativeValueWrapper(String(left.value ?? "null") + String(right.value ?? "null"));
                }
                break;
            case YTokenType.MINUS:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value - right.value);
                }
                break;
            case YTokenType.MULTIPLY:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value * right.value);
                }
                if (left.isString() && right.isNumber()) {
                    if (!Number.isInteger(right.value) || right.value < 0) {
                        throw new Error("String repeat count must be a non-negative integer");
                    }
                    return new YNativeValueWrapper(left.value.repeat(right.value));
                }
                break;
            case YTokenType.DIVIDE:
                if (left.isNumber() && right.isNumber()) {
                    if (right.value === 0) throw new Error("Division by zero");
                    return new YNativeValueWrapper(left.value / right.value);
                }
                break;
            case YTokenType.MODULO:
                if (left.isNumber() && right.isNumber()) {
                    if (right.value === 0) throw new Error("Division by zero");
                    return new YNativeValueWrapper(left.value % right.value);
                }
                break;
            case YTokenType.POWER:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value ** right.value);
                }
                break;
            case YTokenType.BIT_AND:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value & right.value);
                }
                break;
            case YTokenType.BIT_OR:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value | right.value);
                }
                break;
            case YTokenType.BIT_XOR:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value ^ right.value);
                }
                break;
            case YTokenType.BIT_SHIFT_LEFT:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value << right.value);
                }
                break;
            case YTokenType.BIT_SHIFT_RIGHT:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value >> right.value);
                }
                break;
            case YTokenType.EQUAL_EQUAL:
                return new YNativeValueWrapper(left.value === right.value);
            case YTokenType.NOT_EQUAL:
                return new YNativeValueWrapper(left.value !== right.value);
            case YTokenType.LESS_THAN:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value < right.value);
                }
                if (left.isString() && right.isString()) {
                    return new YNativeValueWrapper(left.value < right.value);
                }
                break;
            case YTokenType.LESS_THAN_EQUAL_TO:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value <= right.value);
                }
                if (left.isString() && right.isString()) {
                    return new YNativeValueWrapper(left.value <= right.value);
                }
                break;
            case YTokenType.GREATER_THAN:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value > right.value);
                }
                if (left.isString() && right.isString()) {
                    return new YNativeValueWrapper(left.value > right.value);
                }
                break;
            case YTokenType.GREATER_THAN_EQUAL_TO:
                if (left.isNumber() && right.isNumber()) {
                    return new YNativeValueWrapper(left.value >= right.value);
                }
                if (left.isString() && right.isString()) {
                    return new YNativeValueWrapper(left.value >= right.value);
                }
                break;
            case YTokenType.AND:
                return new YNativeValueWrapper(isTruthy(left) && isTruthy(right));
            case YTokenType.OR:
                return new YNativeValueWrapper(isTruthy(left) || isTruthy(right));
        }
        throw new Error(`Invalid binary operation '${op}'`);
    }
}
