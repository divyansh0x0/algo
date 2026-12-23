import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import {
    ECBezierArrow,
    ECBorderColor,
    ECCounterSlide,
    ECGhostFlight,
    ECMoveTo,
    ECOpacity,
    ECOpacityTransition,
    ECPosition,
    ECRectangle,
    ECText,
    ECTextColor,
    buildCounterSlideValues,
} from '../../app/lib/core/engine/world/components';
import { ESCounterSlide, ESGhostFlight, ESMoveTo, ESOpacityTransition, computeClosestSidePair } from '../../app/lib/core/engine/world/systems';
import { ECAxisAlignedBoundingBox } from '../../app/lib/core/engine/world/components/ECAxisAlignedBoundingBox';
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
        bezierCurveTo: vi.fn(),
        roundRect: vi.fn(),
        clip: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        closePath: vi.fn(),
        setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

describe('Visualizer recursive memory space', () => {
    it('renders scalars as 1-element sharp boxes and arrays as labeled sharp containers without leaks', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('n', 5, true, 0);
        const countWithScalar = world.getEntities().length;
        // container + label + 1 cell
        expect(countWithScalar).toBe(3);

        visualizer.addArray('arr', [10, 20, 30]);
        const countWithArray = world.getEntities().length;
        // n (3) + arr container + label + 3 cells + 3 index labels (8)
        expect(countWithArray).toBe(11);

        // Replacing arr must not leak entities
        visualizer.addArray('arr', [1, 2]);
        expect(world.getEntities().length).toBe(3 + 6);

        // Both n and arr must have sharp corners (radius === 0) and non-overlapping bounds
        const nBounds = visualizer.getVariableBounds('n')!;
        const arrBounds = visualizer.getVariableBounds('arr')!;
        expect(nBounds).not.toBeNull();
        expect(arrBounds).not.toBeNull();
        const overlapX = Math.abs(nBounds.x - arrBounds.x) < (nBounds.width + arrBounds.width) * 0.5;
        const overlapY = Math.abs(nBounds.y - arrBounds.y) < (nBounds.height + arrBounds.height) * 0.5;
        expect(overlapX && overlapY).toBe(false);

        const rects = world.getEntities()
            .map(e => world.getComponent(e, ECRectangle))
            .filter(Boolean);
        expect(rects.length).toBeGreaterThanOrEqual(4);
        expect(rects.every(r => r!.radius === 0)).toBe(true);

        visualizer.resetScene();
        expect(world.getEntities().length).toBe(0);
    });

    it('alternates horizontal and vertical orientation for multidimensional arrays', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('grid', [[1, 2], [3, 4]], false, 0);

        const pos1 = world.getComponent(world.getEntities().find(e => world.getComponent(e, ECText)?.text === '1')!, ECPosition)!;
        const pos2 = world.getComponent(world.getEntities().find(e => world.getComponent(e, ECText)?.text === '2')!, ECPosition)!;
        const pos3 = world.getComponent(world.getEntities().find(e => world.getComponent(e, ECText)?.text === '3')!, ECPosition)!;

        // Depth 1 inner arrays ([1, 2] and [3, 4]) are Vertical -> 1 and 2 share X, differ in Y
        expect(pos1.x).toBeCloseTo(pos2.x, 3);
        expect(pos2.y).toBeGreaterThan(pos1.y);

        // Depth 0 outer array is Horizontal -> [1, 2] and [3, 4] sit side-by-side
        expect(pos3.x).toBeGreaterThan(pos1.x);
        expect(pos3.y).toBeCloseTo(pos1.y, 3);
    });

    it('toggles array index labels cleanly', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [1, 2, 3]);
        // container + label + 3 cells + 3 index labels
        expect(world.getEntities().length).toBe(8);

        visualizer.setShowArrayIndices(false);
        expect(world.getEntities().length).toBe(5);

        visualizer.setShowArrayIndices(true);
        expect(world.getEntities().length).toBe(8);
    });

    it('slides counter horizontally up to 10 evenly spaced steps for increase and decrease', () => {
        expect(buildCounterSlideValues(0, 2, 10)).toEqual(['0', '1', '2']);
        expect(buildCounterSlideValues(0, 1000, 10)).toEqual([
            '0', '100', '200', '300', '400', '500', '600', '700', '800', '900', '1000',
        ]);
        expect(buildCounterSlideValues(1000, 0, 10)).toEqual([
            '1000', '900', '800', '700', '600', '500', '400', '300', '200', '100', '0',
        ]);

        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('i', 0, true, 0);
        visualizer.animateCounterSlide('i', 0, 2);

        const slideEntity = world.getEntities().find(e => world.entityHas(e, ECCounterSlide))!;
        const slide = world.getComponent(slideEntity, ECCounterSlide)!;
        expect(slide.direction).toBe('increase');
        expect(slide.values).toEqual(['0', '1', '2']);

        new ESCounterSlide().update(500, world);
        expect(world.entityHas(slideEntity, ECCounterSlide)).toBe(false);
        expect(world.getComponent(slideEntity, ECText)?.text).toBe('2');

        visualizer.animateCounterSlide('i', 2, 0);
        expect(world.getComponent(slideEntity, ECCounterSlide)?.direction).toBe('decrease');
    });

    it('animates flying ghost copy boxes sequentially and temp-box swaps with opacity fade cleanup', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [10, 20]);
        visualizer.swapArrayElements('arr', 0, 1, undefined, { useTempBox: true });

        expect(visualizer.getVariableNames()).toContain('tmp');
        const ghosts = world.getEntities().filter(e => world.entityHas(e, ECGhostFlight));
        expect(ghosts.length).toBe(3);

        // Ghosts must be strictly staggered by delayMs (0, 280, 560)
        const delays = ghosts.map(g => world.getComponent(g, ECMoveTo)!.delayMs).sort((a, b) => a - b);
        expect(delays).toEqual([0, 280, 560]);

        const moveSystem = new ESMoveTo();
        const ghostSystem = new ESGhostFlight();
        const opacitySystem = new ESOpacityTransition();

        // After 270ms, only the first ghost should have finished
        moveSystem.update(270, world);
        ghostSystem.update(0, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(2);

        // After 300ms more (570ms total), second ghost finishes
        moveSystem.update(300, world);
        ghostSystem.update(0, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(1);

        // After 350ms more, third ghost finishes
        moveSystem.update(350, world);
        ghostSystem.update(0, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(0);

        expect(world.getEntities().filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary').length).toBeGreaterThanOrEqual(2);
        expect(world.getEntities().filter(e => world.getComponent(e, ECTextColor)?.themeKey === 'primary').length).toBeGreaterThanOrEqual(2);

        visualizer.clearTransientDecorations(true);
        expect(visualizer.getVariableNames()).not.toContain('tmp');
        // Entities fade out smoothly via ESOpacityTransition and are deleted when alpha reaches 0
        opacitySystem.update(250, world);
    });

    it('shifts existing variables with ECMoveTo and fades newly spawned variables in with opacity', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('a', 1, true, 0);
        const aEntity = world.getEntities().find(e => world.getComponent(e, ECText)?.text === '1')!;
        expect(world.getComponent(aEntity, ECOpacity)?.alpha).toBe(0);
        expect(world.entityHas(aEntity, ECOpacityTransition)).toBe(true);

        const opacitySystem = new ESOpacityTransition();
        opacitySystem.update(250, world);
        expect(world.getComponent(aEntity, ECOpacity)?.alpha).toBe(1);

        // Adding b shifts existing variable a smoothly via ECMoveTo
        visualizer.setVariable('b', 2, true, 0);
        expect(world.entityHas(aEntity, ECMoveTo)).toBe(true);
        const bEntity = world.getEntities().find(e => world.getComponent(e, ECText)?.text === '2')!;
        expect(world.getComponent(bEntity, ECOpacity)?.alpha).toBe(0);
    });

    it('keeps a user variable named tmp persistent when a temp swap box cleans up', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('tmp', 99, true, 0);
        visualizer.addArray('arr', [10, 20]);
        visualizer.swapArrayElements('arr', 0, 1, undefined, { useTempBox: true });

        visualizer.clearTransientDecorations();
        expect(visualizer.getVariableNames()).toContain('tmp');
        expect(visualizer.getVariableBounds('tmp')).not.toBeNull();
    });

    it('creates temporary expression boxes and perpendicular Bezier arrows for index expressions', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.addArray('arr', [5, 2, 8]);
        visualizer.setVariable('j', 1, true, 0);

        visualizer.showIndexLinks({
            arrayName: 'arr',
            index: 2,
            indexVars: ['j'],
            indexExpr: 'j + 1',
        });

        expect(visualizer.getVariableNames()).toContain('j + 1');
        const arrows = world.getEntities().filter(e => world.entityHas(e, ECBezierArrow));
        // j -> (j + 1) and (j + 1) -> arr[2]
        expect(arrows.length).toBe(2);

        const pair = computeClosestSidePair(
            { x: 0, y: 0 } as never,
            ECAxisAlignedBoundingBox.fromRectangle(60, 60),
            { x: 160, y: 0 } as never,
            ECAxisAlignedBoundingBox.fromRectangle(60, 60),
        );
        // Closest sides are right side of A (+1, 0) and left side of B (-1, 0)
        expect(pair.from.nx).toBe(1);
        expect(pair.from.ny).toBe(0);
        expect(pair.to.nx).toBe(-1);
        expect(pair.to.ny).toBe(0);

        visualizer.clearTransientDecorations();
        expect(visualizer.getVariableNames()).not.toContain('j + 1');
        new ESOpacityTransition().update(220, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECBezierArrow)).length).toBe(0);
    });
});
