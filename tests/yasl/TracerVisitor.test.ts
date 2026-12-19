import { describe, expect, it } from 'vitest';
import { YLexer, YParser } from '../../app/lib/core/yasl';
import { TracerType, type YTracerDeclareVariable } from '../../app/lib/core/yasl/tracer/YTracers';
import { TracerVisitor } from '../../app/lib/core/yasl/visitors/TracerVisitor';

function run(source: string) {
    const lexer = new YLexer(source);
    const tokens = lexer.getTokens();
    const lineMap = lexer.getLineMap();
    const parser = new YParser(tokens, lineMap);
    const program = parser.getProgram();
    expect(parser.getErrors()).toEqual([]);

    const visitor = new TracerVisitor(lineMap);
    const stdout: string[] = [];
    visitor.setStdOut(line => stdout.push(line));
    for (const stmt of program.getStatements()) {
        stmt.accept(visitor);
    }

    return { visitor, stdout, traces: visitor.getTracers().traces };
}

describe('TracerVisitor', () => {
    it('evaluates arithmetic, bitwise shifts, and logical ops', () => {
        const { stdout } = run(`
            print(1 + 2 * 3)
            print(16 >> 2)
            print(1 << 3)
            print(false or true)
            print(false and true)
            print(true or false)
        `);
        expect(stdout).toEqual(['7', '4', '8', 'true', 'false', 'true']);
    });

    it('supports variable-to-variable assignment and array element refs', () => {
        const { stdout } = run(`
            let a = 42
            let b = a
            let arr = [a, b]
            print(b)
            print(arr.length())
        `);
        expect(stdout).toEqual(['42', '2']);
    });

    it('captures stdout for array swaps while keeping earlier trace snapshots immutable', () => {
        const { stdout, traces } = run(`
            let arr = [1, 2, 3]
            let i = 0
            let j = 2
            arr.swap(i, j)
            print(arr.length())
        `);

        expect(stdout).toEqual(['3']);
        const declareTrace = traces.find(
            t => t.type === TracerType.DECLARE_VARIABLE && t.variable_name === 'arr',
        ) as YTracerDeclareVariable;

        expect(declareTrace).toBeDefined();
        expect(declareTrace.assigned_value?.isArray()).toBe(true);
        if (declareTrace.assigned_value?.isArray()) {
            expect(declareTrace.assigned_value.value.getArray().map(el => el.value)).toEqual([1, 2, 3]);
        }

        expect(traces.some(t => t.type === TracerType.ARRAY_SWAP && t.index1 === 0 && t.index2 === 2)).toBe(true);
    });

    it('throws clear errors on division by zero, negative string repeat, and unknown functions', () => {
        expect(() => run('let x = 1 / 0')).toThrow(/zero/i);
        expect(() => run('let x = 5 % 0')).toThrow(/zero/i);
        expect(() => run('let neg = 0 - 2\nlet s = "a" * neg')).toThrow(/repeat/i);
        expect(() => run('missingFn(1)')).toThrow(/Unknown function/i);
    });

    it('notifies trace listeners as events are emitted', () => {
        const lexer = new YLexer('let x = 10');
        const parser = new YParser(lexer.getTokens(), lexer.getLineMap());
        const visitor = new TracerVisitor(lexer.getLineMap());
        const seen: TracerType[] = [];
        visitor.addTraceListener(t => seen.push(t.type));

        for (const stmt of parser.getProgram().getStatements()) {
            stmt.accept(visitor);
        }
        expect(seen).toEqual([TracerType.DECLARE_VARIABLE]);
    });
});
