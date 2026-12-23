import { describe, expect, it } from "vitest";
import { AABB, computeForceDirectedLayout, ForceQuadTree, QuadTreeNode, Size, Vector2D } from "../../app/lib/core/engine/utils";

describe("ForceQuadTree", () => {
    it("handles coincident nodes without infinite recursion", () => {
        const qt = new ForceQuadTree(new AABB(new Vector2D(0, 0), new Size(200, 200)));
        expect(qt.insert(new QuadTreeNode("A", new Vector2D(10, 10), 1))).toBe(true);
        expect(qt.insert(new QuadTreeNode("B", new Vector2D(10, 10), 1))).toBe(true);
        expect(qt.insert(new QuadTreeNode("C", new Vector2D(10, 10), 1))).toBe(true);

        const force = qt.getTotalForcesOnPoint(new QuadTreeNode("A", new Vector2D(10, 10), 1), (a, b) => {
            const dx = a.point.x - b.point.x;
            const dy = a.point.y - b.point.y;
            const d2 = dx * dx + dy * dy;
            if (d2 === 0) return new Vector2D(0, 0);
            return new Vector2D(dx / d2, dy / d2);
        });
        expect(Number.isFinite(force.x)).toBe(true);
        expect(Number.isFinite(force.y)).toBe(true);
    });
});

describe("computeForceDirectedLayout", () => {
    it("produces deterministic finite positions with no overlapping nodes", () => {
        const nodes = ["A", "B", "C", "D", "E"];
        const edges = [
            { from: "A", to: "B" },
            { from: "A", to: "C" },
            { from: "B", to: "D" },
            { from: "C", to: "D" },
            { from: "D", to: "E" },
        ];

        const first = computeForceDirectedLayout(nodes, edges);
        const second = computeForceDirectedLayout(nodes, edges);

        for (const id of nodes) {
            const p1 = first.positions.get(id)!;
            const p2 = second.positions.get(id)!;
            expect(Number.isFinite(p1.x)).toBe(true);
            expect(Number.isFinite(p1.y)).toBe(true);
            expect(p1.x).toBeCloseTo(p2.x, 6);
            expect(p1.y).toBeCloseTo(p2.y, 6);
        }

        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = first.positions.get(nodes[i]!)!;
                const b = first.positions.get(nodes[j]!)!;
                expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(48);
            }
        }
    });

    it("places tree root on top above children", () => {
        const nodes = ["R", "A", "B", "C", "D"];
        const edges = [
            { from: "R", to: "A" },
            { from: "R", to: "B" },
            { from: "A", to: "C" },
            { from: "A", to: "D" },
        ];

        const layout = computeForceDirectedLayout(nodes, edges, { isTree: true, root: "R" });
        const rootY = layout.positions.get("R")!.y;
        const aY = layout.positions.get("A")!.y;
        const bY = layout.positions.get("B")!.y;
        const cY = layout.positions.get("C")!.y;

        expect(rootY).toBeLessThan(aY);
        expect(rootY).toBeLessThan(bY);
        expect(aY).toBeLessThan(cY);
    });

    it("untangles the BFS planar graph with zero edge crossings", () => {
        const nodes = ["A", "B", "C", "D", "E"];
        const edges = [
            { from: "A", to: "B", weight: 4 },
            { from: "A", to: "C", weight: 2 },
            { from: "B", to: "D", weight: 5 },
            { from: "C", to: "D", weight: 1 },
            { from: "C", to: "E", weight: 7 },
        ];
        const layout = computeForceDirectedLayout(nodes, edges);
        const cross = (p: Vector2D, q: Vector2D, r: Vector2D) =>
            (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
        const crosses = (a: Vector2D, b: Vector2D, c: Vector2D, d: Vector2D) => {
            const d1 = cross(a, b, c);
            const d2 = cross(a, b, d);
            const d3 = cross(c, d, a);
            const d4 = cross(c, d, b);
            return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
                && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
        };

        for (let i = 0; i < edges.length; i++) {
            for (let j = i + 1; j < edges.length; j++) {
                const e1 = edges[i]!;
                const e2 = edges[j]!;
                if (e1.from === e2.from || e1.from === e2.to || e1.to === e2.from || e1.to === e2.to) continue;
                expect(crosses(
                    layout.positions.get(e1.from)!,
                    layout.positions.get(e1.to)!,
                    layout.positions.get(e2.from)!,
                    layout.positions.get(e2.to)!,
                )).toBe(false);
            }
        }
    });
});
