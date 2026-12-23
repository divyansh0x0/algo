import type { LineMap } from "../../LineMap";
import { type YExpression, YNodeType, type YProgram, type YStatement } from "../YAst";
import type {
    DefArrayNode,
    DefFunctionNode,
    ExpAssignNode,
    ExpBinaryNode,
    ExpBlockNode,
    ExpCallNode,
    ExpIdentifierNode,
    ExpLiteralNode,
    ExpPropertyAccessNode,
    ExpTernaryNode,
    ExpUnaryNode,
    OpIndexingNode,
    OpPostfixNode,
    StmtAssignNode,
    StmtDeclarationNode,
    StmtExpressionNode,
    StmtForInNode,
    StmtForNode,
    StmtIfNode,
    StmtReturnNode,
    StmtSwitchNode,
    StmtWhileNode,
    YNode,
} from "../YNode";
import { YTypeChecker } from "../YTypeChecker";
import { type YTokenBinaryOp, YTokenType } from "../YToken";
import { getCompoundAssignmentOp } from "../parser/YHelpers";
import { type CompiledProgram, type Instruction, OpCode, type SourceMapEntry, type VMConstValue } from "./Bytecode";

interface LoopContext {
    scopeDepth: number;
    breakPatches: number[];
    continuePatches: number[];
    continueTarget: number | null;
    allowContinue: boolean;
}

function collectIdentifierNames(expr: YExpression, out: Set<string> = new Set()): string[] {
    switch (expr.type) {
        case YNodeType.EXP_IDENTIFIER:
            out.add((expr as ExpIdentifierNode).name);
            break;
        case YNodeType.EXP_BINARY: {
            const bin = expr as ExpBinaryNode;
            collectIdentifierNames(bin.expLeft, out);
            collectIdentifierNames(bin.expRight, out);
            break;
        }
        case YNodeType.EXP_UNARY:
            collectIdentifierNames((expr as ExpUnaryNode).expression, out);
            break;
        case YNodeType.OP_TERNARY: {
            const tern = expr as ExpTernaryNode;
            collectIdentifierNames(tern.condition, out);
            collectIdentifierNames(tern.true_statement, out);
            collectIdentifierNames(tern.false_statement, out);
            break;
        }
        default:
            break;
    }
    return Array.from(out);
}

function formatShortExpr(expr: YExpression): string | undefined {
    switch (expr.type) {
        case YNodeType.EXP_LITERAL: {
            const v = (expr as ExpLiteralNode).value.value;
            return v === null ? "null" : String(v);
        }
        case YNodeType.EXP_IDENTIFIER:
            return (expr as ExpIdentifierNode).name;
        case YNodeType.EXP_BINARY: {
            const bin = expr as ExpBinaryNode;
            const left = formatShortExpr(bin.expLeft);
            const right = formatShortExpr(bin.expRight);
            if (!left || !right) return undefined;
            const text = `${left} ${bin.op} ${right}`;
            return text.length <= 14 ? text : undefined;
        }
        case YNodeType.EXP_UNARY: {
            const un = expr as ExpUnaryNode;
            const inner = formatShortExpr(un.expression);
            if (!inner) return undefined;
            return `${un.op}${inner}`;
        }
        default:
            return undefined;
    }
}

function buildIndexMeta(indexExpr: YExpression): { indexVar?: string; indexVars?: string[]; indexExpr?: string } {
    if (indexExpr.type === YNodeType.EXP_IDENTIFIER) {
        const name = (indexExpr as ExpIdentifierNode).name;
        return { indexVar: name, indexVars: [name] };
    }
    if (indexExpr.type === YNodeType.EXP_LITERAL) {
        return {};
    }
    const vars = collectIdentifierNames(indexExpr);
    const label = formatShortExpr(indexExpr);
    return {
        indexVars: vars.length > 0 ? vars : undefined,
        indexExpr: label,
    };
}

