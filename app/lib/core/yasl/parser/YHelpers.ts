import { YValueType } from "../YAst";
import { type YToken, YTokenType } from "../YToken";

export function parseTypeToken(token: YToken): YValueType | null {
    switch (token.lexeme) {
        case "string":
            return YValueType.string;
        case "int":
            return YValueType.number;
        case "Set":
            return YValueType.set;
        case "Queue":
            return YValueType.queue;
        case "Function":
            return YValueType.function_signature;
        default:
            return null;
    }
}

export function isOperator(token: YToken): boolean {
    if (!token) return false;
    switch (token.type) {
        case YTokenType.LPAREN:
        case YTokenType.LBRACKET:
        case YTokenType.DOT:
        case YTokenType.MODULO:
        case YTokenType.MULTIPLY:
        case YTokenType.DIVIDE:
        case YTokenType.PLUS:
        case YTokenType.MINUS:
        case YTokenType.POWER:
        case YTokenType.EQUAL_EQUAL:
        case YTokenType.NOT_EQUAL:
        case YTokenType.LESS_THAN:
        case YTokenType.GREATER_THAN:
        case YTokenType.LESS_THAN_EQUAL_TO:
        case YTokenType.GREATER_THAN_EQUAL_TO:
        case YTokenType.BIT_AND:
        case YTokenType.BIT_OR:
        case YTokenType.BIT_XOR:
        case YTokenType.BIT_SHIFT_LEFT:
        case YTokenType.BIT_SHIFT_RIGHT:
        case YTokenType.AND:
        case YTokenType.OR:
        case YTokenType.INLINE_ASSIGN:
        case YTokenType.QUESTION:
        case YTokenType.DECREMENT:
        case YTokenType.INCREMENT:
            return true;
        default:
            return false;
    }
}

export const PREFIX_BINDING_POWER = 70;

export function getBindingPower(token_type: YTokenType): [number, number] | null {
    // right associative has lower right power while left associative has higher right power
    switch (token_type) {
        case YTokenType.DOT:
            return [100, 101];
        case YTokenType.LPAREN:
        case YTokenType.LBRACKET:
            return [90, 91];
        case YTokenType.INCREMENT:
        case YTokenType.DECREMENT:
            return [80, -1];
        case YTokenType.POWER:
            return [60, 59];
        case YTokenType.MULTIPLY:
        case YTokenType.MODULO:
        case YTokenType.DIVIDE:
            return [50, 51];
        case YTokenType.MINUS:
        case YTokenType.PLUS:
            return [40, 41];
        case YTokenType.BIT_SHIFT_LEFT:
        case YTokenType.BIT_SHIFT_RIGHT:
            return [35, 36];
        case YTokenType.LESS_THAN:
        case YTokenType.GREATER_THAN:
        case YTokenType.LESS_THAN_EQUAL_TO:
        case YTokenType.GREATER_THAN_EQUAL_TO:
            return [30, 31];
        case YTokenType.EQUAL_EQUAL:
        case YTokenType.NOT_EQUAL:
            return [25, 26];
        case YTokenType.BIT_AND:
            return [20, 21];
        case YTokenType.BIT_XOR:
            return [18, 19];
        case YTokenType.BIT_OR:
            return [16, 17];
        case YTokenType.AND:
            return [12, 13];
        case YTokenType.OR:
            return [10, 11];
        case YTokenType.QUESTION:
            return [5, 4];
        case YTokenType.INLINE_ASSIGN:
            return [2, 1];
        default:
            return null;
    }
}

export function isAssignmentOperator(type: YTokenType): boolean {
    switch (type) {
        case YTokenType.ASSIGN:
        case YTokenType.MULTIPLY_ASSIGN:
        case YTokenType.DIVIDE_ASSIGN:
        case YTokenType.MOD_ASSIGN:
        case YTokenType.POW_ASSIGN:
        case YTokenType.PLUS_ASSIGN:
        case YTokenType.MINUS_ASSIGN:
            return true;
        default:
            return false;
    }
}

export function isPostfixOperator(type: YTokenType): boolean {
    return type === YTokenType.INCREMENT || type === YTokenType.DECREMENT;
}

export function getCompoundAssignmentOp(type: YTokenType): YTokenType | null {
    switch (type) {
        case YTokenType.PLUS_ASSIGN:
            return YTokenType.PLUS;
        case YTokenType.MINUS_ASSIGN:
            return YTokenType.MINUS;
        case YTokenType.MULTIPLY_ASSIGN:
            return YTokenType.MULTIPLY;
        case YTokenType.DIVIDE_ASSIGN:
            return YTokenType.DIVIDE;
        case YTokenType.MOD_ASSIGN:
            return YTokenType.MODULO;
        case YTokenType.POW_ASSIGN:
            return YTokenType.POWER;
        default:
            return null;
    }
}

export function isExpressionTerminator(type: YTokenType): boolean {
    switch (type) {
        case YTokenType.STATEMENT_END:
        case YTokenType.RPAREN:
        case YTokenType.RBRACKET:
        case YTokenType.RBRACE:
        case YTokenType.COMMA:
        case YTokenType.COLON:
            return true;
        default:
            return false;
    }
}
