import type { YNativeValueWrapper } from "../yasl";
import {
    TracerType,
    type YTracer,
    type YTracerArraySwap,
    type YTracerDeclareVariable,
} from "../yasl/tracer/YTracers";
import type { VisualArraySnapshot, VisualValueType } from "./visualizer";

export type VisualCommand =
    | { kind: "addArray"; name: string; values: VisualValueType[] }
    | { kind: "swapArray"; name: string; index1: number; index2: number }
    | { kind: "none" };

export interface VisualSceneSnapshot {
    stepIndex: number;
    line: number;
    command: VisualCommand;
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

export function buildVisualSnapshots(traces: YTracer[]): VisualSceneSnapshot[] {
    const current = new Map<string, VisualArraySnapshot>();
    const snapshots: VisualSceneSnapshot[] = [];

    for (let i = 0; i < traces.length; i++) {
        const trace = traces[i]!;
        const command = traceToVisualCommand(trace);

        if (command.kind === "addArray") {
            current.set(command.name, {
                name: command.name,
                values: command.values.map(cloneVisualValue),
                activeIndices: [],
            });
        } else if (command.kind === "swapArray") {
            for (const entry of current.values()) {
                entry.activeIndices = [];
            }
            const target = current.get(command.name);
            if (target) {
                const { index1, index2 } = command;
                if (
                    index1 >= 0 && index1 < target.values.length
                    && index2 >= 0 && index2 < target.values.length
                ) {
                    const temp = target.values[index1]!;
                    target.values[index1] = target.values[index2]!;
                    target.values[index2] = temp;
                    target.activeIndices = [index1, index2];
                }
            }
        }

        snapshots.push({
            stepIndex: i,
            line: trace.line,
            command,
            arrays: cloneArraySnapshots(current),
        });
    }

    return snapshots;
}
