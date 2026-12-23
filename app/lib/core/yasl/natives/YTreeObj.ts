import { YGraphObj, type YGraphSnapshot } from "./YGraphObj";

export interface YTreeSnapshot extends YGraphSnapshot {
    root: string | null;
    parents: Array<[string, string]>;
}

export class YTreeObj {
    private readonly graph: YGraphObj;
    private root: string | null = null;
    private parents = new Map<string, string>();

    constructor(root?: string) {
        this.graph = new YGraphObj(root, false);
        if (root !== undefined && root !== "") {
            this.root = root;
        }
    }

    setRoot(id: string): this {
        this.graph.addNode(id);
        this.parents.delete(id);
        this.root = id;
        return this;
    }

    getRoot(): string | null {
        return this.root;
    }

    addChild(parent: string, child: string, weight?: number): this {
        if (parent === child) {
            throw new Error(`Tree cannot attach node '${child}' as its own child`);
        }
        if (this.root === null) {
            this.root = parent;
        }
        const existingParent = this.parents.get(child);
        if (existingParent !== undefined && existingParent !== parent) {
            throw new Error(`Node '${child}' already has parent '${existingParent}'`);
        }
        if (this.isAncestor(child, parent)) {
            throw new Error(`Cannot attach '${child}' under '${parent}': would create a cycle`);
        }
        this.graph.addEdge(parent, child, weight);
        this.parents.set(child, parent);
        return this;
    }

    attach(parent: string, children: string[], weights?: Array<number | undefined>): this {
        if (this.root === null) {
            this.root = parent;
        }
        this.graph.addNode(parent);
        for (let i = 0; i < children.length; i++) {
            this.addChild(parent, children[i]!, weights?.[i]);
        }
        return this;
    }

    removeNode(id: string): boolean {
        if (!this.graph.hasNode(id)) return false;
        const toRemove = new Set<string>();
        const stack = [id];
        while (stack.length > 0) {
            const current = stack.pop()!;
            if (toRemove.has(current)) continue;
            toRemove.add(current);
            for (const child of this.graph.getNeighbors(current)) {
                stack.push(child);
            }
        }
        for (const nodeId of toRemove) {
            this.graph.removeNode(nodeId);
            this.parents.delete(nodeId);
        }
        if (this.root !== null && toRemove.has(this.root)) {
            this.root = null;
        }
        return true;
    }

    getChildren(id: string): string[] {
        return this.graph.getNeighbors(id);
    }

    getParent(id: string): string | null {
        return this.parents.get(id) ?? null;
    }

    getNodes(): string[] {
        return this.graph.getNodes();
    }

    hasNode(id: string): boolean {
        return this.graph.hasNode(id);
    }

    hasEdge(from: string, to: string): boolean {
        return this.graph.hasEdge(from, to);
    }

    size(): number {
        return this.graph.size();
    }

    getSnapshot(): YTreeSnapshot {
        const base = this.graph.getSnapshot();
        return {
            ...base,
            root: this.root,
            parents: Array.from(this.parents.entries()),
        };
    }

    restoreSnapshot(snapshot: YTreeSnapshot): void {
        this.graph.restoreSnapshot(snapshot);
        this.root = snapshot.root;
        this.parents.clear();
        for (const [child, parent] of snapshot.parents) {
            this.parents.set(child, parent);
        }
    }

    copy(): YTreeObj {
        const next = new YTreeObj();
        next.restoreSnapshot(this.getSnapshot());
        return next;
    }

    toString(): string {
        return this.graph.toString();
    }

    private isAncestor(candidate: string, node: string): boolean {
        let cursor: string | undefined = node;
        while (cursor !== undefined) {
            if (cursor === candidate) return true;
            cursor = this.parents.get(cursor);
        }
        return false;
    }
}
