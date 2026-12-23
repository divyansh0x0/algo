import { describe, expect, it } from 'vitest';
import { YLexer, YTokenType } from '../../app/lib/core/yasl';

describe('YLexer', () => {
    it('returns an empty token list for empty input', () => {
        const lexer = new YLexer('');
        expect(lexer.getTokens()).toEqual([]);
    });

    it('caches tokens across repeated getTokens calls', () => {
        const lexer = new YLexer('let x = 1');
        const first = lexer.getTokens();
        const second = lexer.getTokens();
        expect(first).toBe(second);
    });

    it('scans keywords, booleans, null, and identifiers', () => {
        const lexer = new YLexer('let fn true false null and or not myVar_1');
        const tokens = lexer.getTokens();

        expect(tokens.map(t => t.type)).toEqual([
            YTokenType.LET,
            YTokenType.FUNCTION,
            YTokenType.TRUE,
            YTokenType.FALSE,
            YTokenType.NULL,
            YTokenType.AND,
            YTokenType.OR,
            YTokenType.NOT,
            YTokenType.IDENTIFIER,
        ]);
        expect(tokens[2]?.literal).toBe(true);
        expect(tokens[3]?.literal).toBe(false);
        expect(tokens[4]?.literal).toBe(null);
        expect(tokens[8]?.literal).toBe('myVar_1');
    });

    it('scans integers, floats, underscores, and preserves dot before identifiers', () => {
        const lexer = new YLexer('42 1_000 3.14 1.foo 1..10');
        const tokens = lexer.getTokens();

        expect(tokens.map(t => [t.type, t.literal])).toEqual([
            [YTokenType.NUMBER, 42],
            [YTokenType.NUMBER, 1000],
            [YTokenType.NUMBER, 3.14],
            [YTokenType.NUMBER, 1],
            [YTokenType.DOT, null],
            [YTokenType.IDENTIFIER, 'foo'],
            [YTokenType.NUMBER, 1],
            [YTokenType.DOT, null],
            [YTokenType.DOT, null],
            [YTokenType.NUMBER, 10],
        ]);
    });

    it('reports errors for invalid underscore placement in numbers', () => {
        for (const bad of ['1__0', '1_', '1._2', '1_.2']) {
            const tokens = new YLexer(bad).getTokens();
            expect(tokens.some(t => t.type === YTokenType.ERROR)).toBe(true);
        }
    });

    it('scans strings with escape sequences for both quote styles', () => {
        const tokens = new YLexer('"a\\nb\\t\\\\\\"" \'hi\\\'there\'').getTokens();
        expect(tokens.map(t => [t.type, t.literal])).toEqual([
            [YTokenType.STRING, 'a\nb\t\\"'],
            [YTokenType.STRING, "hi'there"],
        ]);
    });

    it('reports errors for unterminated strings and trailing backslash', () => {
        const quoteOnly = new YLexer('"').getTokens();
        expect(quoteOnly[0]?.type).toBe(YTokenType.ERROR);

        const trailingSlash = new YLexer('"abc\\').getTokens();
        expect(trailingSlash[0]?.type).toBe(YTokenType.ERROR);

        const multiline = new YLexer('"abc\ndef"').getTokens();
        expect(multiline[0]?.type).toBe(YTokenType.ERROR);
    });

    it('handles single-line comments, CRLF lines, and semicolons in LineMap', () => {
        const lexer = new YLexer('let a = 1; // note\r\nlet b = 2\nlet c = 3');
        const tokens = lexer.getTokens();
        const lineMap = lexer.getLineMap();

        expect(tokens.some(t => t.type === YTokenType.COMMENT)).toBe(true);

        const aToken = tokens.find(t => t.lexeme === 'a')!;
        const bToken = tokens.find(t => t.lexeme === 'b')!;
        const cToken = tokens.find(t => t.lexeme === 'c')!;

        expect(lineMap.getLine(aToken.start)).toBe(0);
        expect(lineMap.getLine(bToken.start)).toBe(1);
        expect(lineMap.getLine(cToken.start)).toBe(2);
    });

    it('scans compound, bitwise, shift, and comparison operators', () => {
        const tokens = new YLexer('+= -= *= /= %= **= == != <= >= << >> ++ -- := **').getTokens();
        expect(tokens.map(t => t.type)).toEqual([
            YTokenType.PLUS_ASSIGN,
            YTokenType.MINUS_ASSIGN,
            YTokenType.MULTIPLY_ASSIGN,
            YTokenType.DIVIDE_ASSIGN,
            YTokenType.MOD_ASSIGN,
            YTokenType.POW_ASSIGN,
            YTokenType.EQUAL_EQUAL,
            YTokenType.NOT_EQUAL,
            YTokenType.LESS_THAN_EQUAL_TO,
            YTokenType.GREATER_THAN_EQUAL_TO,
            YTokenType.BIT_SHIFT_LEFT,
            YTokenType.BIT_SHIFT_RIGHT,
            YTokenType.INCREMENT,
            YTokenType.DECREMENT,
            YTokenType.INLINE_ASSIGN,
            YTokenType.POWER,
        ]);
    });

    it('emits whitespace tokens only when requested', () => {
        expect(new YLexer('a b', false).getTokens().length).toBe(2);
        const withWs = new YLexer('a b', true).getTokens();
        expect(withWs.map(t => t.type)).toEqual([
            YTokenType.IDENTIFIER,
            YTokenType.WHITESPACE,
            YTokenType.IDENTIFIER,
        ]);
    });

    it('reports invalid characters as error tokens with line and column', () => {
        const tokens = new YLexer('let a = 1\n@').getTokens();
        const errToken = tokens.find(t => t.type === YTokenType.ERROR);
        expect(errToken).toBeDefined();
        expect(errToken?.literal).toMatchObject({ line: 1, column: 1, source: '@' });
    });

    it('scans const, import, from, as, ternary, logical symbols, and block comments', () => {
        const tokens = new YLexer('const a = 1 /* block\ncomment */ import x from y as z a ? b : c && d || e').getTokens();
        expect(tokens.map(t => t.type)).toEqual([
            YTokenType.CONST,
            YTokenType.IDENTIFIER,
            YTokenType.ASSIGN,
            YTokenType.NUMBER,
            YTokenType.COMMENT,
            YTokenType.IMPORT,
            YTokenType.IDENTIFIER,
            YTokenType.FROM,
            YTokenType.IDENTIFIER,
            YTokenType.AS,
            YTokenType.IDENTIFIER,
            YTokenType.IDENTIFIER,
            YTokenType.QUESTION,
            YTokenType.IDENTIFIER,
            YTokenType.COLON,
            YTokenType.IDENTIFIER,
            YTokenType.AND,
            YTokenType.IDENTIFIER,
            YTokenType.OR,
            YTokenType.IDENTIFIER,
        ]);
    });

    it('reports unterminated block comments as error tokens', () => {
        const tokens = new YLexer('/* never closed').getTokens();
        expect(tokens[0]?.type).toBe(YTokenType.ERROR);
    });
});
