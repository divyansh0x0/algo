import { describe, expect, it } from 'vitest';
import {
    YArrayNativeMethods,
    YASL_EXAMPLES,
    YaslCompiler,
    YaslVM,
    YLexer,
    YParser,
    compileAndRunYasl,
} from '../../app/lib/core/yasl';
import { TracerType } from '../../app/lib/core/yasl/tracer/YTracers';

function compileToVM(source: string, maxSteps?: number, stdinValue = '') {
    const lexer = new YLexer(source);
    const tokens = lexer.getTokens();
    const lineMap = lexer.getLineMap();
    const parser = new YParser(tokens, lineMap);
    const program = parser.getProgram();
    expect(parser.getErrors()).toEqual([]);

    const compiled = new YaslCompiler(lineMap).compile(program);
    const stdout: string[] = [];
    const vm = new YaslVM(compiled, {
        maxSteps,
        stdIO: {
            write: text => stdout.push(text),
            read: () => stdinValue,
        },
    });
    return { vm, stdout, compiled };
}

describe('YaslCompiler and YaslVM', () => {
    it('supports block scoping and shadowing without leaking inner bindings', () => {
        const res = compileAndRunYasl(`
            let x = 10
            {
                let x = 20
                let inner = 5
                print(x + inner)
            }
            print(x)
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['25', '10']);
    });

    it('supports if, else if, and else branches', () => {
        const res = compileAndRunYasl(`
            fn classify(n) {
                if (n < 0) {
                    return "neg"
                } else if (n == 0) {
                    return "zero"
                } else {
                    return "pos"
                }
            }
            print(classify(-3), classify(0), classify(7))
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['neg zero pos']);
    });

    it('supports while, C-style for, for-in, break, and continue', () => {
        const res = compileAndRunYasl(`
            let sum = 0
            for (let i = 0; i < 10; i++) {
                if (i % 2 == 0) continue
                if (i > 7) break
                sum += i
            }
            print(sum)

            let total = 0
            for x in [2, 4, 6] {
                total += x
            }
            print(total)

            let w = 0
            while w < 3 {
                w++
            }
            print(w)
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['16', '12', '3']);
    });

    it('supports switch, case, default, and break', () => {
        const res = compileAndRunYasl(`
            fn label(v) {
                switch (v) {
                    case 1:
                        return "one"
                    case 2:
                        return "two"
                    default:
                        return "other"
                }
            }
            print(label(1), label(2), label(9))
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['one two other']);
    });

    it('supports recursive functions with local frames', () => {
        const res = compileAndRunYasl(`
            fn fib(n) {
                if (n <= 1) return n
                return fib(n - 1) + fib(n - 2)
            }
            print(fib(7))
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['13']);
    });

    it('supports unary ops, ternary, power, comparisons, and short-circuiting logic', () => {
        const res = compileAndRunYasl(`
            let hits = 0
            fn bump() {
                hits++
                return true
            }
            print(-5, !false, not true, ~0)
            print(2 ** 3 ** 2)
            print(10 > 5 ? "yes" : "no")
            print(false and bump(), hits)
            print(true || bump(), hits)
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual([
            '-5 true false -1',
            '512',
            'yes',
            'false 0',
            'true 0',
        ]);
    });

    it('supports compound assignments, postfix ops, array indexing, and read/write traces', () => {
        const res = compileAndRunYasl(`
            let arr = [1, 2, 3]
            arr[1] += 10
            let i = 0
            let prev = i++
            let v = arr[1]
            arr[2] = v
            print(prev, i, arr)
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual(['0 1 [1, 12, 12]']);
        expect(res.traces.some(t => t.type === TracerType.ARRAY_READ)).toBe(true);
        expect(res.traces.some(t => t.type === TracerType.ARRAY_WRITE)).toBe(true);
    });

    it('rejects reassigning const bindings', () => {
        const res = compileAndRunYasl(`
            const pi = 3.14
            pi = 4
        `);
        expect(res.hasErrors).toBe(true);
        expect(res.logs[0]?.text).toMatch(/const/i);
    });

    it('supports expanded array methods and registry listing', () => {
        const names = YArrayNativeMethods.list();
        expect(names).toEqual(
            expect.arrayContaining(['swap', 'length', 'push', 'pop', 'insert', 'remove', 'slice', 'reverse', 'clear', 'indexOf']),
        );

        const res = compileAndRunYasl(`
            let a = [1, 2, 3]
            a.push(4)
            let popped = a.pop()
            a.insert(1, 99)
            let removed = a.remove(1)
            let sub = a.slice(0, 2)
            a.reverse()
            let idx = a.indexOf(2)
            print(popped, removed, sub, a, idx)
            a.clear()
            print(a.length())
        `);
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual([
            '4 99 [1, 2] [3, 2, 1] 1',
            '0',
        ]);
    });

    it('supports built-in math, range, println, and input via YStdIO', () => {
        const res = compileAndRunYasl(
            `
                println(range(0, 6, 2))
                println(floor(3.9), ceil(3.1), abs(-7))
                println(min([5, 2, 9]), max(4, 1, 8))
                let name = input()
                print("hi", name)
            `,
            { read: () => 'Algo' },
        );
        expect(res.hasErrors).toBe(false);
        expect(res.logs.map(l => l.text)).toEqual([
            '[0, 2, 4]',
            '3 4 7',
            '2 8',
            'hi Algo',
        ]);
    });

    it('steps forward and backward with exact undo deltas', () => {
        const { vm } = compileToVM(`
            let arr = [1, 2, 3]
            arr.swap(0, 2)
            arr[1] = 99
            print(arr)
        `);

        const snapshots = [vm.snapshot()];
        while (!vm.isHalted) {
            vm.step();
            snapshots.push(vm.snapshot());
        }

        expect(snapshots[snapshots.length - 1]?.output).toEqual(['[3, 99, 1]']);

        for (let i = snapshots.length - 2; i >= 0; i--) {
            expect(vm.stepBack()).toBe(true);
            expect(vm.snapshot()).toEqual(snapshots[i]);
        }
        expect(vm.stepBack()).toBe(false);
    });

    it('emits rich provenance, index expression, copy, and increment/decrement traces', () => {
        const res = compileAndRunYasl(`
            let arr = [5, 2, 8]
            let j = 0
            let nextVal = arr[j + 1]
            let tmp = arr[j]
            arr[j] = nextVal
            j++
            j += 2
            j--
        `);
        expect(res.hasErrors).toBe(false);

        const readExpr = res.traces.find(t => t.type === TracerType.ARRAY_READ);
        expect(readExpr).toMatchObject({
            type: TracerType.ARRAY_READ,
            array_name: 'arr',
            read_index: 1,
            index_vars: ['j'],
            index_expr: 'j + 1',
        });

        const copyToTmp = res.traces.find(
            t => t.type === TracerType.COPY_VALUE && t.to.name === 'tmp',
        );
        expect(copyToTmp).toMatchObject({
            from: { name: 'arr', index: 0 },
            to: { name: 'tmp' },
        });

        const copyToArr = res.traces.find(
            t => t.type === TracerType.COPY_VALUE && t.to.name === 'arr',
        );
        expect(copyToArr).toMatchObject({
            from: { name: 'nextVal' },
            to: { name: 'arr', index: 0 },
        });

        const incs = res.traces.filter(t => t.type === TracerType.INCREMENT_VARIABLE);
        expect(incs.map(t => t.delta)).toEqual([1, 2]);
        const decs = res.traces.filter(t => t.type === TracerType.DECREMENT_VARIABLE);
        expect(decs.map(t => t.delta)).toEqual([1]);
    });

    it('halts cleanly when exceeding maxSteps on an infinite loop', () => {
        const { vm } = compileToVM('while (true) { let x = 1 }', 200);
        expect(() => vm.run()).toThrow(/maximum step limit/i);
        expect(vm.isHalted).toBe(true);
    });

    it('runs all built-in starter algorithm examples cleanly', () => {
        const expectedLastLine: Record<string, string | undefined> = {
            'hello-world': '2 + 3 = 5',
            'array-swap': undefined,
            'bubble-sort': '[1, 2, 4, 5, 8]',
            'selection-sort': '[1, 3, 5, 6, 9]',
            'insertion-sort': '[1, 2, 4, 6, 7]',
            'binary-search': 'Found at index: 4',
            'quick-sort': '[1, 2, 3, 5, 7, 9]',
            'merge-sort': '[1, 2, 3, 5, 7, 8]',
            'bfs': 'Visit: E',
            'dfs': 'Visit: F',
            'tree-traversal': 'Visit: E',
        };

        for (const ex of YASL_EXAMPLES) {
            const res = compileAndRunYasl(ex.code);
            expect(res.hasErrors, `${ex.id} failed: ${res.logs.map(l => l.text).join('; ')}`).toBe(false);
            expect(res.logs[res.logs.length - 1]?.text, ex.id).toBe(expectedLastLine[ex.id]);
        }
    });
});
