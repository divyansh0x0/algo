import type { YStdIO } from "../visitors/YStdIO";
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

export function createYNativeFunctions(io: YStdIO): Record<string, YNativeFunction> {
    return {
        print: (...args: YNativeValueWrapper[]) => {
            io.write(stringifyNativeValues(args.map(arg => arg.value)));
            return YNativeValueWrapper.NULL;
        },
    };
}

export const YNativeFunctions: Record<string, YNativeFunction> = createYNativeFunctions({
    write: () => {},
    read: () => "",
});
