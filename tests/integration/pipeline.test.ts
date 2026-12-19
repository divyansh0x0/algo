import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { ECBorderColor, ECText } from '../../app/lib/core/engine/world/components';
import { ESStackLayout } from '../../app/lib/core/engine/world/systems';
import { World } from '../../app/lib/core/engine/world/World';
import { YLexer, YParser } from '../../app/lib/core/yasl';
import { TracerType } from '../../app/lib/core/yasl/tracer/YTracers';
import { TracerVisitor } from '../../app/lib/core/yasl/visitors/TracerVisitor';

function createMockCtx(): CanvasRenderingContext2D {
    const canvas = {
        width: 800,
        height: 600,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    };
    return {
        canvas,
        save: vi.fn(),
        restore: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

describe('Headless YASL to Visualizer pipeline', () => {
    it('compiles YASL, replays traces into Visualizer, and updates ECS state', () => {
        const source = `
            let nums = [5, 2, 9]
            nums.swap(0, 2)
            print("done")
        `;

        const lexer = new YLexer(source);
        const tokens = lexer.getTokens();
        const lineMap = lexer.getLineMap();
        const parser = new YParser(tokens, lineMap);
        const program = parser.getProgram();
        expect(parser.getErrors()).toEqual([]);

        const stdout: string[] = [];
        const visitor = new TracerVisitor(lineMap);
        visitor.setStdOut(line => stdout.push(line));
        for (const stmt of program.getStatements()) {
            stmt.accept(visitor);
        }

        const traces = visitor.getTracers().traces;
        expect(stdout).toEqual(['done']);

        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        for (const trace of traces) {
            if (trace.type === TracerType.DECLARE_VARIABLE && trace.assigned_value?.isArray()) {
                visualizer.addArray(trace.variable_name, trace.assigned_value.value.getArray());
            } else if (trace.type === TracerType.ARRAY_SWAP) {
                visualizer.swapArrayElements(trace.array_name, trace.index1, trace.index2);
            }
        }

        // Advance layout system so swap moves get scheduled.
        new ESStackLayout().update(0, world);

        const values = world.getEntities()
            .map(e => world.getComponent(e, ECText)?.text)
            .filter(Boolean);
        expect(values).toContain('5');
        expect(values).toContain('2');
        expect(values).toContain('9');

        const activeBorders = world.getEntities()
            .filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary');
        expect(activeBorders.length).toBe(2);

        visualizer.resetScene();
        expect(world.getEntities().length).toBe(0);
    });
});