export class YaslCompiler {
    private instructions: Instruction[] = [];
    private sourceMap: SourceMapEntry[] = [];
    private loopStack: LoopContext[] = [];
    private scopeDepth = 0;
    private tempCounter = 0;

    constructor(private readonly lineMap: LineMap) {
    }

    compile(program: YProgram): CompiledProgram {
        this.instructions = [];
        this.sourceMap = [];
        this.loopStack = [];
        this.scopeDepth = 0;
        this.tempCounter = 0;

        for (const stmt of program.getStatements()) {
            this.compileStatement(stmt);
        }

        const lastLoc = this.sourceMap[this.sourceMap.length - 1] ?? {
            line: 0,
            column: 0,
            endLine: 0,
            endColumn: 0,
            startIndex: 0,
            endIndex: 0,
        };
        this.instructions.push({ op: OpCode.HALT });
        this.sourceMap.push(lastLoc);

        return {
            instructions: this.instructions,
            sourceMap: this.sourceMap,
        };
    }

    private nextTemp(prefix: string): string {
        return `__${prefix}_${this.tempCounter++}`;
    }

    private locOf(node: YNode): SourceMapEntry {
        const [line, column] = this.lineMap.indexToLineCol(node.startIndex);
        const [endLine, endColumn] = this.lineMap.indexToLineCol(node.endIndex);
        return {
            line,
            column,
            endLine,
            endColumn,
            startIndex: node.startIndex,
            endIndex: node.endIndex,
        };
    }

    private emit(inst: Instruction, node: YNode): number {
        const index = this.instructions.length;
        this.instructions.push(inst);
        this.sourceMap.push(this.locOf(node));
        return index;
    }

    private patchJump(instIndex: number, target: number): void {
        const inst = this.instructions[instIndex];
        if (inst && (inst.op === OpCode.JUMP || inst.op === OpCode.JUMP_IF_FALSE || inst.op === OpCode.JUMP_IF_TRUE)) {
            inst.target = target;
        }
    }

    private emitExitScopes(count: number, node: YNode): void {
        for (let i = 0; i < count; i++) {
            this.emit({ op: OpCode.EXIT_SCOPE }, node);
        }
    }

    private compileStatement(stmt: YStatement): void {
        switch (stmt.type) {
            case YNodeType.STMT_BLOCK:
                this.compileBlock(stmt as ExpBlockNode);
                break;
            case YNodeType.STMT_DECLARATION:
                this.compileDeclaration(stmt as StmtDeclarationNode);
                break;
            case YNodeType.STMT_ASSIGN:
                this.compileAssignStmt(stmt as StmtAssignNode);
                break;
            case YNodeType.STMT_EXPRESSION: {
                const exprStmt = stmt as StmtExpressionNode;
                this.compileExpression(exprStmt.exp);
                this.emit({ op: OpCode.POP }, exprStmt);
                break;
            }
            case YNodeType.STMT_IF:
                this.compileIf(stmt as StmtIfNode);
                break;
            case YNodeType.STMT_WHILE:
                this.compileWhile(stmt as StmtWhileNode);
                break;
            case YNodeType.STMT_FOR:
                this.compileFor(stmt as StmtForNode);
                break;
            case YNodeType.STMT_FOR_IN:
                this.compileForIn(stmt as StmtForInNode);
                break;
            case YNodeType.STMT_SWITCH:
                this.compileSwitch(stmt as StmtSwitchNode);
                break;
            case YNodeType.DEF_FUNCTION:
                this.compileFunction(stmt as DefFunctionNode);
                break;
            case YNodeType.STMT_RETURN: {
                const ret = stmt as StmtReturnNode;
                if (ret.value) {
                    this.compileExpression(ret.value);
                } else {
                    this.emit({ op: OpCode.LOAD_CONST, value: null }, ret);
                }
                this.emit({ op: OpCode.RET }, ret);
                break;
            }
            case YNodeType.STMT_BREAK: {
                const ctx = this.loopStack[this.loopStack.length - 1];
                if (!ctx) {
                    throw new Error("'break' can only be used inside a loop or switch");
                }
                this.emitExitScopes(this.scopeDepth - ctx.scopeDepth, stmt);
                ctx.breakPatches.push(this.emit({ op: OpCode.JUMP, target: -1 }, stmt));
                break;
            }
            case YNodeType.STMT_CONTINUE: {
                const ctx = this.findContinueTarget();
                if (!ctx) {
                    throw new Error("'continue' can only be used inside a loop");
                }
                this.emitExitScopes(this.scopeDepth - ctx.scopeDepth, stmt);
                if (ctx.continueTarget !== null) {
                    this.emit({ op: OpCode.JUMP, target: ctx.continueTarget }, stmt);
                } else {
                    ctx.continuePatches.push(this.emit({ op: OpCode.JUMP, target: -1 }, stmt));
                }
                break;
            }
            case YNodeType.STMT_IMPORT:
                // Imports are resolved before compilation via ModuleResolver.
                break;
            default:
                break;
        }
    }

