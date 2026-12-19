import type { LineMap } from "../../LineMap";
import { YNativeValueWrapper } from "../natives/YNativeValueWrapper";
import { type YExpression, YProgram, type YValueType } from "../YAst";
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
    PREFIX_BINDING_POWER
} from "./YHelpers";
import type { YParserError } from "./YParserError";

function formatToken(token: YToken | undefined): string {
    if (!token) return "EOF";
    if (token.lexeme === "\n") return "newline";
    if (token.lexeme === "\r\n") return "newline";
    return token.lexeme ? `'${token.lexeme}'` : token.type;
}

export class YParser {
    private next_index = 0;

    private program = new YProgram();
    private node_factory = new YNodeFactory();

    private errors = Array<YParserError>();

    constructor(private tokens: YToken[], private line_map: LineMap) {
    }

    getProgram(): YProgram {
        while (!this.isEOF()) {
            this.parseStatement();
        }
        return this.program;
    }

    getErrors(): YParserError[] {
        return this.errors;
    }

    private parseStatement(): void {
        const token = this.peek();
        if (!token) return;

        switch (token.type) {
            case YTokenType.STATEMENT_END:
            case YTokenType.COMMENT:
                this.consume();
                break;
            case YTokenType.LET:
                this.parseDeclaration();
                break;
            case YTokenType.IDENTIFIER: {
                const lvalue = this.consumeExpression();
                if (!lvalue) {
                    this.errorToken("Invalid statement", token);
                    break;
                }

                const next = this.peek();
                if (next?.type === YTokenType.INLINE_ASSIGN) {
                    this.errorToken("Inline assignment used as normal assignment, use '=' for assignments in a statement");
                    break;
                }
                if (next && isAssignmentOperator(next.type)) {
                    this.consume();
                    const rvalue = this.consumeExpression();
                    if (!rvalue) {
                        this.errorToken("Invalid RValue");
                        break;
                    }
                    this.program.addStatement(this.node_factory.getAssignmentStatement(lvalue, rvalue));
                    break;
                }
                this.program.addStatement(this.node_factory.getStatementExpression(lvalue));
                break;
            }
            default: {
                const exp = this.parseExpression();
                if (exp) {
                    this.program.addStatement(this.node_factory.getStatementExpression(exp));
                }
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
        const error_token = token == null ? this.tokens[this.next_index - 1] : token;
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
                end_line: line2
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

    private expect(token_type: YTokenType, msg?: string): YToken | null {
        const token = this.peek();
        if (token?.type === token_type) {
            return this.consume();
        }
        this.errorToken(msg ?? `Expected '${token_type}' but got ${formatToken(token)}`, token ?? null);
        return null;
    }

    private isEOF(): boolean {
        return this.next_index >= this.tokens.length;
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

    private parseDeclaration(): void {
        this.expect(YTokenType.LET, "Assignment requires let");
        const identifier = this.expect(YTokenType.IDENTIFIER, "Expected an identifier");
        if (!identifier) return;

        let types: Set<YValueType> | null = null;
        if (this.match(YTokenType.COLON)) {
            this.consume();
            if (this.peek()?.type === YTokenType.IDENTIFIER) {
                types = this.consumeValueType();
            }
        }

        if (this.isEOF() || this.match(YTokenType.STATEMENT_END)) {
            this.program.addStatement(this.node_factory.getDeclarationStatement(identifier.lexeme, null, types, identifier.start, identifier.end));
            return;
        }

        const assignToken = this.expect(YTokenType.ASSIGN, "Expected '=' after variable name");
        if (!assignToken) return;

        const value_node = this.consumeExpression();
        const node = this.node_factory.getDeclarationStatement(
            identifier.lexeme,
            value_node,
            types,
            identifier.start,
            value_node ? value_node.endIndex : identifier.end
        );
        this.program.addStatement(node);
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

    private nud(token: YToken): YExpression | null {
        switch (token.type) {
            case YTokenType.MINUS:
            case YTokenType.NEGATE:
            case YTokenType.BIT_NOT:
            case YTokenType.NOT: {
                const right_node = this.consumeExpression(PREFIX_BINDING_POWER);
                if (right_node && YTypeChecker.isExpression(right_node)) {
                    return this.node_factory.getUnaryExpression(token.type as YTokenUnaryOp, right_node, token.start, right_node.endIndex);
                }
                break;
            }
            case YTokenType.NUMBER:
                return this.node_factory.getLiteralNode(new YNativeValueWrapper(token.literal as number), token.start, token.end);
            case YTokenType.IDENTIFIER:
                return this.node_factory.getIdentifierNode(token);
            case YTokenType.LPAREN: {
                const expr = this.consumeExpression();
                this.expect(YTokenType.RPAREN);
                return expr;
            }
            case YTokenType.LBRACKET: {
                const values: YExpression[] = [];
                while (!this.isEOF() && this.peek()?.type !== YTokenType.RBRACKET) {
                    const exp = this.consumeExpression(0);
                    if (exp) {
                        values.push(exp);
                    }
                    const sep = this.peek();
                    if (!sep) {
                        this.errorToken("Unexpected EOF while reading array");
                        break;
                    }
                    if (sep.type === YTokenType.COMMA) {
                        this.consume();
                    } else if (sep.type === YTokenType.RBRACKET) {
                        break;
                    } else {
                        this.errorToken(`Expected ']' or ',' in array literal but got ${formatToken(sep)}`, sep);
                        break;
                    }
                }
                this.expect(YTokenType.RBRACKET, "Expected ']' at the end of array literal");
                return this.node_factory.getArrayLiteral(values);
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

        if (op_token.type === YTokenType.LBRACKET) {
            const index = this.consumeExpression(0);
            if (!index) {
                this.errorToken("Invalid expression used for index");
            }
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
            if (!this.match(YTokenType.RPAREN)) {
                while (!this.isEOF()) {
                    const expr = this.consumeExpression(0);
                    if (expr) {
                        args.push(expr);
                    }
                    const next = this.peek();
                    if (!next) {
                        this.errorToken("Expected ')' at the end of function call");
                        break;
                    }
                    if (next.type === YTokenType.COMMA) {
                        this.consume();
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
        if (this.isEOF()) return null;
        const token = this.consume();
        let left_node = this.nud(token);

        while (!this.isEOF()) {
            if (!left_node) return null;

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
}
