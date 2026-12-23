import type { YNativeValueWrapper } from "./YNativeValueWrapper";

export class YArrayObj {
    private readonly internal: YNativeValueWrapper[];

    constructor(initialValues: YNativeValueWrapper[] = []) {
        this.internal = initialValues;
    }

    length(): number {
        return this.internal.length;
    }

    get(index: number): YNativeValueWrapper {
        this.assertIndex(index);
        return this.internal[index]!;
    }

    set(index: number, value: YNativeValueWrapper): void {
        this.assertIndex(index);
        this.internal[index] = value;
    }

    push(value: YNativeValueWrapper): void {
        this.internal.push(value);
    }

    pop(): YNativeValueWrapper {
        if (this.internal.length === 0) {
            throw new Error("Pop from empty array is not possible");
        }
        return this.internal.pop()!;
    }

    insert(index: number, value: YNativeValueWrapper): void {
        if (!Number.isInteger(index) || index < 0 || index > this.internal.length) {
            throw new Error(`Index ${index} out of bounds`);
        }
        this.internal.splice(index, 0, value);
    }

    remove(index: number): YNativeValueWrapper {
        this.assertIndex(index);
        return this.internal.splice(index, 1)[0]!;
    }

    slice(start?: number, end?: number): YArrayObj {
        const len = this.internal.length;
        let from = start === undefined ? 0 : start;
        let to = end === undefined ? len : end;
        if (from < 0) from = Math.max(len + from, 0);
        if (to < 0) to = Math.max(len + to, 0);
        if (from > len) from = len;
        if (to > len) to = len;
        if (to < from) to = from;
        const copy = this.internal.slice(from, to).map(el => el.copy());
        return new YArrayObj(copy);
    }

    reverse(): void {
        this.internal.reverse();
    }

    clear(): void {
        this.internal.length = 0;
    }

    indexOf(target: YNativeValueWrapper): number {
        for (let i = 0; i < this.internal.length; i++) {
            const el = this.internal[i];
            if (el && el.value === target.value) {
                return i;
            }
        }
        return -1;
    }

    private assertIndex(index: number): void {
        if (!Number.isInteger(index) || index < 0 || index >= this.internal.length) {
            throw new Error(`Index ${index} out of bounds`);
        }
    }

    toString(): string {
        let str = "";
        for (let i = 0; i < this.internal.length; i++) {
            const valueWrapper = this.internal[i];
            const val = valueWrapper?.value ?? "null";
            str += val.toString();
            if (i < this.internal.length - 1) {
                str += ", ";
            }
        }
        return "[" + str + "]";
    }

    getArray(): YNativeValueWrapper[] {
        return [...this.internal];
    }

    copy(): YArrayObj {
        const arr: YNativeValueWrapper[] = [];
        for (const el of this.internal) {
            arr.push(el.copy());
        }
        return new YArrayObj(arr);
    }
}
