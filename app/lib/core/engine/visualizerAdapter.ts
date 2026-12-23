import type { YNativeValueWrapper } from "../yasl";
import {
    TracerType,
    type TraceSpan,
    type YTracer,
    type YTracerArrayRead,
    type YTracerArraySwap,
    type YTracerArrayWrite,
    type YTracerAssignVariable,
    type YTracerCopyValue,
    type YTracerDeclareVariable,
    type YTracerDecrementVariable,
    type YTracerGraphTraverse,
    type YTracerGraphUpdate,
    type YTracerIncrementVariable,
} from "../yasl/tracer/YTracers";
import type { YGraphSnapshot } from "../yasl/natives/YGraphObj";
import type { YTreeSnapshot } from "../yasl/natives/YTreeObj";
import type {
    ArrayHighlightState,
    FunctionCalloutSpec,
    IndexLinkSpec,
    ValueTarget,
    VisualGraphSnapshot,
    VisualMemoryVar,
    VisualValueType,
} from "./visualizer";

export type VisualCommand =
    | {
        kind: "setVar";
        name: string;
        value: VisualValueType;
        isScalar: boolean;
        scopeDepth: number;
        activePaths?: number[][];
        highlights?: ArrayHighlightState[];
        indexLink?: IndexLinkSpec;
    }
    | {
        kind: "removeVar";
        name: string;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "slideVar";
        name: string;
        fromValue: number;
        toValue: number;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "copyValue";
        from: ValueTarget;
        to: ValueTarget;
        value: VisualValueType;
        prevValue?: VisualValueType;
        writeDestination?: boolean;
        restoreDestinationValue?: VisualValueType;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "swapArray";
        name: string;
        index1: number;
        index2: number;
        useTempBox?: boolean;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "setGraph";
        name: string;
        snapshot: VisualGraphSnapshot;
        activeNode?: string;
        activeEdge?: { from: string; to: string };
        operationLabel?: string;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "traverseGraph";
        name: string;
        from: string;
        to: string;
        operation: string;
        snapshot: VisualGraphSnapshot;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "highlight";
        indexLink?: IndexLinkSpec;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "batch";
        commands: VisualCommand[];
        indexLinks?: IndexLinkSpec[];
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "none";
        highlights?: ArrayHighlightState[];
    };

export interface VisualSceneSnapshot {
    stepIndex: number;
    line: number;
    span?: TraceSpan;
    description: string;
    inFunction?: boolean;
    fnCallout?: {
        target: ValueTarget;
        spec: FunctionCalloutSpec;
    };
    command: VisualCommand;
    reverseCommand: VisualCommand;
    vars: VisualMemoryVar[];
}

const SWAP_FN_CALLOUT: FunctionCalloutSpec = {
    title: "fn swap(arr, i, j)",
    lines: [
        "let tmp = arr[i]",
        "arr[i] = arr[j]",
        "arr[j] = tmp",
    ],
    activeLineOffset: 0,
};

function formatShortVal(value: VisualValueType): string {
    if (value === null) return "null";
    if (Array.isArray(value)) return `[${value.map(formatShortVal).join(", ")}]`;
    return String(value);
}

function formatTargetLabel(target: ValueTarget): string {
    if (!target.path || target.path.length === 0) return target.name;
    return `${target.name}${target.path.map(i => `[${i}]`).join("")}`;
}

