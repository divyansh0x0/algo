import { describe, expect, it, vi } from "vitest";
import { Visualizer, World } from "../../app/lib/core/engine";
import { buildVisualSnapshots } from "../../app/lib/core/engine/visualizerAdapter";
import {
    ECCircle,
    ECGhostFlight,
    ECGraphEdge,
    ECMoveTo,
} from "../../app/lib/core/engine/world/components";
import { compileAndRunYasl } from "../../app/lib/core/yasl/runner";

function createMockCtx(): CanvasRenderingContext2D {
    const canvas = {
        width: 800,
        height: 600,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    } as unknown as HTMLCanvasElement;
    return {
        canvas,
        save: vi.fn(),
        restore: vi.fn(),
        clearRect: vi.fn(),
        translate: vi.fn(),
        scale: vi.fn(),
        beginPath: vi.fn(),
        closePath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        arc: vi.fn(),
        arcTo: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        clip: vi.fn(),
        measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
        globalAlpha: 1,
        strokeStyle: "",
        fillStyle: "",
        lineWidth: 1,
        lineJoin: "miter",
        lineCap: "butt",
        font: "",
        textAlign: "left",
        textBaseline: "middle",
    } as unknown as CanvasRenderingContext2D;
}

describe("Graph visualization in Visualizer", () => {
    it("creates circular nodes, rim-to-rim weighted edges, and clone ghost on traversal", () => {
        const world = new World();
        const ctx = createMockCtx();
        const vis = new Visualizer();
        vis.setScene(world, ctx);

        vis.setGraph("g", {
            bidirectional: false,
            isTree: false,
            nodes: ["A", "B", "C"],
            edges: [
                { from: "A", to: "B", weight: 5 },
                { from: "B", to: "C" },
            ],
        }, { animate: false });

        const entities = world.getEntities();
        const circles = entities.filter(e => world.entityHas(e, ECCircle));
        const edges = entities.filter(e => world.entityHas(e, ECGraphEdge));
        expect(circles).toHaveLength(3);
        expect(edges).toHaveLength(2);

        const abEdge = edges.map(e => world.getComponent(e, ECGraphEdge)!).find(e => e.weight === 5);
        expect(abEdge).toBeDefined();
        expect(abEdge!.directed).toBe(true);
        expect(abEdge!.highlighted).toBe(false);

        vis.animateGraphTraverse("g", "A", "B", "visit");
        expect(abEdge!.highlighted).toBe(true);
        expect(abEdge!.operationLabel).toBe("visit");
        expect(abEdge!.highlightProgress).toBe(0);
        expect(abEdge!.highlightFromStart).toBe(true);

        // No flying clone ghost should be spawned for traversal.
        const ghosts = world.getEntities().filter(e => world.entityHas(e, ECGhostFlight));
        expect(ghosts).toHaveLength(0);

        // Color sweeps smoothly from source rim to destination rim over time.
        world.update(210);
        expect(abEdge!.highlightProgress).toBeGreaterThan(0);
        expect(abEdge!.highlightProgress).toBeLessThan(1);

        world.update(260);
        expect(abEdge!.highlightProgress).toBe(1);
        expect(ctx.fillText).toHaveBeenCalledWith("5", expect.any(Number), expect.any(Number));
        expect(ctx.fillText).toHaveBeenCalledWith("visit", expect.any(Number), expect.any(Number));

        // Clearing transient decorations clears the temporary operation text but keeps edge highlighted.
        vis.clearTransientDecorations(false);
        expect(abEdge!.highlighted).toBe(true);
        expect(abEdge!.operationLabel).toBe("");

        // Temp variables render alongside the graph frame.
        vis.setVariable("tmpNode", "B", true, 1, [[]], { isTemp: true, animate: false });
        expect(vis.getVariableNames()).toContain("g");
        expect(vis.getVariableNames()).toContain("tmpNode");

        vis.resetScene();
        expect(world.getEntities()).toHaveLength(0);
    });

    it("builds visual snapshots with graph commands and temp variables", () => {
        const res = compileAndRunYasl(`
let g = Graph("A")
g.addEdge("A", "B", 3)
let curr = "A"
g.traverse("A", "B", "visit")
`);
        expect(res.hasErrors).toBe(false);
        const snapshots = buildVisualSnapshots(res.traces);
        expect(snapshots.some(s => s.command.kind === "setGraph")).toBe(true);
        const trav = snapshots.find(s => s.command.kind === "traverseGraph");
        expect(trav).toBeDefined();
        expect(trav!.reverseCommand.kind).toBe("untraverseGraph");
        expect(snapshots.some(s => s.vars.some(v => v.name === "curr"))).toBe(true);
    });

    it("springs newly attached tree nodes from parent and reverses traversal highlights", () => {
        const world = new World();
        const ctx = createMockCtx();
        const vis = new Visualizer();
        vis.setScene(world, ctx);

        const baseTree = {
            bidirectional: false,
            isTree: true,
            root: "R",
            nodes: ["R", "A"],
            edges: [{ from: "R", to: "A" }],
        };
        vis.setGraph("t", baseTree, { animate: false });

        // Attaching child B to R should animate B springing from parent position.
        const expandedTree = {
            bidirectional: false,
            isTree: true,
            root: "R",
            nodes: ["R", "A", "B"],
            edges: [{ from: "R", to: "A" }, { from: "R", to: "B" }],
        };
        vis.setGraph("t", expandedTree, { animate: true, activeNode: "B", activeEdge: { from: "R", to: "B" } });
        const movingNodes = world.getEntities().filter(e => world.entityHas(e, ECCircle) && world.entityHas(e, ECMoveTo));
        expect(movingNodes.length).toBeGreaterThanOrEqual(1);

        world.update(500);

        // Traverse R -> A then reverse it with animateGraphUntraverse.
        vis.animateGraphTraverse("t", "R", "A", "down", expandedTree);
        world.update(500);
        const edgeComp = world.getEntities()
            .map(e => world.getComponent(e, ECGraphEdge))
            .find(e => e && e.operationLabel === "down")!;
        expect(edgeComp.highlighted).toBe(true);
        expect(edgeComp.highlightProgress).toBe(1);

        vis.animateGraphUntraverse("t", "R", "A", { ...expandedTree, visitedNodes: [], visitedEdges: [] });
        world.update(180);
        expect(edgeComp.highlightProgress).toBeGreaterThan(0);
        expect(edgeComp.highlightProgress).toBeLessThan(1);

        world.update(220);
        expect(edgeComp.highlighted).toBe(false);
        expect(edgeComp.highlightProgress).toBe(0);
    });
});
