import type { YNativeValueWrapper } from "../yasl";
import {
    TracerType,
    type YTracer,
    type YTracerArraySwap,
    type YTracerArrayWrite,
    type YTracerDeclareVariable,
} from "../yasl/tracer/YTracers";
import type { ArrayHighlightState, VisualArraySnapshot, VisualValueType } from "./visualizer";

export type VisualCommand =
    | {
        kind: "addArray";
        name: string;
        values: VisualValueType[];
        activeIndices?: number[];
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "removeArray";
        name: string;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "swapArray";
        name: string;
        index1: number;
        index2: number;
        highlights?: ArrayHighlightState[];
    }
    | {
        kind: "none";
        highlights?: ArrayHighlightState[];
    };

export interface VisualSceneSnapshot {
    stepIndex: number;
    line: number;
    command: VisualCommand;
    reverseCommand: VisualCommand;
    arrays: VisualArraySnapshot[];
}

function cloneVisualValue(value: VisualValueType): VisualValueType {
    if (Array.isArray(value)) {
        return value.map(cloneVisualValue);
    }
    return value;
}

function resolveNativeWrapper(wrapper: YNativeValueWrapper): VisualValueType {
    if (wrapper.isArray()) {
        return wrapper.value.getArray().map(resolveNativeWrapper);
    }
    const raw = wrapper.value;
    if (raw === null || typeof raw === "boolean" || typeof raw === "string" || typeof raw === "number") {
        return raw;
    }
    return String(raw);
}

export function traceToVisualCommand(trace: YTracer): VisualCommand {
    switch (trace.type) {
        case TracerType.DECLARE_VARIABLE: {
            const declaration = trace as YTracerDeclareVariable;
            const wrapper = declaration.assigned_value;
            if (!wrapper || !wrapper.isArray()) {
                return { kind: "none" };
            }
            const values = wrapper.value.getArray().map(resolveNativeWrapper);
            return {
                kind: "addArray",
                name: declaration.variable_name,
                values,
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
            };
        }
        case TracerType.ARRAY_WRITE: {
            const write = trace as YTracerArrayWrite;
            if (typeof write.array_name !== "string" || !write.value || !write.value.isArray()) {
                return { kind: "none" };
            }
            const values = write.value.value.getArray().map(resolveNativeWrapper);
            const activeIndices = write.index !== undefined && Number.isInteger(write.index) && write.index >= 0
                ? [write.index]
                : [];
            return {
                kind: "addArray",
                name: write.array_name,
                values,
                activeIndices,
            };
        }
        default:
            return { kind: "none" };
    }
}

function cloneArraySnapshots(state: Map<string, VisualArraySnapshot>): VisualArraySnapshot[] {
    const out: VisualArraySnapshot[] = [];
    for (const entry of state.values()) {
        out.push({
            name: entry.name,
            values: entry.values.map(cloneVisualValue),
            activeIndices: [...entry.activeIndices],
        });
    }
    return out;
}

function cloneHighlights(state: Map<string, VisualArraySnapshot>): ArrayHighlightState[] {
    const out: ArrayHighlightState[] = [];
    for (const entry of state.values()) {
        if (entry.activeIndices.length > 0) {
            out.push({
                name: entry.name,
                activeIndices: [...entry.activeIndices],
            });
        }
    }
    return out;
}

export function buildVisualSnapshots(traces: YTracer[]): VisualSceneSnapshot[] {
    const current = new Map<string, VisualArraySnapshot>();
    const snapshots: VisualSceneSnapshot[] = [];

    for (let i = 0; i < traces.length; i++) {
        const trace = traces[i]!;
        const rawCommand = traceToVisualCommand(trace);
        const prevHighlights = cloneHighlights(current);

        let command: VisualCommand = rawCommand;
        let reverseCommand: VisualCommand = { kind: "none", highlights: prevHighlights };

        if (rawCommand.kind === "addArray") {
            const prevEntry = current.get(rawCommand.name);
            if (prevEntry) {
                reverseCommand = {
                    kind: "addArray",
                    name: prevEntry.name,
                    values: prevEntry.values.map(cloneVisualValue),
                    activeIndices: [...prevEntry.activeIndices],
                    highlights: prevHighlights,
                };
            } else {
                reverseCommand = {
                    kind: "removeArray",
                    name: rawCommand.name,
                    highlights: prevHighlights,
                };
            }

            current.set(rawCommand.name, {
                name: rawCommand.name,
                values: rawCommand.values.map(cloneVisualValue),
                activeIndices: rawCommand.activeIndices ? [...rawCommand.activeIndices] : [],
            });
        } else if (rawCommand.kind === "swapArray") {
            const target = current.get(rawCommand.name);
            const { index1, index2 } = rawCommand;
            if (
                target
                && index1 >= 0 && index1 < target.values.length
                && index2 >= 0 && index2 < target.values.length
            ) {
                for (const entry of current.values()) {
                    entry.activeIndices = [];
                }
                const temp = target.values[index1]!;
                target.values[index1] = target.values[index2]!;
                target.values[index2] = temp;
                target.activeIndices = [index1, index2];

                reverseCommand = {
                    kind: "swapArray",
                    name: rawCommand.name,
                    index1,
                    index2,
                    highlights: prevHighlights,
                };
            } else {
                command = { kind: "none" };
            }
        }

        snapshots.push({
            stepIndex: i,
            line: trace.line,
            command,
            reverseCommand,
            arrays: cloneArraySnapshots(current),
        });
    }

    return snapshots;
}