function describeCommand(command: VisualCommand, trace: YTracer): string {
    switch (command.kind) {
        case "setVar": {
            if (trace.type === TracerType.ARRAY_WRITE) {
                const idx = (trace as YTracerArrayWrite).index;
                return idx !== undefined
                    ? `Write ${command.name}[${idx}]`
                    : `Update ${command.name}`;
            }
            const verb = trace.type === TracerType.DECLARE_VARIABLE ? "Declare" : "Set";
            return `${verb} ${command.name} = ${formatShortVal(command.value)}`;
        }
        case "removeVar":
            return `Remove ${command.name}`;
        case "slideVar": {
            const verb = command.toValue >= command.fromValue ? "Increment" : "Decrement";
            return `${verb} ${command.name} (${command.fromValue} → ${command.toValue})`;
        }
        case "copyValue":
            return `Copy ${formatTargetLabel(command.from)} → ${formatTargetLabel(command.to)} (${formatShortVal(command.value)})`;
        case "swapArray":
            return `Call swap(${command.name}, ${command.index1}, ${command.index2})`;
        case "setGraph": {
            const label = command.snapshot.isTree ? "Tree" : "Graph";
            return command.operationLabel
                ? `${label} ${command.name}.${command.operationLabel}()`
                : `Set ${label} ${command.name}`;
        }
        case "traverseGraph":
            return `${command.name}: ${command.from} → ${command.to} (${command.operation})`;
        case "highlight": {
            const link = command.indexLink;
            if (!link) return "Highlight";
            const expr = link.indexExpr ? `${link.indexExpr} = ${link.index}` : String(link.index);
            return `Read ${link.arrayName}[${expr}]`;
        }
        case "batch":
            return `Step (${command.commands.length} updates)`;
        case "none":
            return "";
    }
}

function cloneVisualValue(value: VisualValueType): VisualValueType {
    if (Array.isArray(value)) {
        return value.map(cloneVisualValue);
    }
    return value;
}

function resolveNativeWrapper(wrapper: YNativeValueWrapper | undefined): VisualValueType {
    if (!wrapper) return null;
    if (wrapper.isArray()) {
        return wrapper.value.getArray().map(resolveNativeWrapper);
    }
    const raw = wrapper.value;
    if (raw === null || typeof raw === "boolean" || typeof raw === "string" || typeof raw === "number") {
        return raw;
    }
    return String(raw);
}

function originToTarget(origin: { name: string; index?: number }): ValueTarget {
    return {
        name: origin.name,
        path: origin.index !== undefined ? [origin.index] : [],
    };
}

function readTargetValue(state: Map<string, VisualMemoryVar>, target: ValueTarget): VisualValueType {
    const entry = state.get(target.name);
    if (!entry) return null;
    let cursor: VisualValueType = entry.value;
    for (const idx of target.path ?? []) {
        if (!Array.isArray(cursor)) return null;
        cursor = cursor[idx] ?? null;
    }
    return cloneVisualValue(cursor);
}

function writeTargetValue(state: Map<string, VisualMemoryVar>, target: ValueTarget, value: VisualValueType): void {
    const entry = state.get(target.name);
    if (!entry) return;
    const path = target.path ?? [];
    if (path.length === 0) {
        entry.value = cloneVisualValue(value);
        return;
    }
    let cursor: VisualValueType = entry.value;
    for (let i = 0; i < path.length - 1; i++) {
        if (!Array.isArray(cursor)) return;
        cursor = cursor[path[i]!]!;
    }
    if (Array.isArray(cursor)) {
        cursor[path[path.length - 1]!] = cloneVisualValue(value);
    }
}

function clearHighlights(state: Map<string, VisualMemoryVar>): void {
    for (const entry of state.values()) {
        entry.activePaths = [];
    }
}

function cloneHighlights(state: Map<string, VisualMemoryVar>): ArrayHighlightState[] {
    const out: ArrayHighlightState[] = [];
    for (const entry of state.values()) {
        if (entry.activePaths.length > 0) {
            out.push({
                name: entry.name,
                paths: entry.activePaths.map(p => [...p]),
            });
        }
    }
    return out;
}

function toVisualGraphSnapshot(snapshot: YGraphSnapshot | YTreeSnapshot, isTree: boolean): VisualGraphSnapshot {
    return {
        bidirectional: snapshot.bidirectional,
        isTree,
        root: "root" in snapshot ? snapshot.root : null,
        nodes: [...snapshot.nodes],
        edges: snapshot.edges.map(e => (e.weight !== undefined ? { from: e.from, to: e.to, weight: e.weight } : { from: e.from, to: e.to })),
    };
}

