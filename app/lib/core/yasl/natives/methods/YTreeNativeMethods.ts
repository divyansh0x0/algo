import { YArrayObj } from "../YArrayObj";
import type { YTreeObj } from "../YTreeObj";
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

export const YTreeNativeMethods = new YNativeMethodRegistry<YTreeObj>();

YTreeNativeMethods.register("setRoot", (tree, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("setRoot expects 1 argument");
    const id = toNodeId(args[0], "setRoot");
    tree.setRoot(id);
    context.tracer.emitGraphUpdate(context.identifier ?? "tree", tree.getSnapshot(), true, "setRoot", context.line, id);
    return YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("getRoot", (tree, args): YNativeValueWrapper => {
    if (args.length !== 0) throw new Error("getRoot expects 0 arguments");
    const root = tree.getRoot();
    return root !== null ? new YNativeValueWrapper(root) : YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("addChild", (tree, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("addChild expects 2 or 3 arguments");
    const parent = toNodeId(args[0], "addChild");
    const child = toNodeId(args[1], "addChild");
    const weight = toOptionalWeight(args[2], "addChild");
    tree.addChild(parent, child, weight);
    context.tracer.emitGraphUpdate(
        context.identifier ?? "tree",
        tree.getSnapshot(),
        true,
        "addChild",
        context.line,
        child,
        { from: parent, to: child },
    );
    return YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("attach", (tree, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("attach expects 2 or 3 arguments");
    const parent = toNodeId(args[0], "attach");
    const listArg = args[1];
    if (!listArg || !listArg.isArray()) {
        throw new Error("attach expects an array of child node ids as the second argument");
    }
    const children = listArg.value.getArray().map(item => toNodeId(item, "attach"));
    let weights: Array<number | undefined> | undefined;
    if (args[2] !== undefined && !args[2].isNull()) {
        if (!args[2].isArray()) {
            throw new Error("attach expects an array of weights as the third argument");
        }
        weights = args[2].value.getArray().map(item => toOptionalWeight(item, "attach"));
    }
    tree.attach(parent, children, weights);
    context.tracer.emitGraphUpdate(context.identifier ?? "tree", tree.getSnapshot(), true, "attach", context.line, parent);
    return YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("removeNode", (tree, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("removeNode expects 1 argument");
    const id = toNodeId(args[0], "removeNode");
    const removed = tree.removeNode(id);
    if (removed) {
        context.tracer.emitGraphUpdate(context.identifier ?? "tree", tree.getSnapshot(), true, "removeNode", context.line);
    }
    return new YNativeValueWrapper(removed);
});

YTreeNativeMethods.register("getChildren", (tree, args, context): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("getChildren expects 1 argument");
    const id = toNodeId(args[0], "getChildren");
    const children = tree.getChildren(id);
    if (children.length > 0) {
        context.tracer.emitGraphTraverse(
            context.identifier ?? "tree",
            id,
            children[0]!,
            "children",
            true,
            tree.getSnapshot(),
            context.line,
        );
    }
    return new YNativeValueWrapper(new YArrayObj(children.map(c => new YNativeValueWrapper(c))));
});

YTreeNativeMethods.register("getParent", (tree, args): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("getParent expects 1 argument");
    const parent = tree.getParent(toNodeId(args[0], "getParent"));
    return parent !== null ? new YNativeValueWrapper(parent) : YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("getNodes", (tree, args): YNativeValueWrapper => {
    if (args.length !== 0) throw new Error("getNodes expects 0 arguments");
    return new YNativeValueWrapper(new YArrayObj(tree.getNodes().map(n => new YNativeValueWrapper(n))));
});

YTreeNativeMethods.register("hasNode", (tree, args): YNativeValueWrapper => {
    if (args.length !== 1) throw new Error("hasNode expects 1 argument");
    return new YNativeValueWrapper(tree.hasNode(toNodeId(args[0], "hasNode")));
});

YTreeNativeMethods.register("traverse", (tree, args, context): YNativeValueWrapper => {
    if (args.length < 2 || args.length > 3) throw new Error("traverse expects 2 or 3 arguments");
    const from = toNodeId(args[0], "traverse");
    const to = toNodeId(args[1], "traverse");
    const label = args[2] !== undefined && !args[2].isNull() ? String(args[2].value) : "traverse";
    if (!tree.hasEdge(from, to)) {
        throw new Error(`No edge from '${from}' to '${to}'`);
    }
    context.tracer.emitGraphTraverse(
        context.identifier ?? "tree",
        from,
        to,
        label,
        true,
        tree.getSnapshot(),
        context.line,
    );
    return YNativeValueWrapper.NULL;
});

YTreeNativeMethods.register("length", (tree, args): YNativeValueWrapper => {
    if (args.length !== 0) throw new Error("length expects 0 arguments");
    return new YNativeValueWrapper(tree.size());
});
