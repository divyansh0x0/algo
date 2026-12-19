import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { ECBorderColor, ECText, ECTextColor } from '../../app/lib/core/engine/world/components';
import { World } from '../../app/lib/core/engine/world/World';
import { YNativeValueWrapper } from '../../app/lib/core/yasl/natives/YNativeValueWrapper';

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
    it('spawns arrays, replaces variables without leaking entities, swaps highlights, and resets', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [
            new YNativeValueWrapper(10),
            new YNativeValueWrapper(20),
            new YNativeValueWrapper(30),
        ]);
        // 1 layout + 3 item entities + 3 index label entities = 7
        expect(world.getEntities().length).toBe(7);

        // Overwriting the same variable kills previous entities first.
        visualizer.addArray('arr', [
            new YNativeValueWrapper(1),
            new YNativeValueWrapper(2),
        ]);
        // 1 layout + 2 item entities + 2 index label entities = 5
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

        visualizer.resetScene();
        expect(world.getEntities().length).toBe(0);
    });
});