function cloneVisualGraphSnapshot(snapshot: VisualGraphSnapshot): VisualGraphSnapshot {
    return {
        bidirectional: snapshot.bidirectional,
        isTree: snapshot.isTree,
        root: snapshot.root,
        nodes: [...snapshot.nodes],
        edges: snapshot.edges.map(e => (e.weight !== undefined ? { from: e.from, to: e.to, weight: e.weight } : { from: e.from, to: e.to })),
        visitedNodes: snapshot.visitedNodes ? [...snapshot.visitedNodes] : undefined,
        visitedEdges: snapshot.visitedEdges ? snapshot.visitedEdges.map(e => ({ from: e.from, to: e.to })) : undefined,
    };
}

function cloneVarSnapshots(state: Map<string, VisualMemoryVar>): VisualMemoryVar[] {
    const out: VisualMemoryVar[] = [];
    for (const entry of state.values()) {
        out.push({
            name: entry.name,
            value: cloneVisualValue(entry.value),
            isScalar: entry.isScalar,
            scopeDepth: entry.scopeDepth,
            activePaths: entry.activePaths.map(p => [...p]),
            graph: entry.graph ? cloneVisualGraphSnapshot(entry.graph) : undefined,
        });
    }
    return out;
}

export function traceToVisualCommand(trace: YTracer): VisualCommand {
    switch (trace.type) {
        case TracerType.DECLARE_VARIABLE: {
            const decl = trace as YTracerDeclareVariable;
            if (decl.assigned_value?.isGraph()) {
                return {
                    kind: "setGraph",
                    name: decl.variable_name,
                    snapshot: toVisualGraphSnapshot(decl.assigned_value.value.getSnapshot(), false),
                };
            }
            if (decl.assigned_value?.isTree()) {
                return {
                    kind: "setGraph",
                    name: decl.variable_name,
                    snapshot: toVisualGraphSnapshot(decl.assigned_value.value.getSnapshot(), true),
                };
            }
            const value = resolveNativeWrapper(decl.assigned_value);
            return {
                kind: "setVar",
                name: decl.variable_name,
                value,
                isScalar: !Array.isArray(value),
                scopeDepth: decl.scope_depth ?? 0,
            };
        }
        case TracerType.ASSIGN_VARIABLE: {
            const assign = trace as YTracerAssignVariable;
            if (assign.value.isGraph()) {
                return {
                    kind: "setGraph",
                    name: assign.variable_name,
                    snapshot: toVisualGraphSnapshot(assign.value.value.getSnapshot(), false),
                };
            }
            if (assign.value.isTree()) {
                return {
                    kind: "setGraph",
                    name: assign.variable_name,
                    snapshot: toVisualGraphSnapshot(assign.value.value.getSnapshot(), true),
                };
            }
            const value = resolveNativeWrapper(assign.value);
            return {
                kind: "setVar",
                name: assign.variable_name,
                value,
                isScalar: !Array.isArray(value),
                scopeDepth: assign.scope_depth ?? 0,
            };
        }
        case TracerType.GRAPH_UPDATE: {
            const upd = trace as YTracerGraphUpdate;
            return {
                kind: "setGraph",
                name: upd.graph_name,
                snapshot: toVisualGraphSnapshot(upd.snapshot, upd.is_tree),
                activeNode: upd.active_node,
                activeEdge: upd.active_edge ? { ...upd.active_edge } : undefined,
                operationLabel: upd.operation,
            };
        }
        case TracerType.GRAPH_TRAVERSE: {
            const tr = trace as YTracerGraphTraverse;
            return {
                kind: "traverseGraph",
                name: tr.graph_name,
                from: tr.from,
                to: tr.to,
                operation: tr.operation,
                snapshot: toVisualGraphSnapshot(tr.snapshot, tr.is_tree),
            };
        }
        case TracerType.INCREMENT_VARIABLE: {
            const inc = trace as YTracerIncrementVariable;
            return {
                kind: "slideVar",
                name: inc.variable_name,
                fromValue: inc.previous_value,
                toValue: inc.value,
            };
        }
        case TracerType.DECREMENT_VARIABLE: {
            const dec = trace as YTracerDecrementVariable;
            return {
                kind: "slideVar",
                name: dec.variable_name,
                fromValue: dec.previous_value,
                toValue: dec.value,
            };
        }
        case TracerType.COPY_VALUE: {
            const copy = trace as YTracerCopyValue;
            return {
                kind: "copyValue",
                from: originToTarget(copy.from),
                to: originToTarget(copy.to),
                value: resolveNativeWrapper(copy.value),
                prevValue: copy.previous_value ? resolveNativeWrapper(copy.previous_value) : undefined,
            };
        }
        case TracerType.ARRAY_READ: {
            const read = trace as YTracerArrayRead;
            if (typeof read.array_name !== "string" || !Number.isInteger(read.read_index)) {
                return { kind: "none" };
            }
            const highlights: ArrayHighlightState[] = [
                { name: read.array_name, paths: [[read.read_index]] },
            ];
            for (const v of read.index_vars ?? []) {
                highlights.push({ name: v, paths: [[]] });
            }
            return {
                kind: "highlight",
                highlights,
                indexLink: (read.index_var || read.index_expr)
                    ? {
                        arrayName: read.array_name,
                        index: read.read_index,
                        indexVar: read.index_var,
                        indexVars: read.index_vars,
                        indexExpr: read.index_expr,
                        role: "read",
                    }
                    : undefined,
            };
        }
        case TracerType.ARRAY_WRITE: {
            const write = trace as YTracerArrayWrite;
            if (typeof write.array_name !== "string" || !write.value || !write.value.isArray()) {
                return { kind: "none" };
            }
            const values = write.value.value.getArray().map(resolveNativeWrapper);
            const activePaths = write.index !== undefined && Number.isInteger(write.index) && write.index >= 0
                ? [[write.index]]
                : [];
            return {
                kind: "setVar",
                name: write.array_name,
                value: values,
                isScalar: false,
                scopeDepth: 0,
                activePaths,
                indexLink: write.index !== undefined && (write.index_var || write.index_expr)
                    ? {
                        arrayName: write.array_name,
                        index: write.index,
                        indexVar: write.index_var,
                        indexVars: write.index_vars,
                        indexExpr: write.index_expr,
                        role: "write",
                    }
                    : undefined,
            };
        }
        case TracerType.ARRAY_SWAP: {
            const swap = trace as YTracerArraySwap;
            if (typeof swap.array_name !== "string") {
                return { kind: "none" };
            }
            if (!Number.isInteger(swap.index1) || !Number.isInteger(swap.index2)) {
                return { kind: "none" };
            }
            return {
                kind: "swapArray",
                name: swap.array_name,
                index1: swap.index1,
                index2: swap.index2,
                useTempBox: true,
            };
        }
        default:
            return { kind: "none" };
    }
}

