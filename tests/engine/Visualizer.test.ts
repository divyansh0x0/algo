import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { ECBorderColor, ECText, ECTextColor } from '../../app/lib/core/engine/world/components';
import { World } from '../../app/lib/core/engine/world/World';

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

describe('Visualizer', () => {
    it('spawns plain arrays, replaces variables without leaking entities, swaps highlights, and resets', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [10, 20, 30]);
        expect(world.getEntities().length).toBe(7);

        visualizer.addArray('arr', [1, 2]);
        expect(world.getEntities().length).toBe(5);

        visualizer.swapArrayElements('arr', 0, 1);
        const highlightedBorders = world.getEntities()
            .filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary');
        const highlightedTexts = world.getEntities()
            .filter(e => world.getComponent(e, ECTextColor)?.themeKey === 'primary');
        expect(highlightedBorders.length).toBe(2);
        expect(highlightedTexts.length).toBe(2);

        const texts = world.getEntities()
            .map(e => world.getComponent(e, ECText)?.text)
            .filter(Boolean);
        expect(texts).toContain('1');
        expect(texts).toContain('2');

        visualizer.applySnapshot([{ name: 'arr', values: [2, 1], activeIndices: [0, 1] }]);
        expect(world.getEntities().length).toBe(5);
        expect(world.getEntities().filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary').length).toBe(2);

        visualizer.resetScene();
        expect(world.getEntities().length).toBe(0);
    });

    it('toggles array index labels on live arrays', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [1, 2, 3]);
        expect(world.getEntities().length).toBe(7);

        visualizer.setShowArrayIndices(false);
        expect(world.getEntities().length).toBe(4);

        visualizer.setShowArrayIndices(true);
        expect(world.getEntities().length).toBe(7);
    });
});
