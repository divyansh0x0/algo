/**
 * Stores entities and their components, allowing O(1) addition, removal, and lookup of components.
 *
 * Sparse array: Indexed by entity ID. Each entry stores the index of that entity in the dense array.
 * Dense array: Stores entity IDs contiguously for cache-friendly iteration.
 * Components array (aligned with dense): Stores the actual component data for each entity in dense.
 */

export class SparseSet<T> {
    private sparse: Int32Array;
    private dense = new Array<number>();
    private components = new Array<T>();

    constructor(initialCapacity: number = 1024) {
        this.sparse = new Int32Array(Math.max(1, initialCapacity)).fill(-1);
    }

    private ensureCapacity(id: number): void {
        if (id < this.sparse.length) return;
        let nextSize = this.sparse.length;
        while (nextSize <= id) {
            nextSize *= 2;
        }
        const grown = new Int32Array(nextSize).fill(-1);
        grown.set(this.sparse);
        this.sparse = grown;
    }

    add(id: number, component: T): void {
        if (id < 0 || !Number.isInteger(id)) {
            return;
        }
        this.ensureCapacity(id);

        const existingIndex = this.sparse[id]!;
        if (existingIndex !== -1) {
            this.components[existingIndex] = component;
            return;
        }

        this.dense.push(id);
        this.components.push(component);
        this.sparse[id] = this.dense.length - 1;
    }

    remove(id: number): void {
        if (id < 0 || id >= this.sparse.length) return;
        const denseIndex = this.sparse[id]!;
        if (denseIndex === -1) return;

        const lastIndex = this.dense.length - 1;
        const lastDenseId = this.dense[lastIndex]!;

        this.dense[denseIndex] = lastDenseId;
        this.components[denseIndex] = this.components[lastIndex]!;
        this.sparse[lastDenseId] = denseIndex;

        this.dense.pop();
        this.components.pop();
        this.sparse[id] = -1;
    }

    contains(id: number): boolean {
        if (id < 0 || id >= this.sparse.length) return false;
        const denseIndex = this.sparse[id]!;
        if (denseIndex === -1) return false;
        return this.dense[denseIndex] === id;
    }

    get(id: number): T | undefined {
        if (id < 0 || id >= this.sparse.length) return undefined;
        const denseIndex = this.sparse[id]!;
        if (denseIndex === -1) return undefined;
        return this.components[denseIndex];
    }

    getIds(): readonly number[] {
        return this.dense;
    }

    [Symbol.iterator](): Iterator<T> {
        return this.components[Symbol.iterator]();
    }
}
