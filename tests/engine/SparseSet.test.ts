import { describe, expect, it } from 'vitest';
import { SparseSet } from '../../app/lib/core/engine/world/SparseSet';

describe('SparseSet', () => {
    it('adds, overwrites, and retrieves values by id', () => {
        const set = new SparseSet<string>(4);
        set.add(1, 'a');
        set.add(3, 'b');
        expect(set.contains(1)).toBe(true);
        expect(set.get(1)).toBe('a');
        expect(set.get(3)).toBe('b');

        set.add(1, 'a-updated');
        expect(set.get(1)).toBe('a-updated');
        expect(set.getIds()).toEqual([1, 3]);
    });

    it('removes middle and last entries cleanly with swap-and-pop', () => {
        const set = new SparseSet<string>(8);
        set.add(0, 'zero');
        set.add(1, 'one');
        set.add(2, 'two');

        set.remove(1);
        expect(set.contains(1)).toBe(false);
        expect(set.get(1)).toBeUndefined();
        expect(set.get(0)).toBe('zero');
        expect(set.get(2)).toBe('two');
        expect([...set]).toEqual(['zero', 'two']);

        set.remove(2);
        expect(set.contains(2)).toBe(false);
        expect(set.get(0)).toBe('zero');
        expect([...set]).toEqual(['zero']);
    });

    it('grows dynamically past initial capacity', () => {
        const set = new SparseSet<number>(2);
        set.add(100, 999);
        set.add(5000, 42);
        expect(set.contains(100)).toBe(true);
        expect(set.get(100)).toBe(999);
        expect(set.get(5000)).toBe(42);
    });

    it('ignores negative and non-integer ids safely', () => {
        const set = new SparseSet<string>(4);
        set.add(-1, 'bad');
        set.add(1.5, 'bad');
        expect(set.contains(-1)).toBe(false);
        expect(set.get(-1)).toBeUndefined();
        expect(set.getIds()).toEqual([]);
        expect(() => set.remove(-5)).not.toThrow();
        expect(() => set.remove(999)).not.toThrow();
    });
});
