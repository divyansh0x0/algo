import { describe, expect, it } from "vitest";
import { YaslCompiler } from "../../app/lib/core/yasl/compiler/Compiler";
import { YGraphObj } from "../../app/lib/core/yasl/natives/YGraphObj";
import { YTreeObj } from "../../app/lib/core/yasl/natives/YTreeObj";
import { YLexer } from "../../app/lib/core/yasl/parser/YLexer";
import { YParser } from "../../app/lib/core/yasl/parser/YParser";
import { TracerType, type YTracerGraphTraverse, type YTracerGraphUpdate } from "../../app/lib/core/yasl/tracer/YTracers";
import { YaslVM } from "../../app/lib/core/yasl/vm/YaslVM";
import { compileAndRunYasl } from "../../app/lib/core/yasl/runner";

describe("YGraphObj", () => {
    it("supports undirected and directed weighted edges", () => {
        const undirected = new YGraphObj("A", true);
        undirected.addEdge("A", "B", 5).attach("B", ["C"], [3]);
        expect(undirected.hasEdge("A", "B")).toBe(true);
        expect(undirected.hasEdge("B", "A")).toBe(true);
        expect(undirected.getEdgeWeight("A", "B")).toBe(5);
        expect(undirected.getEdgeWeight("B", "A")).toBe(5);
        expect(undirected.getNeighbors("B")).toEqual(["A", "C"]);
        expect(undirected.getSnapshot().edges).toHaveLength(2);

        const directed = new YGraphObj("A", false);
        directed.addEdge("A", "B", 7);
        expect(directed.hasEdge("A", "B")).toBe(true);
        expect(directed.hasEdge("B", "A")).toBe(false);
        expect(directed.toString()).toContain("A -> B(7)");
    });

    it("supports snapshot restore and copy", () => {
        const g = new YGraphObj("A");
        g.attach("A", ["B", "C"], [2, 4]);
        const snap = g.getSnapshot();
        const cloned = g.copy();

        g.removeNode("B");
        expect(g.hasNode("B")).toBe(false);
        expect(cloned.hasNode("B")).toBe(true);

        g.restoreSnapshot(snap);
        expect(g.hasNode("B")).toBe(true);
        expect(g.getEdgeWeight("A", "B")).toBe(2);
    });
});

describe("YTreeObj", () => {
    it("keeps root and rejects cycles and multiple parents", () => {
        const t = new YTreeObj("R");
        t.attach("R", ["A", "B"]).addChild("A", "C", 10);
        expect(t.getRoot()).toBe("R");
        expect(t.getParent("C")).toBe("A");
        expect(t.getChildren("A")).toEqual(["C"]);
        expect(() => t.addChild("B", "C")).toThrow(/already has parent/);
        expect(() => t.addChild("C", "R")).toThrow(/cycle/);
        expect(() => t.addChild("A", "A")).toThrow(/own child/);

        const snap = t.getSnapshot();
        t.removeNode("A");
        expect(t.hasNode("A")).toBe(false);
        expect(t.hasNode("C")).toBe(false);

        t.restoreSnapshot(snap);
        expect(t.hasNode("C")).toBe(true);
        expect(t.getParent("C")).toBe("A");
    });
});

describe("Graph and Tree in YaslVM", () => {
    it("emits graph update and traverse traces and supports weighted edges", () => {
        const code = `
let g = Graph("A")
g.attach("A", ["B", "C"], [4, 2])
g.traverse("A", "B", "visit")
let neighbors = g.getNeighbors("A")
print(neighbors)
`;
        const res = compileAndRunYasl(code);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.some(l => l.text.includes("B, C"))).toBe(true);

        const updates = res.traces.filter(t => t.type === TracerType.GRAPH_UPDATE) as YTracerGraphUpdate[];
        expect(updates.length).toBeGreaterThan(0);
        expect(updates[0]!.snapshot.edges.some(e => e.weight === 4)).toBe(true);

        const traverses = res.traces.filter(t => t.type === TracerType.GRAPH_TRAVERSE) as YTracerGraphTraverse[];
        expect(traverses.some(t => t.from === "A" && t.to === "B" && t.operation === "visit")).toBe(true);
    });

    it("restores graph mutations cleanly on VM stepBack", () => {
        const code = `let g = Graph("A")\ng.addEdge("A", "B", 3)`;
        const lexer = new YLexer(code);
        const parser = new YParser(lexer.getTokens(), lexer.getLineMap());
        const compiler = new YaslCompiler(lexer.getLineMap());
        const vm = new YaslVM(compiler.compile(parser.getProgram()), { sourceCode: code });

        vm.run();
        expect(vm.snapshot().variables.g).toContain("B(3)");

        while (vm.canStepBack) {
            vm.stepBack();
        }
        expect(vm.snapshot().variables.g).toBeUndefined();
        expect(vm.getTracers().traces).toHaveLength(0);
    });

    it("runs Tree traversal example without errors", () => {
        const code = `
let t = Tree("R")
t.attach("R", ["A", "B"])
t.addChild("A", "C", 9)
t.traverse("R", "A", "down")
print(t.getParent("C"))
print(t.getRoot())
`;
        const res = compileAndRunYasl(code);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(["A", "R"]);
    });
});
