import type { YStdIO } from "../visitors/YStdIO";
import { YArrayObj } from "./YArrayObj";
import { YGraphObj } from "./YGraphObj";
import { YTreeObj } from "./YTreeObj";
import type { YNativeValue } from "./YNativeValueWrapper";
import { YNativeValueWrapper } from "./YNativeValueWrapper";

export type YNativeFunction = (...args: YNativeValueWrapper[]) => YNativeValueWrapper;

function stringifyNativeValues(nativeVals: YNativeValue[]): string {
    const parts: string[] = [];
    for (const nativeVal of nativeVals) {
        if (nativeVal === null) {
            parts.push("null");
            continue;
        }
        switch (typeof nativeVal) {
            case "object":
            case "function":
            case "symbol":
            case "bigint":
            case "string":
            case "boolean":
            case "number":
                parts.push(nativeVal.toString());
                break;
            default:
                parts.push("[unknown]");
                break;
        }
    }
    return parts.join(" ");
}

function assertNumber(arg: YNativeValueWrapper | undefined, fnName: string): number {
    if (!arg || !arg.isNumber()) {
        throw new Error(`${fnName} expects number arguments`);
    }
    return arg.value;
}

export function createYNativeFunctions(io: YStdIO): Record<string, YNativeFunction> {
    return {
        print: (...args: YNativeValueWrapper[]) => {
            io.write(stringifyNativeValues(args.map(arg => arg.value)));
            return YNativeValueWrapper.NULL;
        },
        println: (...args: YNativeValueWrapper[]) => {
            io.write(stringifyNativeValues(args.map(arg => arg.value)));
            return YNativeValueWrapper.NULL;
        },
        input: (...args: YNativeValueWrapper[]) => {
            if (args.length > 0) {
                io.write(stringifyNativeValues(args.map(arg => arg.value)));
            }
            return new YNativeValueWrapper(io.read());
        },
        range: (...args: YNativeValueWrapper[]) => {
            if (args.length < 1 || args.length > 3) {
                throw new Error("range expects 1 to 3 arguments");
            }
            let start = 0;
            let stop = 0;
            let step = 1;
            if (args.length === 1) {
                stop = assertNumber(args[0], "range");
            } else if (args.length === 2) {
                start = assertNumber(args[0], "range");
                stop = assertNumber(args[1], "range");
            } else {
                start = assertNumber(args[0], "range");
                stop = assertNumber(args[1], "range");
                step = assertNumber(args[2], "range");
            }
            if (step === 0) {
                throw new Error("range step cannot be zero");
            }
            const values: YNativeValueWrapper[] = [];
            if (step > 0) {
                for (let i = start; i < stop; i += step) {
                    values.push(new YNativeValueWrapper(i));
                }
            } else {
                for (let i = start; i > stop; i += step) {
                    values.push(new YNativeValueWrapper(i));
                }
            }
            return new YNativeValueWrapper(new YArrayObj(values));
        },
        floor: (...args: YNativeValueWrapper[]) => {
            if (args.length !== 1) throw new Error("floor expects 1 argument");
            return new YNativeValueWrapper(Math.floor(assertNumber(args[0], "floor")));
        },
        ceil: (...args: YNativeValueWrapper[]) => {
            if (args.length !== 1) throw new Error("ceil expects 1 argument");
            return new YNativeValueWrapper(Math.ceil(assertNumber(args[0], "ceil")));
        },
        abs: (...args: YNativeValueWrapper[]) => {
            if (args.length !== 1) throw new Error("abs expects 1 argument");
            return new YNativeValueWrapper(Math.abs(assertNumber(args[0], "abs")));
        },
        min: (...args: YNativeValueWrapper[]) => {
            if (args.length === 0) throw new Error("min expects at least 1 argument");
            if (args.length === 1 && args[0]!.isArray()) {
                const items = args[0]!.value.getArray();
                if (items.length === 0) throw new Error("min of empty array");
                return new YNativeValueWrapper(Math.min(...items.map(el => assertNumber(el, "min"))));
            }
            return new YNativeValueWrapper(Math.min(...args.map(el => assertNumber(el, "min"))));
        },
        max: (...args: YNativeValueWrapper[]) => {
            if (args.length === 0) throw new Error("max expects at least 1 argument");
            if (args.length === 1 && args[0]!.isArray()) {
                const items = args[0]!.value.getArray();
                if (items.length === 0) throw new Error("max of empty array");
                return new YNativeValueWrapper(Math.max(...items.map(el => assertNumber(el, "max"))));
            }
            return new YNativeValueWrapper(Math.max(...args.map(el => assertNumber(el, "max"))));
        },
        random: (...args: YNativeValueWrapper[]) => {
            if (args.length === 0) {
                return new YNativeValueWrapper(Math.random());
            }
            if (args.length === 1) {
                const max = assertNumber(args[0], "random");
                return new YNativeValueWrapper(Math.random() * max);
            }
            if (args.length === 2) {
                const lo = assertNumber(args[0], "random");
                const hi = assertNumber(args[1], "random");
                return new YNativeValueWrapper(lo + Math.random() * (hi - lo));
            }
            throw new Error("random expects 0 to 2 arguments");
        },
        Graph: (...args: YNativeValueWrapper[]) => {
            if (args.length > 2) throw new Error("Graph expects 0 to 2 arguments");
            const startNode = args[0] !== undefined && !args[0].isNull() ? String(args[0].value) : undefined;
            const bidirectional = args[1] !== undefined && !args[1].isNull()
                ? Boolean(args[1].value)
                : true;
            return new YNativeValueWrapper(new YGraphObj(startNode, bidirectional));
        },
        Tree: (...args: YNativeValueWrapper[]) => {
            if (args.length > 1) throw new Error("Tree expects 0 or 1 argument");
            const root = args[0] !== undefined && !args[0].isNull() ? String(args[0].value) : undefined;
            return new YNativeValueWrapper(new YTreeObj(root));
        },
    };
}

export const YNativeFunctions: Record<string, YNativeFunction> = createYNativeFunctions({
    write: () => {},
    read: () => "",
});