    private findContinueTarget(): LoopContext | null {
        for (let i = this.loopStack.length - 1; i >= 0; i--) {
            if (this.loopStack[i]!.allowContinue) {
                return this.loopStack[i]!;
            }
        }
        return null;
    }

    private compileBlock(block: ExpBlockNode): void {
        this.emit({ op: OpCode.ENTER_SCOPE }, block);
        this.scopeDepth++;
        for (const stmt of block.statements) {
            this.compileStatement(stmt);
        }
        this.scopeDepth--;
        this.emit({ op: OpCode.EXIT_SCOPE }, block);
    }

    private compileDeclaration(decl: StmtDeclarationNode): void {
        if (decl.rvalue) {
            this.compileExpression(decl.rvalue);
        } else {
            this.emit({ op: OpCode.LOAD_CONST, value: null }, decl);
        }
        this.emit({ op: OpCode.STORE_VAR, name: decl.lvalue, declare: true, isConst: decl.isConst }, decl);
    }

    private compileAssignStmt(stmt: StmtAssignNode): void {
        const compoundOp = getCompoundAssignmentOp(stmt.operator);
        if (stmt.lvalue.type === YNodeType.EXP_IDENTIFIER) {
            const id = stmt.lvalue as ExpIdentifierNode;
            let deltaHint: number | undefined;
            if (compoundOp !== null) {
                this.emit({ op: OpCode.LOAD_VAR, name: id.name }, id);
                this.compileExpression(stmt.rvalue);
                this.emit({ op: OpCode.BINARY, operator: compoundOp as YTokenBinaryOp }, stmt);
                if (stmt.rvalue.type === YNodeType.EXP_LITERAL) {
                    const raw = (stmt.rvalue as ExpLiteralNode).value.value;
                    if (typeof raw === "number" && Number.isFinite(raw)) {
                        if (compoundOp === YTokenType.PLUS) deltaHint = raw;
                        if (compoundOp === YTokenType.MINUS) deltaHint = -raw;
                    }
                }
            } else {
                this.compileExpression(stmt.rvalue);
            }
            this.emit({ op: OpCode.STORE_VAR, name: id.name, declare: false, deltaHint }, stmt);
            return;
        }

        if (stmt.lvalue.type === YNodeType.OP_INDEXING) {
            const idxNode = stmt.lvalue as OpIndexingNode;
            const arrayName = YTypeChecker.isIdentifier(idxNode.operand) ? idxNode.operand.name : undefined;
            const idxMeta = buildIndexMeta(idxNode.index);
            if (compoundOp !== null) {
                const arrTemp = this.nextTemp("arr");
                const idxTemp = this.nextTemp("idx");
                this.compileExpression(idxNode.operand);
                this.emit({ op: OpCode.STORE_VAR, name: arrTemp, declare: true, hidden: true }, idxNode);
                this.compileExpression(idxNode.index);
                this.emit({ op: OpCode.STORE_VAR, name: idxTemp, declare: true, hidden: true }, idxNode);

                this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, idxNode);
                this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, idxNode);
                this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, idxNode);
                this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, idxNode);
                this.emit({ op: OpCode.ARRAY_GET, arrayName, ...idxMeta }, idxNode);
                this.compileExpression(stmt.rvalue);
                this.emit({ op: OpCode.BINARY, operator: compoundOp as YTokenBinaryOp }, stmt);
                this.emit({ op: OpCode.ARRAY_SET, arrayName, ...idxMeta }, stmt);
                this.emit({ op: OpCode.POP }, stmt);
            } else {
                this.compileExpression(idxNode.operand);
                this.compileExpression(idxNode.index);
                this.compileExpression(stmt.rvalue);
                this.emit({ op: OpCode.ARRAY_SET, arrayName, ...idxMeta }, stmt);
                this.emit({ op: OpCode.POP }, stmt);
            }
            return;
        }

        throw new Error("Invalid assignment target");
    }

    private compileIf(stmt: StmtIfNode): void {
        const endPatches: number[] = [];

        this.compileExpression(stmt.condition);
        let nextBranchPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, stmt.condition);
        this.compileStatement(stmt.consequent);
        endPatches.push(this.emit({ op: OpCode.JUMP, target: -1 }, stmt.consequent));

        for (const elif of stmt.elseIfs) {
            this.patchJump(nextBranchPatch, this.instructions.length);
            this.compileExpression(elif.condition);
            nextBranchPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, elif.condition);
            this.compileStatement(elif.consequent);
            endPatches.push(this.emit({ op: OpCode.JUMP, target: -1 }, elif.consequent));
        }

        this.patchJump(nextBranchPatch, this.instructions.length);
        if (stmt.alternate) {
            this.compileStatement(stmt.alternate.body);
        }

        const endIp = this.instructions.length;
        for (const patch of endPatches) {
            this.patchJump(patch, endIp);
        }
    }

    private compileWhile(stmt: StmtWhileNode): void {
        const loopStart = this.instructions.length;
        const ctx: LoopContext = {
            scopeDepth: this.scopeDepth,
            breakPatches: [],
            continuePatches: [],
            continueTarget: loopStart,
            allowContinue: true,
        };
        this.loopStack.push(ctx);

        this.compileExpression(stmt.condition);
        const exitPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, stmt.condition);
        this.compileStatement(stmt.body);
        this.emit({ op: OpCode.JUMP, target: loopStart }, stmt);

        const endIp = this.instructions.length;
        this.patchJump(exitPatch, endIp);
        for (const patch of ctx.breakPatches) {
            this.patchJump(patch, endIp);
        }
        this.loopStack.pop();
    }

    private compileFor(stmt: StmtForNode): void {
        this.emit({ op: OpCode.ENTER_SCOPE }, stmt);
        this.scopeDepth++;

        if (stmt.init) {
            this.compileStatement(stmt.init);
        }

        const condIp = this.instructions.length;
        let exitPatch: number | null = null;
        if (stmt.condition) {
            this.compileExpression(stmt.condition);
            exitPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, stmt.condition);
        }

        const ctx: LoopContext = {
            scopeDepth: this.scopeDepth,
            breakPatches: [],
            continuePatches: [],
            continueTarget: null,
            allowContinue: true,
        };
        this.loopStack.push(ctx);

        this.compileStatement(stmt.body);

        const updateIp = this.instructions.length;
        for (const patch of ctx.continuePatches) {
            this.patchJump(patch, updateIp);
        }

        if (stmt.update) {
            this.compileStatement(stmt.update);
        }
        this.emit({ op: OpCode.JUMP, target: condIp }, stmt);

        const endIp = this.instructions.length;
        if (exitPatch !== null) {
            this.patchJump(exitPatch, endIp);
        }
        for (const patch of ctx.breakPatches) {
            this.patchJump(patch, endIp);
        }
        this.loopStack.pop();

        this.scopeDepth--;
        this.emit({ op: OpCode.EXIT_SCOPE }, stmt);
    }

    private compileForIn(stmt: StmtForInNode): void {
        const arrTemp = this.nextTemp("forin_arr");
        const idxTemp = this.nextTemp("forin_idx");

        this.emit({ op: OpCode.ENTER_SCOPE }, stmt);
        this.scopeDepth++;

        this.compileExpression(stmt.iterable);
        this.emit({ op: OpCode.STORE_VAR, name: arrTemp, declare: true, hidden: true }, stmt);
        this.emit({ op: OpCode.LOAD_CONST, value: 0 }, stmt);
        this.emit({ op: OpCode.STORE_VAR, name: idxTemp, declare: true, hidden: true }, stmt);

        const condIp = this.instructions.length;
        this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, stmt);
        this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, stmt);
        this.emit({ op: OpCode.CALL_METHOD, method: "length", argCount: 0, targetVar: arrTemp }, stmt);
        this.emit({ op: OpCode.BINARY, operator: YTokenType.LESS_THAN }, stmt);
        const exitPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, stmt);

        // Define loop variable inside iteration body scope
        this.emit({ op: OpCode.ENTER_SCOPE }, stmt);
        this.scopeDepth++;
        this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, stmt);
        this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, stmt);
        this.emit({ op: OpCode.ARRAY_GET, arrayName: arrTemp }, stmt);
        this.emit({ op: OpCode.STORE_VAR, name: stmt.variable, declare: true }, stmt);

        const ctx: LoopContext = {
            scopeDepth: this.scopeDepth - 1,
            breakPatches: [],
            continuePatches: [],
            continueTarget: null,
            allowContinue: true,
        };
        this.loopStack.push(ctx);

        this.compileStatement(stmt.body);

        this.scopeDepth--;
        this.emit({ op: OpCode.EXIT_SCOPE }, stmt);

        const updateIp = this.instructions.length;
        for (const patch of ctx.continuePatches) {
            this.patchJump(patch, updateIp);
        }

        this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, stmt);
        this.emit({ op: OpCode.LOAD_CONST, value: 1 }, stmt);
        this.emit({ op: OpCode.BINARY, operator: YTokenType.PLUS }, stmt);
        this.emit({ op: OpCode.STORE_VAR, name: idxTemp, declare: false, hidden: true }, stmt);
        this.emit({ op: OpCode.JUMP, target: condIp }, stmt);

        const endIp = this.instructions.length;
        this.patchJump(exitPatch, endIp);
        for (const patch of ctx.breakPatches) {
            this.patchJump(patch, endIp);
        }
        this.loopStack.pop();

        this.scopeDepth--;
        this.emit({ op: OpCode.EXIT_SCOPE }, stmt);
    }

    private compileSwitch(stmt: StmtSwitchNode): void {
        const discTemp = this.nextTemp("switch");
        this.emit({ op: OpCode.ENTER_SCOPE }, stmt);
        this.scopeDepth++;

        this.compileExpression(stmt.discriminant);
        this.emit({ op: OpCode.STORE_VAR, name: discTemp, declare: true, hidden: true }, stmt.discriminant);

        const ctx: LoopContext = {
            scopeDepth: this.scopeDepth,
            breakPatches: [],
            continuePatches: [],
            continueTarget: null,
            allowContinue: false,
        };
        this.loopStack.push(ctx);

        const bodyPatches: Array<{ testPatch: number; caseIndex: number }> = [];
        let defaultIndex = -1;
        for (let i = 0; i < stmt.cases.length; i++) {
            const c = stmt.cases[i]!;
            if (c.test === null) {
                defaultIndex = i;
                continue;
            }
            this.emit({ op: OpCode.LOAD_VAR, name: discTemp }, c);
            this.compileExpression(c.test);
            this.emit({ op: OpCode.BINARY, operator: YTokenType.EQUAL_EQUAL }, c);
            const patch = this.emit({ op: OpCode.JUMP_IF_TRUE, target: -1 }, c);
            bodyPatches.push({ testPatch: patch, caseIndex: i });
        }

        const fallbackJump = this.emit({ op: OpCode.JUMP, target: -1 }, stmt);
        const caseIps: number[] = [];
        for (let i = 0; i < stmt.cases.length; i++) {
            caseIps.push(this.instructions.length);
            const c = stmt.cases[i]!;
            for (const bodyStmt of c.consequent) {
                this.compileStatement(bodyStmt);
            }
        }

        const endIp = this.instructions.length;
        for (const { testPatch, caseIndex } of bodyPatches) {
            this.patchJump(testPatch, caseIps[caseIndex]!);
        }
        this.patchJump(fallbackJump, defaultIndex !== -1 ? caseIps[defaultIndex]! : endIp);
        for (const patch of ctx.breakPatches) {
            this.patchJump(patch, endIp);
        }
        this.loopStack.pop();

        this.scopeDepth--;
        this.emit({ op: OpCode.EXIT_SCOPE }, stmt);
    }

    private compileFunction(fn: DefFunctionNode): void {
        const skipPatch = this.emit({ op: OpCode.JUMP, target: -1 }, fn);
        const entryIp = this.instructions.length;

        const savedScopeDepth = this.scopeDepth;
        const savedLoops = this.loopStack;
        this.scopeDepth = 0;
        this.loopStack = [];

        for (const stmt of fn.body.statements) {
            this.compileStatement(stmt);
        }
        this.emit({ op: OpCode.LOAD_CONST, value: null }, fn.body);
        this.emit({ op: OpCode.RET }, fn.body);

        this.scopeDepth = savedScopeDepth;
        this.loopStack = savedLoops;

        const [startLine] = this.lineMap.indexToLineCol(fn.startIndex);
        const [endLine] = this.lineMap.indexToLineCol(fn.endIndex);
        this.patchJump(skipPatch, this.instructions.length);
        this.emit({
            op: OpCode.DEF_FN,
            name: fn.identifier_name,
            params: [...fn.params],
            entryIp,
            startLine,
            endLine,
        }, fn);
    }

    private compileExpression(expr: YExpression): void {
        switch (expr.type) {
            case YNodeType.EXP_LITERAL: {
                const lit = expr as ExpLiteralNode;
                this.emit({ op: OpCode.LOAD_CONST, value: lit.value.value as VMConstValue }, lit);
                break;
            }
            case YNodeType.EXP_IDENTIFIER: {
                const id = expr as ExpIdentifierNode;
                this.emit({ op: OpCode.LOAD_VAR, name: id.name }, id);
                break;
            }
            case YNodeType.DEF_ARRAY: {
                const arr = expr as DefArrayNode;
                for (const el of arr.elements) {
                    this.compileExpression(el);
                }
                this.emit({ op: OpCode.MAKE_ARRAY, count: arr.elements.length }, arr);
                break;
            }
            case YNodeType.EXP_UNARY: {
                const un = expr as ExpUnaryNode;
                this.compileExpression(un.expression);
                this.emit({ op: OpCode.UNARY, operator: un.op }, un);
                break;
            }
            case YNodeType.EXP_BINARY:
                this.compileBinary(expr as ExpBinaryNode);
                break;
            case YNodeType.EXP_ASSIGN: {
                const assign = expr as ExpAssignNode;
                if (assign.lvalue.type === YNodeType.EXP_IDENTIFIER) {
                    const id = assign.lvalue as ExpIdentifierNode;
                    this.compileExpression(assign.rvalue);
                    this.emit({ op: OpCode.DUP }, assign);
                    this.emit({ op: OpCode.STORE_VAR, name: id.name, declare: false }, assign);
                } else if (assign.lvalue.type === YNodeType.OP_INDEXING) {
                    const idx = assign.lvalue as OpIndexingNode;
                    const arrayName = YTypeChecker.isIdentifier(idx.operand) ? idx.operand.name : undefined;
                    const idxMeta = buildIndexMeta(idx.index);
                    this.compileExpression(idx.operand);
                    this.compileExpression(idx.index);
                    this.compileExpression(assign.rvalue);
                    this.emit({ op: OpCode.ARRAY_SET, arrayName, ...idxMeta }, assign);
                } else {
                    throw new Error("Invalid assignment target");
                }
                break;
            }
            case YNodeType.OP_TERNARY: {
                const tern = expr as ExpTernaryNode;
                this.compileExpression(tern.condition);
                const falsePatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1 }, tern.condition);
                this.compileExpression(tern.true_statement);
                const endPatch = this.emit({ op: OpCode.JUMP, target: -1 }, tern.true_statement);
                this.patchJump(falsePatch, this.instructions.length);
                this.compileExpression(tern.false_statement);
                this.patchJump(endPatch, this.instructions.length);
                break;
            }
            case YNodeType.OP_INDEXING: {
                const idx = expr as OpIndexingNode;
                const arrayName = YTypeChecker.isIdentifier(idx.operand) ? idx.operand.name : undefined;
                const idxMeta = buildIndexMeta(idx.index);
                this.compileExpression(idx.operand);
                this.compileExpression(idx.index);
                this.emit({ op: OpCode.ARRAY_GET, arrayName, ...idxMeta }, idx);
                break;
            }
            case YNodeType.OP_POSTFIX: {
                const post = expr as OpPostfixNode;
                const delta = post.operator.type === YTokenType.INCREMENT ? 1 : -1;
                if (post.identifier.type === YNodeType.EXP_IDENTIFIER) {
                    const id = post.identifier as ExpIdentifierNode;
                    this.emit({ op: OpCode.LOAD_VAR, name: id.name }, post);
                    this.emit({ op: OpCode.DUP }, post);
                    this.emit({ op: OpCode.LOAD_CONST, value: delta }, post);
                    this.emit({ op: OpCode.BINARY, operator: YTokenType.PLUS }, post);
                    this.emit({ op: OpCode.STORE_VAR, name: id.name, declare: false, incDelta: delta }, post);
                } else if (post.identifier.type === YNodeType.OP_INDEXING) {
                    const idx = post.identifier as OpIndexingNode;
                    const arrayName = YTypeChecker.isIdentifier(idx.operand) ? idx.operand.name : undefined;
                    const idxMeta = buildIndexMeta(idx.index);
                    const arrTemp = this.nextTemp("post_arr");
                    const idxTemp = this.nextTemp("post_idx");
                    const oldTemp = this.nextTemp("post_old");

                    this.compileExpression(idx.operand);
                    this.emit({ op: OpCode.STORE_VAR, name: arrTemp, declare: true, hidden: true }, post);
                    this.compileExpression(idx.index);
                    this.emit({ op: OpCode.STORE_VAR, name: idxTemp, declare: true, hidden: true }, post);

                    this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, post);
                    this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, post);
                    this.emit({ op: OpCode.ARRAY_GET, arrayName, ...idxMeta }, post);
                    this.emit({ op: OpCode.DUP }, post);
                    this.emit({ op: OpCode.STORE_VAR, name: oldTemp, declare: true, hidden: true }, post);

                    this.emit({ op: OpCode.LOAD_VAR, name: arrTemp }, post);
                    this.emit({ op: OpCode.LOAD_VAR, name: idxTemp }, post);
                    this.emit({ op: OpCode.LOAD_VAR, name: oldTemp }, post);
                    this.emit({ op: OpCode.LOAD_CONST, value: delta }, post);
                    this.emit({ op: OpCode.BINARY, operator: YTokenType.PLUS }, post);
                    this.emit({ op: OpCode.ARRAY_SET, arrayName, ...idxMeta }, post);
                    this.emit({ op: OpCode.POP }, post);
                } else {
                    throw new Error("Invalid postfix target");
                }
                break;
            }
            case YNodeType.EXP_CALL:
                this.compileCall(expr as ExpCallNode);
                break;
            case YNodeType.EXP_PROPERTY_ACCESS: {
                const prop = expr as ExpPropertyAccessNode;
                this.compileExpression(prop.objectNode);
                if (prop.propertyNode && YTypeChecker.isIdentifier(prop.propertyNode)) {
                    this.emit({ op: OpCode.GET_PROP, name: prop.propertyNode.name }, prop);
                }
                break;
            }
            default:
                this.emit({ op: OpCode.LOAD_CONST, value: null }, expr);
                break;
        }
    }

    private compileBinary(node: ExpBinaryNode): void {
        if (node.op === YTokenType.INLINE_ASSIGN) {
            if (node.expLeft.type === YNodeType.EXP_IDENTIFIER) {
                const id = node.expLeft as ExpIdentifierNode;
                this.compileExpression(node.expRight);
                this.emit({ op: OpCode.DUP }, node);
                this.emit({ op: OpCode.STORE_VAR, name: id.name, declare: false }, node);
                return;
            }
            throw new Error("Invalid inline assignment target");
        }

        // Short-circuit logical AND
        if (node.op === YTokenType.AND) {
            this.compileExpression(node.expLeft);
            const shortPatch = this.emit({ op: OpCode.JUMP_IF_FALSE, target: -1, keep: true }, node);
            this.emit({ op: OpCode.POP }, node);
            this.compileExpression(node.expRight);
            this.patchJump(shortPatch, this.instructions.length);
            return;
        }

        // Short-circuit logical OR
        if (node.op === YTokenType.OR) {
            this.compileExpression(node.expLeft);
            const shortPatch = this.emit({ op: OpCode.JUMP_IF_TRUE, target: -1, keep: true }, node);
            this.emit({ op: OpCode.POP }, node);
            this.compileExpression(node.expRight);
            this.patchJump(shortPatch, this.instructions.length);
            return;
        }

        this.compileExpression(node.expLeft);
        this.compileExpression(node.expRight);
        this.emit({ op: OpCode.BINARY, operator: node.op }, node);
    }

    private compileCall(call: ExpCallNode): void {
        if (YTypeChecker.isIdentifier(call.qualifiedName)) {
            for (const arg of call.args) {
                this.compileExpression(arg);
            }
            if (call.qualifiedName.name === "print") {
                this.emit({ op: OpCode.PRINT, argCount: call.args.length }, call);
                return;
            }
            this.emit({ op: OpCode.CALL, name: call.qualifiedName.name, argCount: call.args.length }, call);
            return;
        }

        if (YTypeChecker.isPropertyAccess(call.qualifiedName)) {
            const obj = call.qualifiedName.objectNode;
            const prop = call.qualifiedName.propertyNode;
            if (!prop || !YTypeChecker.isIdentifier(prop)) {
                throw new Error("Invalid method call target");
            }
            const targetVar = YTypeChecker.isIdentifier(obj) ? obj.name : undefined;
            const argVars: Array<string | undefined> = [];
            const argVarLists: string[][] = [];
            const argExprs: Array<string | undefined> = [];
            this.compileExpression(obj);
            for (const arg of call.args) {
                const meta = buildIndexMeta(arg);
                argVars.push(meta.indexVar);
                argVarLists.push(meta.indexVars ?? []);
                argExprs.push(meta.indexExpr);
                this.compileExpression(arg);
            }
            this.emit({
                op: OpCode.CALL_METHOD,
                method: prop.name,
                argCount: call.args.length,
                targetVar,
                argVars,
                argVarLists,
                argExprs,
            }, call);
            return;
        }

        throw new Error("Invalid call target");
    }
}
