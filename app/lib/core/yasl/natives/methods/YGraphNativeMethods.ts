import { YArrayObj } from "../YArrayObj";
import type { YGraphObj } from "../YGraphObj";
import { YNativeMethodRegistry } from "../YNativeMethodRegistry";
import { YNativeValueWrapper } from "../YNativeValueWrapper";

function toNodeId(arg: YNativeValueWrapper | undefined, methodName: string): string {
    if (!arg || arg.isNull() || arg.isArray() || arg.isGraph() || arg.isTree()) {
        throw new Error(`${methodName} expects a node id (string, number, or boolean)`);
    }
    return String(arg.value);
}

function toOptionalWeight(arg: YNativeValueWrapper | undefined, methodName: string): number | undefined {
    if (arg === undefined || arg.isNull()) return undefined;
    if (!arg.isNumber()) {
        throw new Error(`${methodName} expects a number weight`);
    }
    return arg.value;
}

export const YGraphNativeMethods = new YNativeMethodRegistry<YGraphObj>();

YGraphNativeMethods.register("addNode", (graph, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("addNode expects 1 argument");
    const id = toNodeId(args[0], "addNode");
    graph.addNode(id);
    context.tracer.emitGraphUpdate(context.identifier ?? "graph", graph.getSnapshot(), false, "addNode", context.line, id);
    return YNativeValueWrapper.NULL;
});

YGraphNativeMethods.register("addEdge", (graph, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("addEdge expects 2 or 3 arguments");
    const from = toNodeId(args[0], "addEdge");
    const to = toNodeId(args[1], "addEdge");
    const weight = toOptionalWeight(args[2], "addEdge");
    graph.addEdge(from, to, weight);
    const snap = graph.getSnapshot();
    context.tracer.emitGraphUpdate(context.identifier ?? "graph", snap, false, "addEdge", context.line, to, { from, to });
    return YNativeValueWrapper.NULL;
});

YGraphNativeMethods.register("attach", (graph, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("attach expects 2 or 3 arguments");
    const parent = toNodeId(args[0], "attach");
    const listArg = args[1];
    if (!listArg || !listArg.isArray()) {
        throw new Error("attach expects an array of neighbor node ids as the second argument");
    }
    const targets = listArg.value.getArray().map(item => toNodeId(item, "attach"));
    let weights: Array<number | undefined> | undefined;
    if (args[2] !== undefined && !args[2].isNull()) {
        if (!args[2].isArray()) {
            throw new Error("attach expects an array of weights as the third argument");
        }
        weights = args[2].value.getArray().map(item => toOptionalWeight(item, "attach"));
    }
    graph.attach(parent, targets, weights);
    context.tracer.emitGraphUpdate(context.identifier ?? "graph", graph.getSnapshot(), false, "attach", context.line, parent);
    return YNativeValueWrapper.NULL;
});

YGraphNativeMethods.register("removeNode", (graph, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("removeNode expects 1 argument");
    const id = toNodeId(args[0], "removeNode");
    const removed = graph.removeNode(id);
    if (removed) {
        context.tracer.emitGraphUpdate(context.identifier ?? "graph", graph.getSnapshot(), false, "removeNode", context.line);
    }
    return new YNativeValueWrapper(removed);
});

YGraphNativeMethods.register("removeEdge", (graph, args, context): YNativeValueWrapper => {
    if (args.length !== 2) throw new Error("removeEdge expects 2 arguments");
    const from = toNodeId(args[0], "removeEdge");
    const to = toNodeId(args[1], "removeEdge");
    const removed = graph.removeEdge(from, to);
    if (removed) {
        context.tracer.emitGraphUpdate(context.identifier ?? "graph", graph.getSnapshot(), false, "removeEdge", context.line);
    }
    return new YNativeValueWrapper(removed);
});

YGraphNativeMethods.register("getNeighbors", (graph, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("getNeighbors expects 1 argument");
    const id = toNodeId(args[0], "getNeighbors");
    const neighbors = graph.getNeighbors(id);
    if (neighbors.length > 0) {
        context.tracer.emitGraphTraverse(
            context.identifier ?? "graph",
            id,
            neighbors[0]!,
            "neighbors",
            false,
            graph.getSnapshot(),
            context.line,
        );
    }
    return new YNativeValueWrapper(new YArrayObj(neighbors.map(n => new YNativeValueWrapper(n))));
});

YGraphNativeMethods.register("getNodes", (graph, args): YNativeValueWrapper => {
    if (args.length !== 0) throw new Error("getNodes expects 0 arguments");
    return new YNativeValueWrapper(new YArrayObj(graph.getNodes().map(n => new YNativeValueWrapper(n))));
});

YGraphNativeMethods.register("hasNode", (graph, args): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("hasNode expects 1 argument");
    return new YNativeValueWrapper(graph.hasNode(toNodeId(args[0], "hasNode")));
});

YGraphNativeMethods.register("hasEdge", (graph, args, context): YNativeValueWrapper => {
    if (args.length !== 2) throw new Error("hasEdge expects 2 arguments");
    const from = toNodeId(args[0], "hasEdge");
    const to = toNodeId(args[1], "hasEdge");
    const exists = graph.hasEdge(from, to);
    if (exists) {
        context.tracer.emitGraphTraverse(
            context.identifier ?? "graph",
            from,
            to,
            "hasEdge",
            false,
            graph.getSnapshot(),
            context.line,
        );
    }
    return new YNativeValueWrapper(exists);
});

YGraphNativeMethods.register("getWeight", (graph, args): YNativeValueWrapper => {
    if (args.length !== 2) throw new Error("getWeight expects 2 arguments");
    const from = toNodeId(args[0], "getWeight");
    const to = toNodeId(args[1], "getWeight");
    const w = graph.getEdgeWeight(from, to);
    return w !== undefined ? new YNativeValueWrapper(w) : YNativeValueWrapper.NULL;
});

YGraphNativeMethods.register("traverse", (graph, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("traverse expects 2 or 3 arguments");
    const from = toNodeId(args[0], "traverse");
    const to = toNodeId(args[1], "traverse");
    const label = args[2] !== undefined && !args[2].isNull() ? String(args[2].value) : "traverse";
    if (!graph.hasEdge(from, to)) {
        throw new Error(`No edge from '${from}' to '${to}'`);
    }
    context.tracer.emitGraphTraverse(
        context.identifier ?? "graph",
        from,
        to,
        label,
        false,
        graph.getSnapshot(),
        context.line,
    );
    return YNativeValueWrapper.NULL;
});

YGraphNativeMethods.register("length", (graph, args): YNativeValueWrapper => {
    if (args.length !== 0) throw new Error("length expects 0 arguments");
    return new YNativeValueWrapper(graph.size());
});
