import type { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import type { YMemPointer } from "./YMemPointer";
import { YNativeValuePointer } from "./YNativeValuePointer";

export enum EnvironmentReturnCode {
    AlreadyDefined,
    Success,
    NotDefined,
    IsConst,
}

export class YEnvironment {
    public parent?: YEnvironment;
    private variable_map = new Map<string, YMemPointer>();
    private const_set = new Set<string>();

    define(name: string, value: YNativeValueWrapper, isConst = false): EnvironmentReturnCode {
        if (this.variable_map.has(name)) {
            return EnvironmentReturnCode.AlreadyDefined;
        }
        this.variable_map.set(name, new YNativeValuePointer(value));
        if (isConst) {
            this.const_set.add(name);
        }
        return EnvironmentReturnCode.Success;
    }

    isConst(name: string): boolean {
        if (this.variable_map.has(name)) {
            return this.const_set.has(name);
        }
        return this.parent?.isConst(name) ?? false;
    }

    mutate(name: string, new_value: YNativeValueWrapper): EnvironmentReturnCode {
        if (this.variable_map.has(name)) {
            if (this.const_set.has(name)) {
                return EnvironmentReturnCode.IsConst;
            }
            this.variable_map.get(name)!.set(new_value);
            return EnvironmentReturnCode.Success;
        }
        if (this.parent) {
            return this.parent.mutate(name, new_value);
        }
        return EnvironmentReturnCode.NotDefined;
    }

    get(name: string): YMemPointer | undefined {
        const ptr = this.variable_map.get(name);
        if (ptr !== undefined) return ptr;
        return this.parent?.get(name);
    }

    entries(): Array<[string, YNativeValueWrapper]> {
        return Array.from(this.variable_map.entries()).map(([k, ptr]) => [k, ptr.get()]);
    }
}
