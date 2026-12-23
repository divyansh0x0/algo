import { describe, expect, it } from 'vitest';
import {
    InMemoryModuleResolver,
    YLexer,
    YNodeType,
    YParser,
    resolveModuleOrder,
} from '../../app/lib/core/yasl';
import type { StmtImportNode } from '../../app/lib/core/yasl/YNode';

describe('Module imports and ModuleResolver', () => {
    it('parses module, from, alias, and relative imports with source spans', () => {
        const source = [
            'import helpers',
            'import utils.math as m',
            'from .local import swap as s, len',
            'from ..shared.arr import reverse',
        ].join('\n');

        const lexer = new YLexer(source);
        const parser = new YParser(lexer.getTokens(), lexer.getLineMap());
        const program = parser.getProgram();
        expect(parser.getErrors()).toEqual([]);

        const stmts = program.getStatements() as StmtImportNode[];
        expect(stmts.length).toBe(4);
        expect(stmts.every(s => s.type === YNodeType.STMT_IMPORT)).toBe(true);

        expect(stmts[0]).toMatchObject({ kind: 'module', relativeDepth: 0, modulePath: 'helpers', moduleAlias: null });
        expect(stmts[1]).toMatchObject({ kind: 'module', relativeDepth: 0, modulePath: 'utils.math', moduleAlias: 'm' });
        expect(stmts[2]).toMatchObject({ kind: 'from', relativeDepth: 1, modulePath: 'local' });
        expect(stmts[2]?.specifiers.map(sp => [sp.imported, sp.local])).toEqual([['swap', 's'], ['len', 'len']]);
        expect(stmts[3]).toMatchObject({ kind: 'from', relativeDepth: 2, modulePath: 'shared.arr' });
    });

    it('orders modules topologically and handles relative paths', () => {
        const resolver = new InMemoryModuleResolver({
            'main.yasl': 'from sub.feature import run',
            'sub/feature.yasl': 'from .helper import add',
            'sub/helper.yasl': 'fn add(a, b) { return a + b }',
        });

        const result = resolveModuleOrder('main.yasl', resolver);
        expect(result.errors).toEqual([]);
        expect(result.order).toEqual(['sub/helper.yasl', 'sub/feature.yasl', 'main.yasl']);
    });

    it('detects circular imports with the full chain', () => {
        const resolver = new InMemoryModuleResolver({
            'a.yasl': 'import b',
            'b.yasl': 'import c',
            'c.yasl': 'import a',
        });

        const result = resolveModuleOrder('a.yasl', resolver);
        expect(result.errors.length).toBe(1);
        expect(result.errors[0]).toContain('a.yasl -> b.yasl -> c.yasl -> a.yasl');
    });

    it('reports missing modules clearly', () => {
        const resolver = new InMemoryModuleResolver({
            'main.yasl': 'import missing',
        });

        const result = resolveModuleOrder('main.yasl', resolver);
        expect(result.errors.length).toBe(1);
        expect(result.errors[0]).toContain('missing');
    });
});