export function buildVisualSnapshots(traces: YTracer[]): VisualSceneSnapshot[] {
    const current = new Map<string, VisualMemoryVar>();
    const snapshots: VisualSceneSnapshot[] = [];

    for (let i = 0; i < traces.length; i++) {
        const trace = traces[i]!;
        const prevHighlights = cloneHighlights(current);

        // Keep declared variables visible in the memory space across block exits.
        if (trace.type === TracerType.EXIT_SCOPE) {
            continue;
        }

        const raw = traceToVisualCommand(trace);
        if (raw.kind === "none") continue;

        let command: VisualCommand = raw;
        let reverseCommand: VisualCommand = { kind: "none", highlights: prevHighlights };

        if (raw.kind === "setVar") {
            const prev = current.get(raw.name);
            const scopeDepth = trace.type === TracerType.ARRAY_WRITE
                ? (prev?.scopeDepth ?? 0)
                : raw.scopeDepth;
            const activePaths = raw.activePaths ?? (raw.isScalar ? [[]] : []);

            clearHighlights(current);
            if (prev) {
                reverseCommand = {
                    kind: "setVar",
                    name: prev.name,
                    value: cloneVisualValue(prev.value),
                    isScalar: prev.isScalar,
                    scopeDepth: prev.scopeDepth,
                    activePaths: prev.activePaths.map(p => [...p]),
                    highlights: prevHighlights,
                };
            } else {
                reverseCommand = {
                    kind: "removeVar",
                    name: raw.name,
                    highlights: prevHighlights,
                };
            }

            const nextHighlights: ArrayHighlightState[] = [];
            if (activePaths.length > 0) {
                nextHighlights.push({ name: raw.name, paths: activePaths.map(p => [...p]) });
            }
            if (trace.type === TracerType.ARRAY_WRITE) {
                for (const v of (trace as YTracerArrayWrite).index_vars ?? []) {
                    if (current.has(v)) {
                        nextHighlights.push({ name: v, paths: [[]] });
                    }
                }
            }

            current.set(raw.name, {
                name: raw.name,
                value: cloneVisualValue(raw.value),
                isScalar: raw.isScalar,
                scopeDepth,
                activePaths: activePaths.map(p => [...p]),
            });
            for (const hl of nextHighlights) {
                const entry = current.get(hl.name);
                if (entry) entry.activePaths = hl.paths?.map(p => [...p]) ?? [];
            }

            command = {
                ...raw,
                scopeDepth,
                activePaths,
                highlights: nextHighlights,
            };
        } else if (raw.kind === "slideVar") {
            const prev = current.get(raw.name);
            clearHighlights(current);
            if (prev) {
                prev.value = raw.toValue;
                prev.activePaths = [[]];
            } else {
                current.set(raw.name, {
                    name: raw.name,
                    value: raw.toValue,
                    isScalar: true,
                    scopeDepth: 0,
                    activePaths: [[]],
                });
            }
            const nextHighlights: ArrayHighlightState[] = [{ name: raw.name, paths: [[]] }];
            command = { ...raw, highlights: nextHighlights };
            reverseCommand = {
                kind: "slideVar",
                name: raw.name,
                fromValue: raw.toValue,
                toValue: raw.fromValue,
                highlights: prevHighlights,
            };
        } else if (raw.kind === "copyValue") {
            const prevDestValue = raw.prevValue !== undefined
                ? cloneVisualValue(raw.prevValue)
                : readTargetValue(current, raw.to);
            clearHighlights(current);
            writeTargetValue(current, raw.to, raw.value);

            const fromEntry = current.get(raw.from.name);
            if (fromEntry) fromEntry.activePaths = [raw.from.path ? [...raw.from.path] : []];
            const toEntry = current.get(raw.to.name);
            if (toEntry) toEntry.activePaths = [raw.to.path ? [...raw.to.path] : []];

            const nextHighlights = cloneHighlights(current);
            command = {
                ...raw,
                prevValue: prevDestValue,
                writeDestination: true,
                highlights: nextHighlights,
            };
            reverseCommand = {
                kind: "copyValue",
                from: raw.to,
                to: raw.from,
                value: raw.value,
                writeDestination: false,
                restoreDestinationValue: prevDestValue,
                highlights: prevHighlights,
            };
        } else if (raw.kind === "setGraph") {
            const prev = current.get(raw.name);
            clearHighlights(current);
            const nextSnap = cloneVisualGraphSnapshot(raw.snapshot);
            if (prev?.graph) {
                nextSnap.visitedNodes = prev.graph.visitedNodes ? [...prev.graph.visitedNodes] : undefined;
                nextSnap.visitedEdges = prev.graph.visitedEdges ? prev.graph.visitedEdges.map(e => ({ from: e.from, to: e.to })) : undefined;
                reverseCommand = {
                    kind: "setGraph",
                    name: prev.name,
                    snapshot: cloneVisualGraphSnapshot(prev.graph),
                    highlights: prevHighlights,
                };
            } else {
                reverseCommand = {
                    kind: "removeVar",
                    name: raw.name,
                    highlights: prevHighlights,
                };
            }
            current.set(raw.name, {
                name: raw.name,
                value: null,
                isScalar: false,
                scopeDepth: 0,
                activePaths: [],
                graph: nextSnap,
            });
            command = {
                ...raw,
                snapshot: cloneVisualGraphSnapshot(nextSnap),
                highlights: [],
            };
        } else if (raw.kind === "traverseGraph") {
            const prev = current.get(raw.name);
            const prevGraph = prev?.graph ? cloneVisualGraphSnapshot(prev.graph) : cloneVisualGraphSnapshot(raw.snapshot);
            clearHighlights(current);

            const visitedNodes = new Set(prevGraph.visitedNodes ?? []);
            visitedNodes.add(raw.from);
            visitedNodes.add(raw.to);

            const visitedEdges = [...(prevGraph.visitedEdges ?? [])];
            const hasVisitedEdge = visitedEdges.some(e =>
                (e.from === raw.from && e.to === raw.to)
                || (raw.snapshot.bidirectional && e.from === raw.to && e.to === raw.from),
            );
            if (!hasVisitedEdge) {
                visitedEdges.push({ from: raw.from, to: raw.to });
            }

            const nextSnap = cloneVisualGraphSnapshot(raw.snapshot);
            nextSnap.visitedNodes = Array.from(visitedNodes);
            nextSnap.visitedEdges = visitedEdges;

            current.set(raw.name, {
                name: raw.name,
                value: null,
                isScalar: false,
                scopeDepth: 0,
                activePaths: [],
                graph: nextSnap,
            });
            command = {
                ...raw,
                snapshot: cloneVisualGraphSnapshot(nextSnap),
                highlights: [],
            };
            reverseCommand = {
                kind: "setGraph",
                name: raw.name,
                snapshot: prevGraph,
                highlights: prevHighlights,
            };
        } else if (raw.kind === "highlight") {
            clearHighlights(current);
            const nextHighlights: ArrayHighlightState[] = [];
            for (const hl of raw.highlights ?? []) {
                const entry = current.get(hl.name);
                if (!entry) continue;
                entry.activePaths = hl.paths?.map(p => [...p]) ?? [];
                nextHighlights.push({ name: hl.name, paths: entry.activePaths.map(p => [...p]) });
            }
            command = {
                ...raw,
                highlights: nextHighlights,
            };
        } else if (raw.kind === "swapArray") {
            const target = current.get(raw.name);
            const { index1, index2 } = raw;
            if (
                target
                && Array.isArray(target.value)
                && index1 >= 0 && index1 < target.value.length
                && index2 >= 0 && index2 < target.value.length
            ) {
                clearHighlights(current);
                const temp = target.value[index1]!;
                target.value[index1] = target.value[index2]!;
                target.value[index2] = temp;
                target.activePaths = [[index1], [index2]];

                const swapTrace = trace as YTracerArraySwap;
                const extraVars = new Set<string>([
                    ...(swapTrace.index_vars1 ?? []),
                    ...(swapTrace.index_vars2 ?? []),
                ]);
                for (const v of extraVars) {
                    const entry = current.get(v);
                    if (entry) entry.activePaths = [[]];
                }

                command = {
                    ...raw,
                    highlights: cloneHighlights(current),
                };
                reverseCommand = {
                    kind: "swapArray",
                    name: raw.name,
                    index1: index2,
                    index2: index1,
                    useTempBox: true,
                    highlights: prevHighlights,
                };
            } else {
                continue;
            }
        }

        let fnCallout: VisualSceneSnapshot["fnCallout"];
        if (command.kind === "swapArray") {
            fnCallout = {
                target: { name: command.name, path: [command.index1] },
                spec: {
                    ...SWAP_FN_CALLOUT,
                    title: `fn swap(${command.name}, ${command.index1}, ${command.index2})`,
                },
            };
        } else if (trace.fn_context && trace.fn_context.lines.length > 0) {
            const firstHl = (command.highlights ?? [])[0];
            const target: ValueTarget = firstHl
                ? { name: firstHl.name, path: firstHl.paths?.[0] ?? [] }
                : (command.kind === "setVar" || command.kind === "slideVar"
                    ? { name: command.name, path: [] }
                    : command.kind === "copyValue"
                        ? command.to
                        : { name: Array.from(current.keys())[0] ?? "", path: [] });
            if (target.name) {
                fnCallout = {
                    target,
                    spec: {
                        title: trace.fn_context.signature,
                        lines: [...trace.fn_context.lines],
                        activeLineOffset: trace.fn_context.activeLineOffset,
                    },
                };
            }
        }

        const baseDesc = describeCommand(command, trace);
        const description = trace.fn_context && command.kind !== "swapArray"
            ? `${trace.fn_context.name}(): ${baseDesc}`
            : baseDesc;

        snapshots.push({
            stepIndex: snapshots.length,
            line: trace.line,
            span: trace.span ? { ...trace.span } : undefined,
            description,
            inFunction: trace.in_function ?? false,
            fnCallout,
            command,
            reverseCommand,
            vars: cloneVarSnapshots(current),
        });
    }

    return snapshots;
}

