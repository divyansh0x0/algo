import {
    type YExpression,
    YNativeValueWrapper,
    YTypeChecker,
    type YNativeValue,
    YTokenType
} from "../";
import type { LineMap } from "../../LineMap";
import { YEnvironment } from "../environment/environment";
import { YArrayObj } from "../natives/YArrayObj";
import { YTraceList } from "../tracer/YTraceList";
import type { YTracer } from "../tracer/YTracers";
import type { Visitor } from "./Visitor";
import type { YMemPointer } from "../environment/YMemPointer";
import { YArrayNativeMethods } from "../natives/methods/YArrayNativeMethods";
import { YRuntimeContext } from "../tracer/YRuntimeError";
import type {
    DefArrayNode,
    DefFunctionNode,
    ExpAssignNode,
    ExpBinaryNode,
    ExpCallNode,
    ExpIdentifierNode,
    ExpLiteralNode,
    ExpPropertyAccessNode,
    ExpTernaryNode,
    ExpUnaryNode,
    OpIndexingNode,
    OpPostfixNode,
    StmtAssignNode,
    ExpBlockNode,
    StmtBreakNode,
    StmtCaseNode,
    StmtContinueNode,
    StmtDeclarationNode,
    StmtElseIfNode,
    StmtElseNode,
    StmtExpressionNode,
    StmtForNode,
    StmtIfNode,
    StmtReturnNode,
    StmtSwitchNode,
    StmtThenNode,
    StmtWhileNode,
    YNode
} from "../YNode";
import { YError } from "./YError";
import { YNull, type YRuntimeValue } from "./YRuntimeValue";

function CreateYaslValue(val: YNativeValue): YRuntimeValue {
    return { kind: "value", value: new YNativeValueWrapper(val) };
}

function CreateYaslRef(ref: YMemPointer): YRuntimeValue {
    return { kind: "ref", ref };
}

function StringifyNativeValues(nativeVals: YNativeValue[]): string {
    let str = "";

    for (let i = 0; i < nativeVals.length; i++) {
        const nativeVal = nativeVals[i];
        if (nativeVal === null) {
            str += "null";
        } else {
            switch (typeof nativeVal) {
                case "object":
                case "function":
                case "symbol":
                case "bigint":
                case "string":
                case "boolean":
                case "number":
                    str += nativeVal.toString();
                    break;
                default:
                    str += "[unknown]";
                    break;
            }
        }
        if (i < nativeVals.length - 1) {
            str += " ";
        }
    }
    return str;
}

export class TracerVisitor implements Visitor<YRuntimeValue> {
    private rootScope: YEnvironment;
    private currentScope: YEnvironment;
    private tracerList: YTraceList = new YTraceList();
    private ctx = new YRuntimeContext();
    private stdOut: (output: string) => void = () => {};

    constructor(private readonly map: LineMap) {
        this.rootScope = new YEnvironment();
        this.currentScope = this.rootScope;
    }

    setStdOut(listener: (arg: string) => void): void {
        this.stdOut = listener;
    }

    private getLine(node: YNode): number {
        return this.map.getLine(node.startIndex);
    }

    private expectRef(node: YNode): { kind: "ref"; ref: YMemPointer } {
        const rv = node.accept(this);
        if (rv.kind !== "ref") {
            this.ctx.raise({
                node,
                kind: "ReferenceError",
                message: "Expected reference but got a value"
            });
            throw new YError("ReferenceError: Expected reference but got a value");
        }
        return rv;
    }

    private expectValue(node: YNode): { kind: "value"; value: YNativeValueWrapper } {
        const rv = node.accept(this);
        if (rv.kind === "ref") {
            return { kind: "value", value: rv.ref.get() };
        }
        return rv;
    }

    private callArrayMethod(
        objIdentifierNode: ExpIdentifierNode,
        arrayValue: YArrayObj,
        methodIdentifierNode: ExpIdentifierNode,
        args: YExpression[],
    ): YNativeValueWrapper {
        const methodName = methodIdentifierNode.name;
        const valueArgs = args.map(arg => this.expectValue(arg).value);

        return YArrayNativeMethods.call(
            methodName,
            arrayValue,
            valueArgs,
            {
                tracer: this.tracerList,
                line: this.getLine(methodIdentifierNode),
                identifier: objIdentifierNode.name
            }
        );
    }

