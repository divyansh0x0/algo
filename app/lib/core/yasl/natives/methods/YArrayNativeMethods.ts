import type { YArrayObj } from "../YArrayObj";
import { YNativeMethodRegistry } from "../YNativeMethodRegistry";
import { YNativeValueWrapper } from "../YNativeValueWrapper";

function assertArgLength(args: YNativeValueWrapper[], expected: number, name: string): void {
    if (args.length !== expected) {
        throw new Error(`${name} expects ${expected} arguments`);
    }
}

function assertInteger(arg: YNativeValueWrapper | undefined, label: string): number {
    if (!arg || !arg.isNumber() || !Number.isInteger(arg.value)) {
        throw new Error(`${label}. Expected integer`);
    }
    return arg.value;
}

export const YArrayNativeMethods = new YNativeMethodRegistry<YArrayObj>();

YArrayNativeMethods.register("swap", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 2, "swap");
    const i = assertInteger(args[0], "Invalid first argument");
    const j = assertInteger(args[1], "Invalid second argument");

    const a = arr.get(i);
    const b = arr.get(j);
    arr.set(j, a);
    arr.set(i, b);

    context.tracer.emitArraySwap(context.identifier ?? "unknown", i, j, context.line, {
        index_var1: context.argVars?.[0],
        index_var2: context.argVars?.[1],
        index_vars1: context.argVarLists?.[0],
        index_vars2: context.argVarLists?.[1],
        index_expr1: context.argExprs?.[0],
        index_expr2: context.argExprs?.[1],
    });
    return YNativeValueWrapper.NULL;
});

YArrayNativeMethods.register("length", (arr, args): YNativeValueWrapper => {
    assertArgLength(args, 0, "length");
    return new YNativeValueWrapper(arr.length());
});

YArrayNativeMethods.register("push", (arr, args, context): YNativeValueWrapper => {
    if (args.length < 1) {
        throw new Error("push expects at least 1 argument");
    }
    for (const arg of args) {
        arr.push(arg.copy());
    }
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line, arr.length() - 1);
    return new YNativeValueWrapper(arr.length());
});

YArrayNativeMethods.register("pop", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 0, "pop");
    const removed = arr.pop();
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line);
    return removed;
});

YArrayNativeMethods.register("insert", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 2, "insert");
    const index = assertInteger(args[0], "Invalid index argument");
    const val = args[1]!;
    arr.insert(index, val.copy());
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line, index);
    return new YNativeValueWrapper(arr.length());
});

YArrayNativeMethods.register("remove", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 1, "remove");
    const index = assertInteger(args[0], "Invalid index argument");
    const removed = arr.remove(index);
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line, index);
    return removed;
});

YArrayNativeMethods.register("slice", (arr, args): YNativeValueWrapper => {
    if (args.length > 2) {
        throw new Error("slice expects 0 to 2 arguments");
    }
    const start = args[0] !== undefined ? assertInteger(args[0], "Invalid start argument") : undefined;
    const end = args[1] !== undefined ? assertInteger(args[1], "Invalid end argument") : undefined;
    return new YNativeValueWrapper(arr.slice(start, end));
});

YArrayNativeMethods.register("reverse", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 0, "reverse");
    arr.reverse();
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line);
    return new YNativeValueWrapper(arr);
});

YArrayNativeMethods.register("clear", (arr, args, context): YNativeValueWrapper => {
    assertArgLength(args, 0, "clear");
    arr.clear();
    context.tracer.emitArrayWrite(context.identifier ?? "unknown", new YNativeValueWrapper(arr), context.line);
    return YNativeValueWrapper.NULL;
});

YArrayNativeMethods.register("indexOf", (arr, args): YNativeValueWrapper => {
    assertArgLength(args, 1, "indexOf");
    return new YNativeValueWrapper(arr.indexOf(args[0]!));
});
