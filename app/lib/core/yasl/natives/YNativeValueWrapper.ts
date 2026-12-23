import { YArrayObj } from "./YArrayObj";
import { YGraphObj } from "./YGraphObj";
import { YTreeObj } from "./YTreeObj";

export type YNativeValue = string | boolean | number | YArrayObj | YGraphObj | YTreeObj | null;

export class YNativeValueWrapper {
    public static NULL = new YNativeValueWrapper(null);

    constructor(public readonly value: YNativeValue) {

    }

    isNull(): this is { value: null } {
        return this.value === null;
    }

    isNumber(): this is { value: number } {
        return typeof this.value === "number";
    }

    isString(): this is { value: string } {
        return typeof this.value === "string";
    }

    isArray(): this is { value: YArrayObj } {
        return this.value instanceof YArrayObj;
    }

    isGraph(): this is { value: YGraphObj } {
        return this.value instanceof YGraphObj;
    }

    isTree(): this is { value: YTreeObj } {
        return this.value instanceof YTreeObj;
    }

    isBoolean(): this is { value: boolean } {
        return typeof this.value === "boolean";
    }

    copy(): YNativeValueWrapper {
        if (this.isArray()) {
            return new YNativeValueWrapper(this.value.copy());
        }
        if (this.isGraph()) {
            return new YNativeValueWrapper(this.value.copy());
        }
        if (this.isTree()) {
            return new YNativeValueWrapper(this.value.copy());
        }
        return new YNativeValueWrapper(this.value);
    }
}