function mergeHighlights(list: ArrayHighlightState[][]): ArrayHighlightState[] {
    const byName = new Map<string, Set<string>>();
    const pathMap = new Map<string, number[]>();
    for (const group of list) {
        for (const hl of group) {
            let keys = byName.get(hl.name);
            if (!keys) {
                keys = new Set();
                byName.set(hl.name, keys);
            }
            for (const path of hl.paths ?? []) {
                const k = path.length === 0 ? "" : path.join(".");
                keys.add(k);
                pathMap.set(`${hl.name}:${k}`, path);
            }
        }
    }
    const merged: ArrayHighlightState[] = [];
    for (const [name, keys] of byName.entries()) {
        const paths = Array.from(keys).map(k => pathMap.get(`${name}:${k}`) ?? []);
        merged.push({ name, paths });
    }
    return merged;
}

function formatDescriptions(descriptions: string[], fallback: string): string {
    if (descriptions.length === 0) return fallback;
    if (descriptions.length === 1) return descriptions[0]!;
    if (descriptions.length === 2) return `${descriptions[0]} and ${descriptions[1]}`;
    return `${descriptions.slice(0, -1).join(", ")}, and ${descriptions[descriptions.length - 1]}`;
}

export function groupSnapshotsByStep(rawSnapshots: VisualSceneSnapshot[]): VisualSceneSnapshot[] {
    const grouped: VisualSceneSnapshot[] = [];
    let i = 0;

    while (i < rawSnapshots.length) {
        const first = rawSnapshots[i]!;
        const group: VisualSceneSnapshot[] = [first];
        let j = i + 1;
        while (j < rawSnapshots.length) {
            const next = rawSnapshots[j]!;
            const sameLine = next.line === first.line && Boolean(next.inFunction) === Boolean(first.inFunction);
            if (!sameLine) break;
            group.push(next);
            j++;
        }
        i = j;

        const commands: VisualCommand[] = [];
        const indexLinks: IndexLinkSpec[] = [];
        const highlightLists: ArrayHighlightState[][] = [];
        const descriptions: string[] = [];
        let primary: VisualSceneSnapshot | undefined;

        for (const snap of group) {
            if (snap.command.highlights && snap.command.highlights.length > 0) {
                highlightLists.push(snap.command.highlights);
            }
            if (snap.command.kind === "highlight") {
                if (snap.command.indexLink) {
                    indexLinks.push(snap.command.indexLink);
                }
                continue;
            }
            if (snap.command.kind === "none") {
                continue;
            }
            if (snap.command.kind === "setVar" && snap.command.indexLink) {
                indexLinks.push(snap.command.indexLink);
            }
            commands.push(snap.command);
            if (!primary) primary = snap;
            if (snap.description && !descriptions.includes(snap.description)) {
                descriptions.push(snap.description);
            }
        }

        // Skip detailed read-only groups that made no memory change.
        if (commands.length === 0) {
            continue;
        }

        const last = group[group.length - 1]!;
        const mergedHighlights = mergeHighlights(highlightLists);
        const description = formatDescriptions(descriptions, primary?.description ?? last.description);

        grouped.push({
            stepIndex: grouped.length,
            line: first.line,
            span: primary?.span ?? first.span,
            description,
            inFunction: first.inFunction,
            fnCallout: primary?.fnCallout ?? last.fnCallout,
            command: {
                kind: "batch",
                commands,
                indexLinks,
                highlights: mergedHighlights,
            },
            reverseCommand: { kind: "none", highlights: [] },
            vars: last.vars,
        });
    }

    return grouped;
}
