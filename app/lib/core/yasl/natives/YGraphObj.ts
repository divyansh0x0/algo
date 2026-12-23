export interface YGraphEdgeSnapshot {
    from: string;
    to: string;
    weight?: number;
}

export interface YGraphSnapshot {
    bidirectional: boolean;
    nodes: string[];
    edges: YGraphEdgeSnapshot[];
}

export class YGraphObj {
    private adjacency = new Map<string, Map<string, number | undefined>>();
    readonly bidirectional: boolean;

    constructor(startNode?: string, bidirectional = true) {
        this.bidirectional = bidirectional;
        if (startNode !== undefined && startNode !== "") {
            this.addNode(startNode);
        }
    }

    addNode(node: string): this {
        if (!this.adjacency.has(node)) {
            this.adjacency.set(node, new Map());
        }
        return this;
    }

    addEdge(from: string, to: string, weight?: number): this {
        this.addNode(from);
        this.addNode(to);
        this.adjacency.get(from)!.set(to, weight);
        if (this.bidirectional) {
            this.adjacency.get(to)!.set(from, weight);
        }
        return this;
    }

    attach(parent: string, targets: string[], weights?: Array<number | undefined>): this {
        this.addNode(parent);
        for (let i = 0; i < targets.length; i++) {
            const target = targets[i]!;
            const weight = weights?.[i];
            this.addEdge(parent, target, weight);
        }
        return this;
    }

    removeNode(node: string): boolean {
        if (!this.adjacency.has(node)) return false;
        this.adjacency.delete(node);
        for (const neighbors of this.adjacency.values()) {
            neighbors.delete(node);
        }
        return true;
    }

    removeEdge(from: string, to: string): boolean {
        const fromNeighbors = this.adjacency.get(from);
        if (!fromNeighbors) return false;
        const removed = fromNeighbors.delete(to);
        if (this.bidirectional) {
            this.adjacency.get(to)?.delete(from);
        }
        return removed;
    }

    hasNode(node: string): boolean {
        return this.adjacency.has(node);
    }

    hasEdge(from: string, to: string): boolean {
        return this.adjacency.get(from)?.has(to) ?? false;
    }

    getEdgeWeight(from: string, to: string): number | undefined {
        return this.adjacency.get(from)?.get(to);
    }

    getNeighbors(node: string): string[] {
        const neighbors = this.adjacency.get(node);
        return neighbors ? Array.from(neighbors.keys()) : [];
    }

    getNodes(): string[] {
        return Array.from(this.adjacency.keys());
    }

    size(): number {
        return this.adjacency.size;
    }

    getSnapshot(): YGraphSnapshot {
        const nodes = Array.from(this.adjacency.keys());
        const edges: YGraphEdgeSnapshot[] = [];
        const seen = new Set<string>();

        for (const [from, neighbors] of this.adjacency.entries()) {
            for (const [to, weight] of neighbors.entries()) {
                const key = this.bidirectional
                    ? [from, to].sort().join("\0")
                    : `${from}\0${to}`;
                if (seen.has(key)) continue;
                seen.add(key);
                if (weight !== undefined) {
                    edges.push({ from, to, weight });
                } else {
                    edges.push({ from, to });
                }
            }
        }

        return {
            bidirectional: this.bidirectional,
            nodes,
            edges,
        };
    }

    restoreSnapshot(snapshot: YGraphSnapshot): void {
        this.adjacency.clear();
        for (const node of snapshot.nodes) {
            this.adjacency.set(node, new Map());
        }
        for (const edge of snapshot.edges) {
            this.addEdge(edge.from, edge.to, edge.weight);
        }
    }

    copy(): YGraphObj {
        const next = new YGraphObj(undefined, this.bidirectional);
        next.restoreSnapshot(this.getSnapshot());
        return next;
    }

    toString(): string {
        const lines: string[] = [];
        for (const [node, neighbors] of this.adjacency.entries()) {
            const parts: string[] = [];
            for (const [to, weight] of neighbors.entries()) {
                parts.push(weight !== undefined ? `${to}(${weight})` : to);
            }
            lines.push(`${node} -> ${parts.join(", ")}`);
        }
        return lines.join("\n");
    }
}
