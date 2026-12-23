import type { LineMap } from "../../LineMap";
import { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import { type YExpression, YProgram, type YStatement, type YValueType } from "../YAst";
import type { ExpBlockNode, ImportSpecifier, StmtCaseNode, StmtElseIfNode, StmtElseNode } from "../YNode";
import { YNodeFactory } from "../YNodeFactory";
import { YTypeChecker } from "../YTypeChecker";
import { type YToken, type YTokenBinaryOp, YTokenType, type YTokenUnaryOp } from "../YToken";
import {
    getBindingPower,
    isAssignmentOperator,
    isExpressionTerminator,
    isOperator,
    isPostfixOperator,
    parseTypeToken,
    PREFIX_BINDING_POWER,
} from "./YHelpers";
import type { YParserError } from "./YParserError";

function formatToken(token: YToken | undefined): string {
    if (!token) return "EOF";
    if (token.lexeme === "\n" || token.lexeme === "\r\n") return "newline";
    return token.lexeme ? `'${token.lexeme}'` : token.type;
}

export class YParser {
    private next_index = 0;
    private program = new YProgram();
    private node_factory = new YNodeFactory();
    private errors: YParserError[] = [];
    private parsed = false;

    constructor(private tokens: YToken[], private line_map: LineMap) {
    }

    getProgram(): YProgram {
        if (this.parsed) return this.program;
        this.parsed = true;
        while (!this.isEOF()) {
            const before = this.next_index;
            const stmt = this.parseSingleStatement(true);
            if (stmt) {
                this.program.addStatement(stmt);
            } else if (this.next_index === before && !this.isEOF()) {
                this.consume();
            }
        }
        return this.program;
    }

    getErrors(): YParserError[] {
        return this.errors;
    }

    private parseSingleStatement(isTopLevel: boolean): YStatement | null {
        this.skipStatementEnds();
        if (this.isEOF()) return null;

        const token = this.peek();
        if (!token) return null;

        switch (token.type) {
            case YTokenType.LBRACE:
                return this.parseBlock();
            case YTokenType.LET:
                return this.parseDeclaration(false);
            case YTokenType.CONST:
                return this.parseDeclaration(true);
            case YTokenType.IF:
                return this.parseIf();
            case YTokenType.WHILE:
                return this.parseWhile();
            case YTokenType.FOR:
                return this.parseFor();
            case YTokenType.SWITCH:
                return this.parseSwitch();
            case YTokenType.FUNCTION:
                return this.parseFunction();
            case YTokenType.RETURN:
                return this.parseReturn();
            case YTokenType.BREAK: {
                const tok = this.consume();
                return this.node_factory.getBreakStatement(tok);
            }
            case YTokenType.CONTINUE: {
                const tok = this.consume();
                return this.node_factory.getContinueStatement(tok);
            }
            case YTokenType.IMPORT:
            case YTokenType.FROM:
                if (!isTopLevel) {
                    this.errorToken("Imports are only allowed at the top level", token);
                    return null;
                }
                return this.parseImport();
            case YTokenType.IDENTIFIER: {
                const lvalue = this.consumeExpression();
                if (!lvalue) {
                    this.errorToken("Invalid statement", token);
                    return null;
                }
                this.skipComments();
                const next = this.peek();
                if (next?.type === YTokenType.INLINE_ASSIGN) {
                    this.errorToken("Inline assignment used as normal assignment, use '=' for assignments in a statement", next);
                    return null;
                }
                if (next && isAssignmentOperator(next.type)) {
                    const opTok = this.consume();
                    this.skipComments();
                    const rvalue = this.consumeExpression();
                    if (!rvalue) {
                        this.errorToken("Invalid RValue");
                        return null;
                    }
                    return this.node_factory.getAssignmentStatement(lvalue, rvalue, opTok.type);
                }
                return this.node_factory.getStatementExpression(lvalue);
            }
            default: {
                const exp = this.parseExpression();
                if (exp) {
                    return this.node_factory.getStatementExpression(exp);
                }
                return null;
            }
        }
    }

    private parseBlock(): ExpBlockNode | null {
        const openBrace = this.expect(YTokenType.LBRACE, "Expected '{'");
        if (!openBrace) return null;

        const statements: YStatement[] = [];
        while (!this.isEOF()) {
            this.skipStatementEnds();
            if (this.isEOF() || this.match(YTokenType.RBRACE)) break;

            const before = this.next_index;
            const stmt = this.parseSingleStatement(false);
            if (stmt) {
                statements.push(stmt);
            } else if (this.next_index === before && !this.isEOF()) {
                this.consume();
            }
        }

        const closeBrace = this.expect(YTokenType.RBRACE, "Expected '}' to close block");
        return this.node_factory.getBlockStatement(
            statements,
            openBrace.start,
            closeBrace?.end ?? this.previousEnd(openBrace.end),
        );
    }

    private parseCondition(): YExpression | null {
        this.skipComments();
        if (this.match(YTokenType.LPAREN)) {
            this.consume();
            this.skipStatementEnds();
            const expr = this.consumeExpression(0);
            if (!expr) {
                this.errorToken("Expected condition expression");
                return null;
            }
            this.skipStatementEnds();
            this.expect(YTokenType.RPAREN, "Expected ')' after condition");
            return expr;
        }
        const expr = this.consumeExpression(0);
        if (!expr) {
            this.errorToken("Expected condition expression");
            return null;
        }
        return expr;
    }

    private parseIf(): YStatement | null {
        const ifTok = this.consume();
        const condition = this.parseCondition();
        if (!condition) return null;

        this.skipStatementEnds();
        const consequent = this.parseSingleStatement(false);
        if (!consequent) {
            this.errorToken("Expected statement after 'if' condition");
            return null;
        }

        const elseIfs: StmtElseIfNode[] = [];
        let alternate: StmtElseNode | null = null;
        let endIndex = consequent.endIndex;

        while (this.hasNextElse()) {
            this.skipStatementEnds();
            const elseTok = this.consume();
            this.skipComments();
            if (this.match(YTokenType.IF)) {
                this.consume();
                const elifCond = this.parseCondition();
                if (!elifCond) return null;
                this.skipStatementEnds();
                const elifBody = this.parseSingleStatement(false);
                if (!elifBody) {
                    this.errorToken("Expected statement after 'else if' condition");
                    return null;
                }
                elseIfs.push(this.node_factory.getElseIfStatement(elifCond, elifBody, elseTok.start, elifBody.endIndex));
                endIndex = elifBody.endIndex;
            } else {
                this.skipStatementEnds();
                const elseBody = this.parseSingleStatement(false);
                if (!elseBody) {
                    this.errorToken("Expected statement after 'else'");
                    return null;
                }
                alternate = this.node_factory.getElseStatement(elseBody, elseTok.start, elseBody.endIndex);
                endIndex = elseBody.endIndex;
                break;
            }
        }

        return this.node_factory.getIfStatement(condition, consequent, elseIfs, alternate, ifTok.start, endIndex);
    }

    private hasNextElse(): boolean {
        let idx = this.next_index;
        while (idx < this.tokens.length) {
            const t = this.tokens[idx]!;
            if (t.type === YTokenType.STATEMENT_END || t.type === YTokenType.COMMENT) {
                idx++;
                continue;
            }
            return t.type === YTokenType.ELSE;
        }
        return false;
    }

    private parseWhile(): YStatement | null {
        const whileTok = this.consume();
        const condition = this.parseCondition();
        if (!condition) return null;

        this.skipStatementEnds();
        const body = this.parseSingleStatement(false);
        if (!body) {
            this.errorToken("Expected body for 'while' loop");
            return null;
        }

        return this.node_factory.getWhileStatement(condition, body, whileTok.start, body.endIndex);
    }

    private parseFor(): YStatement | null {
        const forTok = this.consume();
        this.skipComments();

        const hasParen = this.match(YTokenType.LPAREN);
        if (hasParen) {
            this.consume();
            this.skipComments();
        }

        // Check for-in: `for x in iterable` or `for (x in iterable)`
        if (this.isForInHeader()) {
            const varTok = this.consume();
            this.skipComments();
            this.expect(YTokenType.IN, "Expected 'in' in for-in loop");
            this.skipComments();
            const iterable = this.consumeExpression(0);
            if (!iterable) {
                this.errorToken("Expected iterable expression in for-in loop");
                return null;
            }
            if (hasParen) {
                this.skipComments();
                this.expect(YTokenType.RPAREN, "Expected ')' after for-in header");
            }
            this.skipStatementEnds();
            const body = this.parseSingleStatement(false);
            if (!body) {
                this.errorToken("Expected body for 'for' loop");
                return null;
            }
            return this.node_factory.getForInStatement(varTok.lexeme, iterable, body, forTok.start, body.endIndex);
        }

        if (!hasParen) {
            this.errorToken("Expected '(' after 'for'", forTok);
            return null;
        }

        // C-style: for (init; condition; update) body
        let init: YStatement | null = null;
        this.skipComments();
        if (!this.match(YTokenType.STATEMENT_END)) {
            if (this.match(YTokenType.LET)) {
                init = this.parseDeclaration(false);
            } else if (this.match(YTokenType.CONST)) {
                init = this.parseDeclaration(true);
            } else {
                init = this.parseForClauseStatement();
            }
        }
        this.skipComments();
        this.expect(YTokenType.STATEMENT_END, "Expected ';' after for initializer");

        let condition: YExpression | null = null;
        this.skipComments();
        if (!this.match(YTokenType.STATEMENT_END)) {
            condition = this.consumeExpression(0);
        }
        this.skipComments();
        this.expect(YTokenType.STATEMENT_END, "Expected ';' after for condition");

        let update: YStatement | null = null;
        this.skipComments();
        if (!this.match(YTokenType.RPAREN)) {
            update = this.parseForClauseStatement();
        }
        this.skipComments();
        this.expect(YTokenType.RPAREN, "Expected ')' after for header");

        this.skipStatementEnds();
        const body = this.parseSingleStatement(false);
        if (!body) {
            this.errorToken("Expected body for 'for' loop");
            return null;
        }

        return this.node_factory.getForStatement(init, condition, update, body, forTok.start, body.endIndex);
    }

    private isForInHeader(): boolean {
        const first = this.tokens[this.next_index];
        if (!first || first.type !== YTokenType.IDENTIFIER) return false;
        let idx = this.next_index + 1;
        while (idx < this.tokens.length && this.tokens[idx]?.type === YTokenType.COMMENT) {
            idx++;
        }
        return this.tokens[idx]?.type === YTokenType.IN;
    }

    private parseForClauseStatement(): YStatement | null {
        const expr = this.consumeExpression(0);
        if (!expr) return null;
        this.skipComments();
        const next = this.peek();
        if (next && isAssignmentOperator(next.type)) {
            const opTok = this.consume();
            this.skipComments();
            const rvalue = this.consumeExpression(0);
            if (!rvalue) {
                this.errorToken("Invalid RValue in for clause");
                return null;
            }
            return this.node_factory.getAssignmentStatement(expr, rvalue, opTok.type);
        }
        return this.node_factory.getStatementExpression(expr);
    }

    private parseSwitch(): YStatement | null {
        const switchTok = this.consume();
        const discriminant = this.parseCondition();
        if (!discriminant) return null;

        this.skipStatementEnds();
        const openBrace = this.expect(YTokenType.LBRACE, "Expected '{' after switch expression");
        if (!openBrace) return null;

        const cases: StmtCaseNode[] = [];
        while (!this.isEOF()) {
            this.skipStatementEnds();
            if (this.isEOF() || this.match(YTokenType.RBRACE)) break;

            const tok = this.peek();
            if (!tok) break;
            if (tok.type === YTokenType.CASE) {
                const caseTok = this.consume();
                this.skipComments();
                const test = this.consumeExpression(0);
                if (!test) {
                    this.errorToken("Expected expression after 'case'");
                    return null;
                }
                this.skipComments();
                this.expect(YTokenType.COLON, "Expected ':' after case expression");
                const consequent = this.parseCaseBody();
                const end = consequent[consequent.length - 1]?.endIndex ?? test.endIndex;
                cases.push(this.node_factory.getSwitchCaseStatement(test, consequent, caseTok.start, end));
            } else if (tok.type === YTokenType.DEFAULT) {
                const defaultTok = this.consume();
                this.skipComments();
                this.expect(YTokenType.COLON, "Expected ':' after 'default'");
                const consequent = this.parseCaseBody();
                const end = consequent[consequent.length - 1]?.endIndex ?? defaultTok.end;
                cases.push(this.node_factory.getSwitchCaseStatement(null, consequent, defaultTok.start, end));
            } else {
                this.errorToken(`Expected 'case' or 'default' inside switch, got ${formatToken(tok)}`, tok);
                break;
            }
        }

        const closeBrace = this.expect(YTokenType.RBRACE, "Expected '}' to close switch");
        return this.node_factory.getSwitchStatement(
            discriminant,
            cases,
            switchTok.start,
            closeBrace?.end ?? this.previousEnd(openBrace.end),
        );
    }

    private parseCaseBody(): YStatement[] {
        const statements: YStatement[] = [];
        while (!this.isEOF()) {
            this.skipStatementEnds();
            const next = this.peek();
            if (!next || next.type === YTokenType.CASE || next.type === YTokenType.DEFAULT || next.type === YTokenType.RBRACE) {
                break;
            }
            const before = this.next_index;
            const stmt = this.parseSingleStatement(false);
            if (stmt) {
                statements.push(stmt);
            } else if (this.next_index === before && !this.isEOF()) {
                this.consume();
            }
        }
        return statements;
    }

    private parseFunction(): YStatement | null {
        const fnTok = this.consume();
        this.skipComments();
        const nameTok = this.expect(YTokenType.IDENTIFIER, "Expected function name after 'fn'");
        if (!nameTok) return null;

        this.skipComments();
        if (!this.expect(YTokenType.LPAREN, "Expected '(' after function name")) return null;

        const params: string[] = [];
        this.skipStatementEnds();
        if (!this.match(YTokenType.RPAREN)) {
            while (!this.isEOF()) {
                const paramTok = this.expect(YTokenType.IDENTIFIER, "Expected parameter name");
                if (!paramTok) return null;
                params.push(paramTok.lexeme);

                // Optional type annotation: `: int`
                this.skipComments();
                if (this.match(YTokenType.COLON)) {
                    this.consume();
                    this.skipComments();
                    this.consumeValueType();
                }

                this.skipStatementEnds();
                if (this.match(YTokenType.COMMA)) {
                    this.consume();
                    this.skipStatementEnds();
                } else {
                    break;
                }
            }
        }
        this.expect(YTokenType.RPAREN, "Expected ')' after parameter list");

        // Optional return type annotation: `: int`
        this.skipComments();
        if (this.match(YTokenType.COLON)) {
            this.consume();
            this.skipComments();
            this.consumeValueType();
        }

        this.skipStatementEnds();
        const body = this.parseBlock();
        if (!body) return null;

        return this.node_factory.getFunctionDefinition(nameTok.lexeme, params, body, fnTok.start, body.endIndex);
    }

    private parseReturn(): YStatement {
        const retTok = this.consume();
        this.skipComments();
        if (this.isEOF() || this.match(YTokenType.STATEMENT_END) || this.match(YTokenType.RBRACE)) {
            return this.node_factory.getReturnStatement(retTok, null, retTok.end);
        }
        const value = this.consumeExpression(0);
        return this.node_factory.getReturnStatement(retTok, value, value?.endIndex ?? retTok.end);
    }

    private parseImport(): YStatement | null {
        const startTok = this.consume();
        this.skipComments();

        if (startTok.type === YTokenType.IMPORT) {
            const parsedPath = this.parseModulePath(false);
            if (!parsedPath) return null;
            let alias: string | null = null;
            let endIndex = parsedPath.end;
            this.skipComments();
            if (this.match(YTokenType.AS)) {
                this.consume();
                this.skipComments();
                const aliasTok = this.expect(YTokenType.IDENTIFIER, "Expected alias name after 'as'");
                if (!aliasTok) return null;
                alias = aliasTok.lexeme;
                endIndex = aliasTok.end;
            }
            return this.node_factory.getImportStatement(
                "module",
                0,
                parsedPath.path,
                alias,
                [],
                startTok.start,
                endIndex,
                parsedPath.start,
                parsedPath.end,
            );
        }

        // from <relative dots?><module> import <name> [as <alias>], ...
        const parsedPath = this.parseModulePath(true);
        if (!parsedPath) return null;

        this.skipComments();
        if (!this.expect(YTokenType.IMPORT, "Expected 'import' after module path")) return null;
        this.skipComments();

        const specifiers: ImportSpecifier[] = [];
        while (!this.isEOF()) {
            const nameTok = this.expect(YTokenType.IDENTIFIER, "Expected symbol name to import");
            if (!nameTok) return null;
            let local = nameTok.lexeme;
            let end = nameTok.end;
            this.skipComments();
            if (this.match(YTokenType.AS)) {
                this.consume();
                this.skipComments();
                const aliasTok = this.expect(YTokenType.IDENTIFIER, "Expected alias name after 'as'");
                if (!aliasTok) return null;
                local = aliasTok.lexeme;
                end = aliasTok.end;
            }
            specifiers.push({
                imported: nameTok.lexeme,
                local,
                startIndex: nameTok.start,
                endIndex: end,
            });
            this.skipComments();
            if (this.match(YTokenType.COMMA)) {
                this.consume();
                this.skipComments();
            } else {
                break;
            }
        }

        const endIndex = specifiers[specifiers.length - 1]?.endIndex ?? parsedPath.end;
        return this.node_factory.getImportStatement(
            "from",
            parsedPath.relativeDepth,
            parsedPath.path,
            null,
            specifiers,
            startTok.start,
            endIndex,
            parsedPath.start,
            parsedPath.end,
        );
    }

    private parseModulePath(allowRelative: boolean): { relativeDepth: number; path: string; start: number; end: number } | null {
        const firstTok = this.peek();
        if (!firstTok) {
            this.errorToken("Expected module path");
            return null;
        }
        const start = firstTok.start;
        let end = firstTok.end;
        let relativeDepth = 0;

        if (allowRelative) {
            while (this.match(YTokenType.DOT)) {
                const dot = this.consume();
                relativeDepth++;
                end = dot.end;
            }
        }

        const parts: string[] = [];
        if (this.match(YTokenType.IDENTIFIER)) {
            const head = this.consume();
            parts.push(head.lexeme);
            end = head.end;
            while (this.match(YTokenType.DOT)) {
                this.consume();
                const seg = this.expect(YTokenType.IDENTIFIER, "Expected module name after '.'");
                if (!seg) return null;
                parts.push(seg.lexeme);
                end = seg.end;
            }
        } else if (relativeDepth === 0) {
            this.errorToken("Expected module name", firstTok);
            return null;
        }

        return { relativeDepth, path: parts.join("."), start, end };
    }

    private parseDeclaration(isConst: boolean): YStatement | null {
        const kwTok = this.consume();
        this.skipComments();
        const identifier = this.expect(YTokenType.IDENTIFIER, "Expected an identifier");
        if (!identifier) return null;

        let types: Set<YValueType> | null = null;
        this.skipComments();
        if (this.match(YTokenType.COLON)) {
            this.consume();
            this.skipComments();
            if (this.peek()?.type === YTokenType.IDENTIFIER) {
                types = this.consumeValueType();
            }
        }

        this.skipComments();
        if (this.isEOF() || this.match(YTokenType.STATEMENT_END) || this.match(YTokenType.RBRACE)) {
            if (isConst) {
                this.errorToken(`'const' binding '${identifier.lexeme}' must be initialized`, identifier);
                return null;
            }
            return this.node_factory.getDeclarationStatement(identifier.lexeme, null, types, kwTok.start, identifier.end, false);
        }

        const assignToken = this.expect(YTokenType.ASSIGN, "Expected '=' after variable name");
        if (!assignToken) return null;

        this.skipComments();
        const value_node = this.consumeExpression();
        if (!value_node) {
            this.errorToken("Expected initializer expression");
            return null;
        }
        return this.node_factory.getDeclarationStatement(
            identifier.lexeme,
            value_node,
            types,
            kwTok.start,
            value_node.endIndex,
            isConst,
        );
    }

    private consumeValueType(): Set<YValueType> {
        const allowed_types = new Set<YValueType>();
        while (!this.isEOF()) {
            const token = this.peek();
            if (!token) break;
            const value_type = parseTypeToken(token);
            if (value_type === null) {
                if (token.type !== YTokenType.BIT_OR) {
                    break;
                }
            } else {
                allowed_types.add(value_type);
            }
            this.consume();
        }
        return allowed_types;
    }

    private parseExpression(): YExpression | null {
        const token = this.peek();
        if (!token) return null;

        switch (token.type) {
            case YTokenType.STATEMENT_END:
            case YTokenType.COMMENT:
                this.consume();
                return null;
            case YTokenType.NUMBER:
            case YTokenType.STRING:
            case YTokenType.TRUE:
            case YTokenType.FALSE:
            case YTokenType.NULL:
            case YTokenType.LPAREN:
            case YTokenType.LBRACKET:
            case YTokenType.IDENTIFIER:
            case YTokenType.MINUS:
            case YTokenType.NEGATE:
            case YTokenType.BIT_NOT:
            case YTokenType.NOT:
                return this.consumeExpression();
            default:
                this.errorToken(`Unexpected token ${formatToken(token)}`, token);
                return null;
        }
    }

    private nud(token: YToken): YExpression | null {
        switch (token.type) {
            case YTokenType.MINUS:
            case YTokenType.NEGATE:
            case YTokenType.BIT_NOT:
            case YTokenType.NOT: {
                this.skipComments();
                const right_node = this.consumeExpression(PREFIX_BINDING_POWER);
                if (right_node && YTypeChecker.isExpression(right_node)) {
                    return this.node_factory.getUnaryExpression(token.type as YTokenUnaryOp, right_node, token.start, right_node.endIndex);
                }
                this.errorToken(`Expected expression after unary '${token.lexeme}'`, token);
                break;
            }
            case YTokenType.NUMBER:
                return this.node_factory.getLiteralNode(new YNativeValueWrapper(token.literal as number), token.start, token.end);
            case YTokenType.IDENTIFIER:
                return this.node_factory.getIdentifierNode(token);
            case YTokenType.LPAREN: {
                this.skipStatementEnds();
                const expr = this.consumeExpression(0);
                this.skipStatementEnds();
                this.expect(YTokenType.RPAREN);
                return expr;
            }
            case YTokenType.LBRACKET: {
                const values: YExpression[] = [];
                this.skipStatementEnds();
                while (!this.isEOF() && this.peek()?.type !== YTokenType.RBRACKET) {
                    const exp = this.consumeExpression(0);
                    if (exp) {
                        values.push(exp);
                    }
                    this.skipStatementEnds();
                    const sep = this.peek();
                    if (!sep) {
                        this.errorToken("Unexpected EOF while reading array");
                        break;
                    }
                    if (sep.type === YTokenType.COMMA) {
                        this.consume();
                        this.skipStatementEnds();
                    } else if (sep.type === YTokenType.RBRACKET) {
                        break;
                    } else {
                        this.errorToken(`Expected ']' or ',' in array literal but got ${formatToken(sep)}`, sep);
                        break;
                    }
                }
                const closeBracket = this.expect(YTokenType.RBRACKET, "Expected ']' at the end of array literal");
                return this.node_factory.getArrayLiteral(values, token.start, closeBracket?.end ?? this.previousEnd(token.end));
            }
            case YTokenType.TRUE:
                return this.node_factory.getLiteralNode(new YNativeValueWrapper(true), token.start, token.end);
            case YTokenType.FALSE:
                return this.node_factory.getLiteralNode(new YNativeValueWrapper(false), token.start, token.end);
            case YTokenType.NULL:
                return this.node_factory.getLiteralNode(YNativeValueWrapper.NULL, token.start, token.end);
            case YTokenType.STRING:
                return this.node_factory.getLiteralNode(new YNativeValueWrapper(token.literal as string), token.start, token.end);
            default:
                this.errorToken(`Unexpected token ${formatToken(token)}`, token);
                break;
        }
        return null;
    }

    private led(op_token: YToken, left_node: YExpression, bp: [number, number]): YExpression | null {
        const [, right_bp] = bp;

        if (isPostfixOperator(op_token.type)) {
            this.skipComments();
            const next = this.peek();
            if (next && !isExpressionTerminator(next.type)) {
                this.errorToken("Postfix operators can only be followed by an expression terminator");
            }
            if (!YTypeChecker.isLValue(left_node)) {
                this.errorToken("Postfix operator can only be applied to a LValue");
                return null;
            }
            return this.node_factory.getPostfixOperation(op_token, left_node);
        }

        if (op_token.type === YTokenType.QUESTION) {
            this.skipComments();
            const trueExpr = this.consumeExpression(0);
            if (!trueExpr) {
                this.errorToken("Expected expression after '?' in ternary operator");
                return null;
            }
            this.skipComments();
            if (!this.expect(YTokenType.COLON, "Expected ':' in ternary expression")) {
                return null;
            }
            this.skipComments();
            const falseExpr = this.consumeExpression(right_bp);
            if (!falseExpr) {
                this.errorToken("Expected expression after ':' in ternary operator");
                return null;
            }
            return this.node_factory.getTernaryExpression(left_node, trueExpr, falseExpr);
        }

        if (op_token.type === YTokenType.LBRACKET) {
            this.skipComments();
            const index = this.consumeExpression(0);
            if (!index) {
                this.errorToken("Invalid expression used for index");
            }
            this.skipComments();
            const closeBracket = this.expect(YTokenType.RBRACKET, "Expected ']'");
            if (index) {
                return this.node_factory.getIndexOperation(left_node, index, closeBracket?.end ?? index.endIndex);
            }
            return null;
        }

        if (op_token.type === YTokenType.LPAREN) {
            if (!YTypeChecker.isLValue(left_node)) {
                this.errorToken("Invalid function call. Only a valid LValue can have a function call");
                return null;
            }

            const args: YExpression[] = [];
            let closeParen: YToken | null = null;
            this.skipStatementEnds();
            if (!this.match(YTokenType.RPAREN)) {
                while (!this.isEOF()) {
                    const expr = this.consumeExpression(0);
                    if (expr) {
                        args.push(expr);
                    }
                    this.skipStatementEnds();
                    const next = this.peek();
                    if (!next) {
                        this.errorToken("Expected ')' at the end of function call");
                        break;
                    }
                    if (next.type === YTokenType.COMMA) {
                        this.consume();
                        this.skipStatementEnds();
                    } else if (next.type === YTokenType.RPAREN) {
                        closeParen = this.consume();
                        break;
                    } else {
                        this.errorToken(`Expected ')' at the end of function call but got ${formatToken(next)}`, next);
                        break;
                    }
                }
            } else {
                closeParen = this.consume();
            }
            return this.node_factory.getCallNode(left_node, args, closeParen?.end ?? left_node.endIndex);
        }

        this.skipComments();
        const right_node = this.consumeExpression(right_bp);
        if (!right_node) {
            return null;
        }

        if (op_token.type === YTokenType.INLINE_ASSIGN) {
            return this.node_factory.getAssignmentExpression(left_node, right_node);
        }

        if (op_token.type === YTokenType.DOT) {
            if (YTypeChecker.isExpression(left_node) && YTypeChecker.isIdentifier(right_node)) {
                return this.node_factory.getPropertyAccessExpression(left_node, right_node);
            }
            this.errorToken(`The right side of property access must be an identifier, got ${right_node.type}`);
            return null;
        }

        return this.node_factory.getBinaryExpression(op_token.type as YTokenBinaryOp, left_node, right_node);
    }

    private consumeExpression(min_binding_power: number = 0): YExpression | null {
        this.skipComments();
        if (this.isEOF()) return null;
        const token = this.consume();
        let left_node = this.nud(token);

        while (!this.isEOF()) {
            if (!left_node) return null;

            this.skipComments();
            const op_token = this.peek();
            if (!op_token || !isOperator(op_token)) {
                return left_node;
            }

            const bp = getBindingPower(op_token.type);
            if (!bp) break;
            const [left_binding_power] = bp;

            if (left_binding_power < min_binding_power) break;

            this.consume();
            left_node = this.led(op_token, left_node, bp);
        }

        return left_node;
    }

    private skipComments(): void {
        while (this.next_index < this.tokens.length && this.tokens[this.next_index]?.type === YTokenType.COMMENT) {
            this.next_index++;
        }
    }

    private skipStatementEnds(): void {
        while (this.next_index < this.tokens.length) {
            const type = this.tokens[this.next_index]?.type;
            if (type === YTokenType.STATEMENT_END || type === YTokenType.COMMENT) {
                this.next_index++;
            } else {
                break;
            }
        }
    }

    private synchronize(): void {
        while (!this.isEOF()) {
            const next_token = this.peek();
            if (next_token && next_token.type !== YTokenType.STATEMENT_END) {
                this.consume();
            } else {
                break;
            }
        }
    }

    private errorToken(msg: string, token: YToken | null = null): void {
        const error_token = token ?? this.tokens[this.next_index - 1] ?? this.tokens[this.next_index];
        if (error_token != null) {
            const [line1, col1] = this.line_map.indexToLineCol(error_token.start);
            const [line2, col2] = this.line_map.indexToLineCol(error_token.end);
            this.errors.push({
                message: msg,
                token: error_token,
                highlight: "",
                start_col: col1,
                end_col: col2,
                start_line: line1,
                end_line: line2,
            });
        }

        this.synchronize();
    }

    private consume(): YToken {
        const token = this.tokens[this.next_index];
        if (this.next_index < this.tokens.length) {
            this.next_index++;
        }
        return token!;
    }

    private match(token_type: YTokenType): boolean {
        return this.peek()?.type === token_type;
    }

    private peek(): YToken | undefined {
        if (this.next_index >= this.tokens.length) {
            return this.tokens[this.tokens.length - 1];
        }
        return this.tokens[this.next_index];
    }

    private previousEnd(fallback: number): number {
        return this.tokens[this.next_index - 1]?.end ?? fallback;
    }

    private expect(token_type: YTokenType, msg?: string): YToken | null {
        const token = this.peek();
        if (token?.type === token_type && !this.isEOF()) {
            return this.consume();
        }
        this.errorToken(msg ?? `Expected '${token_type}' but got ${formatToken(token)}`, token ?? null);
        return null;
    }

    private isEOF(): boolean {
        return this.next_index >= this.tokens.length;
    }
}