    private doAssignment(leftNode: YNode, rightNode: YNode): YRuntimeValue {
        const lvalue = this.expectRef(leftNode);
        const rvalue = this.expectValue(rightNode);
        lvalue.ref.set(rvalue.value);
        return rvalue;
    }

    visitDefArray(node: DefArrayNode): YRuntimeValue {
        const arr = new YArrayObj();
        for (const element of node.elements) {
            const val = this.expectValue(element).value;
            arr.push(val);
        }
        return { kind: "value", value: new YNativeValueWrapper(arr) };
    }

    visitDefFunction(_node: DefFunctionNode): YRuntimeValue {
        return YNull;
    }

    visitExpAssign(node: ExpAssignNode): YRuntimeValue {
        return this.doAssignment(node.lvalue, node.rvalue);
    }

    visitExpBinary(node: ExpBinaryNode): YRuntimeValue {
        if (node.op === YTokenType.INLINE_ASSIGN) {
            const operand1 = this.expectRef(node.expLeft).ref;
            const operand2 = this.expectValue(node.expRight).value;
            operand1.set(operand2);
            return CreateYaslValue(operand2.value);
        }

        const operand1 = this.expectValue(node.expLeft).value;
        const operand2 = this.expectValue(node.expRight).value;

        switch (node.op) {
            case YTokenType.PLUS:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value + operand2.value);
                }
                if (operand1.isString() && operand2.isString()) {
                    return CreateYaslValue(operand1.value.concat(operand2.value));
                }
                break;
            case YTokenType.MINUS:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value - operand2.value);
                }
                break;
            case YTokenType.MULTIPLY:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value * operand2.value);
                }
                if (operand1.isString() && operand2.isNumber()) {
                    if (!Number.isInteger(operand2.value) || operand2.value < 0) {
                        throw new YError("String repeat count must be a non-negative integer");
                    }
                    return CreateYaslValue(operand1.value.repeat(operand2.value));
                }
                break;
            case YTokenType.DIVIDE:
                if (operand1.isNumber() && operand2.isNumber()) {
                    if (operand2.value === 0) {
                        throw new YError("Division by zero");
                    }
                    return CreateYaslValue(operand1.value / operand2.value);
                }
                break;
            case YTokenType.MODULO:
                if (operand1.isNumber() && operand2.isNumber()) {
                    if (operand2.value === 0) {
                        throw new YError("Division by zero");
                    }
                    return CreateYaslValue(operand1.value % operand2.value);
                }
                break;
            case YTokenType.BIT_AND:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value & operand2.value);
                }
                break;
            case YTokenType.BIT_OR:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value | operand2.value);
                }
                break;
            case YTokenType.BIT_XOR:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value ^ operand2.value);
                }
                break;
            case YTokenType.BIT_SHIFT_LEFT:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value << operand2.value);
                }
                break;
            case YTokenType.BIT_SHIFT_RIGHT:
                if (operand1.isNumber() && operand2.isNumber()) {
                    return CreateYaslValue(operand1.value >> operand2.value);
                }
                break;
            case YTokenType.AND:
                if (operand1.isBoolean() && operand2.isBoolean()) {
                    return CreateYaslValue(operand1.value && operand2.value);
                }
                break;
            case YTokenType.OR:
                if (operand1.isBoolean() && operand2.isBoolean()) {
                    return CreateYaslValue(operand1.value || operand2.value);
                }
                break;
            default:
                this.ctx.raise({
                    node,
                    message: "Invalid operator",
                    kind: "RuntimeError"
                });
        }
        throw new YError("Invalid binary operation");
    }

    visitExpCall(node: ExpCallNode): YRuntimeValue {
        if (YTypeChecker.isIdentifier(node.qualifiedName)) {
            if (node.qualifiedName.name === "print") {
                const nativeVals = node.args.map(arg => this.expectValue(arg).value.value);
                this.stdOut(StringifyNativeValues(nativeVals));
                return YNull;
            }
            this.ctx.raiseMethodNotFound(node);
            throw new YError(`Unknown function '${node.qualifiedName.name}'`);
        }

        if (YTypeChecker.isPropertyAccess(node.qualifiedName)) {
            const obj = node.qualifiedName.objectNode;
            const prop = node.qualifiedName.propertyNode;
            if (!prop) {
                throw new YError("Invalid property access: property is undefined");
            }

            if (YTypeChecker.isIdentifier(obj) && YTypeChecker.isIdentifier(prop)) {
                const objRef = this.expectRef(obj);
                const nativeVal = objRef.ref.get();
                if (!nativeVal.isArray()) {
                    throw new YError("Object methods not implemented");
                }
                const result = this.callArrayMethod(obj, nativeVal.value, prop, node.args);
                return { kind: "value", value: result };
            }
        }

        this.ctx.raiseMethodNotFound(node);
        throw new YError("Invalid call target");
    }

    visitExpLiteral(node: ExpLiteralNode): YRuntimeValue {
        return { kind: "value", value: node.value };
    }

    visitExpPropertyAccess(_node: ExpPropertyAccessNode): YRuntimeValue {
        return YNull;
    }

    visitExpTernary(_node: ExpTernaryNode): YRuntimeValue {
        return YNull;
    }

    visitExpUnary(_node: ExpUnaryNode): YRuntimeValue {
        return YNull;
    }

    visitExpIdentifier(node: ExpIdentifierNode): YRuntimeValue {
        let currScope: YEnvironment | undefined = this.currentScope;
        let ref: YMemPointer | undefined;
        while (!ref && currScope) {
            ref = currScope.get(node.name);
            currScope = currScope.parent;
        }
        return ref ? CreateYaslRef(ref) : YNull;
    }

    visitOpIndexing(_node: OpIndexingNode): YRuntimeValue {
        return YNull;
    }

    visitOpPostfix(_node: OpPostfixNode): YRuntimeValue {
        return YNull;
    }

    visitStmtAssign(node: StmtAssignNode): YRuntimeValue {
        this.doAssignment(node.lvalue, node.rvalue);
        return YNull;
    }

    expBlockNode(node: ExpBlockNode): YRuntimeValue {
        for (let i = 0; i < node.statements.length; i++) {
            const statement = node.statements[i];
            if (i === node.statements.length - 1) {
                return statement?.accept(this) ?? YNull;
            }
            statement?.accept(this);
        }
        return YNull;
    }

    visitStmtBreak(_node: StmtBreakNode): YRuntimeValue {
        return YNull;
    }

    visitStmtCase(_node: StmtCaseNode): YRuntimeValue {
        return YNull;
    }

    visitStmtContinue(_node: StmtContinueNode): YRuntimeValue {
        return YNull;
    }

    visitStmtDeclaration(node: StmtDeclarationNode): YRuntimeValue {
        const lvalue = node.lvalue;
        if (!node.rvalue) {
            this.currentScope.define(lvalue, YNativeValueWrapper.NULL);
            this.tracerList.emitDeclareVariable(lvalue, this.getLine(node), YNativeValueWrapper.NULL);
            return YNull;
        }
        const rvalue = this.expectValue(node.rvalue);
        this.currentScope.define(lvalue, rvalue.value);
        this.tracerList.emitDeclareVariable(lvalue, this.getLine(node), rvalue.value);
        return rvalue;
    }

    visitStmtExpression(node: StmtExpressionNode): YRuntimeValue {
        return node.exp.accept(this);
    }

    visitStmtElse(_node: StmtElseNode): YRuntimeValue {
        return YNull;
    }

    visitStmtFor(_node: StmtForNode): YRuntimeValue {
        return YNull;
    }

    visitStmtIf(_node: StmtIfNode): YRuntimeValue {
        return YNull;
    }

    visitStmtIfElse(_node: StmtElseIfNode): YRuntimeValue {
        return YNull;
    }

    visitStmtReturn(_node: StmtReturnNode): YRuntimeValue {
        return YNull;
    }

    visitStmtSwitch(_node: StmtSwitchNode): YRuntimeValue {
        return YNull;
    }

    visitStmtThen(_node: StmtThenNode): YRuntimeValue {
        return YNull;
    }

    visitStmtWhile(_node: StmtWhileNode): YRuntimeValue {
        return YNull;
    }

    getTracers(): YTraceList {
        return this.tracerList;
    }

    addTraceListener(param: (trace: YTracer) => void): void {
        this.tracerList.setListener(param);
    }

    getError() {
        return this.ctx.getError();
    }
}
