import { describe, expect, it } from 'vitest';
import { YArrayNativeMethods } from '../../app/lib/core/yasl/natives/methods/YArrayNativeMethods';
import { YArrayObj } from '../../app/lib/core/yasl/natives/YArrayObj';
import { YNativeValueWrapper } from '../../app/lib/core/yasl/natives/YNativeValueWrapper';
import { YTraceList } from '../../app/lib/core/yasl/tracer/YTraceList';
import { TracerType } from '../../app/lib/core/yasl/tracer/YTracers';

describe('YArrayObj', () => {
    it('formats falsy values properly in toString without replacing them with null', () => {
        const arr = new YArrayObj([
            new YNativeValueWrapper(0),
            new YNativeValueWrapper(false),
            new YNativeValueWrapper(''),
            YNativeValueWrapper.NULL,
        ]);
        expect(arr.toString()).toBe('[0, false, , null]');
    });

    it('rejects out-of-bounds, float, and NaN indices', () => {
        const arr = new YArrayObj([new YNativeValueWrapper(1), new YNativeValueWrapper(2)]);
        expect(() => arr.get(-1)).toThrow(/out of bounds/i);
        expect(() => arr.get(2)).toThrow(/out of bounds/i);
        expect(() => arr.get(0.5)).toThrow(/out of bounds/i);
        expect(() => arr.get(Number.NaN)).toThrow(/out of bounds/i);
        expect(() => arr.set(1.2, new YNativeValueWrapper(5))).toThrow(/out of bounds/i);
    });

    it('supports push, pop, and throws when popping an empty array', () => {
        const arr = new YArrayObj();
        arr.push(new YNativeValueWrapper(9));
        expect(arr.length()).toBe(1);
        expect(arr.pop().value).toBe(9);
        expect(() => arr.pop()).toThrow(/empty array/i);
    });

    it('deep copies elements via copy()', () => {
        const nested = new YArrayObj([new YNativeValueWrapper(1)]);
        const outer = new YArrayObj([new YNativeValueWrapper(nested)]);
        const cloned = outer.copy();

        nested.set(0, new YNativeValueWrapper(99));
        const clonedInner = cloned.get(0);
        expect(clonedInner.isArray()).toBe(true);
        if (clonedInner.isArray()) {
            expect(clonedInner.value.get(0).value).toBe(1);
        }
    });
});

describe('YArrayNativeMethods', () => {
    it('swaps elements and emits an ARRAY_SWAP trace', () => {
        const arr = new YArrayObj([new YNativeValueWrapper(10), new YNativeValueWrapper(20)]);
        const tracer = new YTraceList();

        YArrayNativeMethods.call(
            'swap',
            arr,
            [new YNativeValueWrapper(0), new YNativeValueWrapper(1)],
            { tracer, line: 3, identifier: 'nums' },
        );

        expect(arr.get(0).value).toBe(20);
        expect(arr.get(1).value).toBe(10);
        expect(tracer.traces).toEqual([
            { type: TracerType.ARRAY_SWAP, array_name: 'nums', index1: 0, index2: 1, line: 3 },
        ]);
    });

    it('rejects float swap indices and wrong argument counts', () => {
        const arr = new YArrayObj([new YNativeValueWrapper(1), new YNativeValueWrapper(2)]);
        const tracer = new YTraceList();

        expect(() => YArrayNativeMethods.call('swap', arr, [new YNativeValueWrapper(0.5), new YNativeValueWrapper(1)], { tracer, line: 0 }))
            .toThrow(/integer/i);
        expect(() => YArrayNativeMethods.call('swap', arr, [new YNativeValueWrapper(0)], { tracer, line: 0 }))
            .toThrow(/expects 2 arguments/i);
    });

    it('returns array length via length method', () => {
        const arr = new YArrayObj([new YNativeValueWrapper(1), new YNativeValueWrapper(2), new YNativeValueWrapper(3)]);
        const tracer = new YTraceList();
        const res = YArrayNativeMethods.call('length', arr, [], { tracer, line: 0 });
        expect(res.value).toBe(3);
    });

    it('throws a clear error for unknown array methods', () => {
        const arr = new YArrayObj();
        const tracer = new YTraceList();
        expect(() => YArrayNativeMethods.call('doesNotExist', arr, [], { tracer, line: 0 }))
            .toThrow(/Method 'doesNotExist' does not exist/);
    });
});
