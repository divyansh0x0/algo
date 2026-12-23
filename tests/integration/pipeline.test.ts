import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { buildVisualSnapshots } from '../../app/lib/core/engine/visualizerAdapter';
import { ECBorderColor, ECText } from '../../app/lib/core/engine/world/components';
import { World } from '../../app/lib/core/engine/world/World';
import { compileAndRunYasl } from '../../app/lib/core/yasl/runner';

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
    it('compiles YASL via runner, builds snapshots, and updates ECS state', () => {
        const source = `
            let nums = [5, 2, 9]
            nums.swap(0, 2)
            print("done")
        `;

        const result = compileAndRunYasl(source);
        expect(result.hasErrors).toBe(false);
        expect(result.logs).toEqual([{ text: 'done', level: 'info' }]);

        const snapshots = buildVisualSnapshots(result.traces);
        expect(snapshots.length).toBeGreaterThanOrEqual(2);

        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        for (const snap of snapshots) {
            if (snap.command.kind === 'setVar') {
                visualizer.setVariable(snap.command.name, snap.command.value, snap.command.isScalar, snap.command.scopeDepth, snap.command.activePaths);
            } else if (snap.command.kind === 'swapArray') {
                visualizer.swapArrayElements(snap.command.name, snap.command.index1, snap.command.index2, undefined, { useTempBox: snap.command.useTempBox });
            }
        }

        const values = world.getEntities()
            .map(e => world.getComponent(e, ECText)?.text)
            .filter(Boolean);
        expect(values).toContain('5');
        expect(values).toContain('2');
        expect(values).toContain('9');

        const activeBorders = world.getEntities()
            .filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary');
        expect(activeBorders.length).toBeGreaterThanOrEqual(2);

        visualizer.resetScene();
        expect(world.getEntities().length).toBe(0);
    });
});
