import { describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import {
    ECBezierArrow,
    ECBorderColor,
    ECCounterSlide,
    ECFloatingCallout,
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
import { ERCamera } from '../../app/lib/core/engine/world/resources';
import { ESCamera, ESCounterSlide, ESGhostFlight, ESMoveTo, ESOpacityTransition, WIRE_CLEARANCE_PX, computeClosestSidePair, computeLabelPlacement, getMinLabelLength, orthogonalSegmentDistance, routeOrthogonalArrows } from '../../app/lib/core/engine/world/systems';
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
        // container + label + value cell + slot bounds (4) + file frame + file label (2)
        expect(countWithScalar).toBe(6);

        visualizer.addArray('arr', [10, 20, 30]);
        const countWithArray = world.getEntities().length;
        // n (4) + arr container + label + 3 * (value cell + index segment + slot bounds) (11) + file frame + file label (2)
        expect(countWithArray).toBe(17);

        // Replacing arr must not leak entities
        visualizer.addArray('arr', [1, 2]);
        expect(world.getEntities().length).toBe(4 + 8 + 2);

        // Both n and arr must have sharp corners (radius === 0) and non-overlapping bounds
        const nBounds = visualizer.getVariableBounds('n')!;
        const arrBounds = visualizer.getVariableBounds('arr')!;
        expect(nBounds).not.toBeNull();
        expect(arrBounds).not.toBeNull();
        const overlapX = Math.abs(nBounds.x - arrBounds.x) < (nBounds.width + arrBounds.width) * 0.5;
        const overlapY = Math.abs(nBounds.y - arrBounds.y) < (nBounds.height + arrBounds.height) * 0.5;
        expect(overlapX && overlapY).toBe(false);

        // Variable name labels must be bright textPrimary (no dark header background fill strip)
        const nLabel = world.getEntities().find(e => world.getComponent(e, ECText)?.text === 'n')!;
        expect(world.getComponent(nLabel, ECTextColor)?.themeKey).toBe('textPrimary');
        expect(world.entityHas(nLabel, ECRectangle)).toBe(false);

        // Array elements must have 2 segments: big value cell (72x72) + small index block (72x20)
        const idx0 = world.getEntities().find(e => world.getComponent(e, ECText)?.text === '0')!;
        expect(world.getComponent(idx0, ECRectangle)?.width).toBe(72);
        expect(world.getComponent(idx0, ECRectangle)?.height).toBe(20);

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
        // container + label + 3 * (value cell + index segment + slot bounds) + file frame + file label
        expect(world.getEntities().length).toBe(13);

        visualizer.setShowArrayIndices(false);
        // container + label + 3 * (value cell + slot bounds) + file frame + file label
        expect(world.getEntities().length).toBe(10);

        visualizer.setShowArrayIndices(true);
        expect(world.getEntities().length).toBe(13);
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

        // Ghosts must be strictly staggered by delayMs (0, 540, 1080)
        const delays = ghosts.map(g => world.getComponent(g, ECMoveTo)!.delayMs).sort((a, b) => a - b);
        expect(delays).toEqual([0, 540, 1080]);

        const moveSystem = new ESMoveTo();
        const ghostSystem = new ESGhostFlight();
        const opacitySystem = new ESOpacityTransition();

        // After 500ms, only the first ghost should have finished
        moveSystem.update(500, world);
        ghostSystem.update(0, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(2);

        // After 560ms more (1060ms total), second ghost finishes
        moveSystem.update(560, world);
        ghostSystem.update(0, world);
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(1);

        // After 560ms more, third ghost finishes
        moveSystem.update(560, world);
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

    it('routes orthogonal grid arrows with 1 line per face, sharp corners, and read/write labels', () => {
        const routes = routeOrthogonalArrows(
            [
                {
                    id: 1,
                    from: { id: 10, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                    to: { id: 20, x: 240, y: 0, halfWidth: 36, halfHeight: 36 },
                },
                {
                    id: 2,
                    from: { id: 10, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                    to: { id: 30, x: 240, y: 120, halfWidth: 36, halfHeight: 36 },
                },
            ],
            [
                { id: 10, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                { id: 20, x: 240, y: 0, halfWidth: 36, halfHeight: 36 },
                { id: 30, x: 240, y: 120, halfWidth: 36, halfHeight: 36 },
                // Obstacle sitting directly between box 10 and box 20
                { id: 40, x: 120, y: 0, halfWidth: 36, halfHeight: 36 },
            ],
            30,
        );

        expect(routes.length).toBe(2);
        // Strictly 1 line per face on source box 10
        expect(routes[0]!.fromFace).not.toBe(routes[1]!.fromFace);

        // Every segment must be strictly horizontal or vertical (even box-face stubs!)
        for (const route of routes) {
            for (let i = 0; i < route.points.length - 1; i++) {
                const a = route.points[i]!;
                const b = route.points[i + 1]!;
                const isOrtho = Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01;
                expect(isOrtho).toBe(true);
            }
        }

        // Parallel segments from different wires must keep at least 10px clearance.
        const segsOf = (pts: Array<{ x: number; y: number }>) => pts.slice(0, -1).map((p, i) => ({
            x1: p.x,
            y1: p.y,
            x2: pts[i + 1]!.x,
            y2: pts[i + 1]!.y,
        }));
        const segsA = segsOf(routes[0]!.points);
        const segsB = segsOf(routes[1]!.points);
        for (const sa of segsA) {
            const aHoriz = Math.abs(sa.y1 - sa.y2) < 0.01;
            for (const sb of segsB) {
                const bHoriz = Math.abs(sb.y1 - sb.y2) < 0.01;
                if (aHoriz === bHoriz) {
                    expect(orthogonalSegmentDistance(sa, sb)).toBeGreaterThanOrEqual(WIRE_CLEARANCE_PX);
                }
            }
        }

        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());
        visualizer.addArray('arr', [1, 2]);
        visualizer.setVariable('j', 0, true, 0);
        visualizer.showIndexLinks({ arrayName: 'arr', index: 0, indexVar: 'j', role: 'read' });
        const readArrow = world.getEntities().map(e => world.getComponent(e, ECBezierArrow)).find(Boolean)!;
        expect(readArrow.role).toBe('read');
        expect(readArrow.label).toBe('read');
        expect(readArrow.themeKey).toBe('primary');

        visualizer.showIndexLinks({ arrayName: 'arr', index: 1, indexVar: 'j', role: 'write' });
        const writeArrow = world.getEntities().map(e => world.getComponent(e, ECBezierArrow)).find(Boolean)!;
        expect(writeArrow.role).toBe('write');
        expect(writeArrow.label).toBe('write');
        expect(writeArrow.themeKey).toBe('write');
    });

    it('avoids tight neighbor faces and places U / downward-U labels outside the base', () => {
        const minWriteLen = getMinLabelLength('write');
        expect(minWriteLen).toBeGreaterThanOrEqual(44);

        // Two adjacent array slots separated by only 10px: must NOT pick facing left/right sides.
        const adjRoutes = routeOrthogonalArrows(
            [
                {
                    id: 1,
                    from: { id: 1, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                    to: { id: 2, x: 82, y: 0, halfWidth: 36, halfHeight: 36 },
                    label: 'write',
                },
            ],
            [
                { id: 1, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                { id: 2, x: 82, y: 0, halfWidth: 36, halfHeight: 36 },
            ],
            30,
        );
        expect(['top', 'bottom']).toContain(adjRoutes[0]!.fromFace);
        expect(['top', 'bottom']).toContain(adjRoutes[0]!.toFace);

        // U shape (legs go UP): label goes BELOW the base.
        const uLabel = computeLabelPlacement(
            [
                { x: 0, y: 0 },
                { x: 0, y: 90 },
                { x: 120, y: 90 },
                { x: 120, y: 0 },
            ],
            [],
            1,
            2,
            minWriteLen,
        );
        expect(uLabel.baseline).toBe('top');
        expect(uLabel.pos.y).toBeGreaterThan(90);

        // Downward U shape (legs go DOWN): label goes ABOVE the base.
        const downULabel = computeLabelPlacement(
            [
                { x: 0, y: 90 },
                { x: 0, y: 0 },
                { x: 120, y: 0 },
                { x: 120, y: 90 },
            ],
            [],
            1,
            2,
            minWriteLen,
        );
        expect(downULabel.baseline).toBe('bottom');
        expect(downULabel.pos.y).toBeLessThan(0);

        // Clean Z-shape (screenshot case: j below right of arr[1]) must have zero micro-jogs!
        const zRoutes = routeOrthogonalArrows(
            [
                {
                    id: 1,
                    from: { id: 2, x: 180, y: 150, halfWidth: 48, halfHeight: 59 },
                    to: { id: 1, x: -40, y: 0, halfWidth: 36, halfHeight: 36 },
                    label: 'read',
                },
            ],
            [
                { id: 1, x: -40, y: 0, halfWidth: 36, halfHeight: 36 },
                { id: 2, x: 180, y: 150, halfWidth: 48, halfHeight: 59 },
            ],
            30,
        );
        const zPts = zRoutes[0]!.points;
        expect(zPts.length).toBe(4);
        // Leaves j straight vertically at x = 180, arrives at arr[1] straight vertically at x = -40
        expect(zPts[0]!.x).toBe(180);
        expect(zPts[1]!.x).toBe(180);
        expect(zPts[2]!.x).toBe(-40);
        expect(zPts[3]!.x).toBe(-40);

        // Prioritizes minimum turns: unobstructed perpendicular pair uses an L-shape (3 points, 1 bend)
        const lRoutes = routeOrthogonalArrows(
            [
                {
                    id: 1,
                    from: { id: 1, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                    to: { id: 2, x: 200, y: 120, halfWidth: 36, halfHeight: 36 },
                    label: 'read',
                },
            ],
            [
                { id: 1, x: 0, y: 0, halfWidth: 36, halfHeight: 36 },
                { id: 2, x: 200, y: 120, halfWidth: 36, halfHeight: 36 },
            ],
            30,
        );
        // At most 2 bends (4 points) and prefers 1 bend (3 points) when faces allow.
        expect(lRoutes[0]!.points.length).toBeLessThanOrEqual(4);
    });

    it('smoothly pans camera to step centroid and delays animations until arrival', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('a', 1, true, 0);
        visualizer.setVariable('b', 2, true, 0);
        // Finish initial shift from adding b, then move container entities far away so camera must pan.
        const moveSystem = new ESMoveTo();
        moveSystem.update(500, world);

        const aBox = visualizer.getVariableBounds('a')!;
        const bBox = visualizer.getVariableBounds('b')!;
        const aEntity = world.getEntities().find(e => world.getComponent(e, ECText)?.text === '1')!;
        const aContainer = world.getEntities().find(e => {
            const p = world.getComponent(e, ECPosition);
            return p && Math.abs(p.x - aBox.x) < 1 && Math.abs(p.y - aBox.y) < 1 && world.entityHas(e, ECRectangle) && !world.entityHas(e, ECText);
        })!;
        const bContainer = world.getEntities().find(e => {
            const p = world.getComponent(e, ECPosition);
            return p && Math.abs(p.x - bBox.x) < 1 && Math.abs(p.y - bBox.y) < 1 && world.entityHas(e, ECRectangle) && !world.entityHas(e, ECText);
        })!;
        world.getComponent(aContainer, ECPosition)!.set(100, 40);
        world.getComponent(bContainer, ECPosition)!.set(300, 160);

        const delayMs = visualizer.focusOnTargets([
            { name: 'a', path: [] },
            { name: 'b', path: [] },
        ]);
        expect(delayMs).toBeGreaterThan(0);

        const camera = world.getResource(ERCamera)!;
        expect(camera.isPanning).toBe(true);

        // Start a counter slide gated by camera arrival delayMs
        visualizer.animateCounterSlide('a', 1, 5, delayMs);
        const slide = world.getComponent(aEntity, ECCounterSlide)!;
        expect(slide.delayMs).toBe(delayMs);

        // Advance camera and counter slide partway: slide must still be waiting
        const camSystem = new ESCamera();
        const slideSystem = new ESCounterSlide();
        camSystem.update(Math.floor(delayMs / 2), world);
        slideSystem.update(Math.floor(delayMs / 2), world);
        expect(camera.isPanning).toBe(true);
        expect(slide.delayMs).toBeGreaterThan(0);
        expect(slide.elapsedTimeMs).toBe(0);

        // Finish pan: camera lands at centroid (200, -100) because ESRender translates (+camera.y)
        camSystem.update(delayMs, world);
        slideSystem.update(delayMs, world);
        expect(camera.isPanning).toBe(false);
        expect(camera.position.x).toBeCloseTo(200, 1);
        expect(camera.position.y).toBeCloseTo(-100, 1);
        expect(slide.delayMs).toBe(0);
        expect(slide.elapsedTimeMs).toBeGreaterThan(0);

        expect(bBox).not.toBeNull();
    });

    it('updates scalar cell text when copying into a scalar variable like minIdx', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setVariable('i', 2, true, 0);
        visualizer.setVariable('minIdx', null, true, 0);
        visualizer.animateCopy({ name: 'i', path: [] }, { name: 'minIdx', path: [] }, 2, { durationMs: 200 });

        const moveSystem = new ESMoveTo();
        const ghostSystem = new ESGhostFlight();
        moveSystem.update(250, world);
        ghostSystem.update(0, world);

        // Both i and minIdx inner cells should now display "2" (never stuck at "null").
        const twos = world.getEntities().filter(e => world.getComponent(e, ECText)?.text === '2');
        expect(twos.length).toBe(2);
        const nulls = world.getEntities().filter(e => world.getComponent(e, ECText)?.text === 'null');
        expect(nulls.length).toBe(0);

        // Reverse copy restores minIdx back to "null" without touching i.
        visualizer.animateCopy(
            { name: 'minIdx', path: [] },
            { name: 'i', path: [] },
            2,
            { durationMs: 200, writeDestination: false, restoreDestinationValue: null },
        );
        expect(world.getEntities().filter(e => world.getComponent(e, ECText)?.text === 'null').length).toBe(1);
    });

    it('renders translucent file frame, status caption below circuit, and floating function callout', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        visualizer.setFileName('bubble_sort.yasl');
        visualizer.addArray('arr', [5, 2, 8]);

        const fileBounds = visualizer.getFileBounds()!;
        expect(fileBounds).not.toBeNull();
        expect(world.getEntities().some(e => world.getComponent(e, ECText)?.text === 'bubble_sort.yasl')).toBe(true);

        const frameRect = world.getEntities()
            .map(e => world.getComponent(e, ECRectangle))
            .find(r => r && r.fillAlpha < 1);
        expect(frameRect).toBeDefined();
        expect(frameRect!.fillAlpha).toBeGreaterThan(0);
        expect(frameRect!.fillAlpha).toBeLessThan(1);

        visualizer.setOperationStatus('Call swap(arr, 0, 1)');
        const statusEntity = world.getEntities().find(e => world.getComponent(e, ECText)?.text === 'Call swap(arr, 0, 1)')!;
        expect(statusEntity).toBeDefined();
        const statusMove = world.getComponent(statusEntity, ECMoveTo)!;
        expect(statusMove.finalPos.y).toBeGreaterThan(fileBounds.y + fileBounds.height * 0.5);

        visualizer.showFunctionCallout(
            { name: 'arr', path: [0] },
            {
                title: 'fn swap(arr, 0, 1)',
                lines: ['let tmp = arr[i]', 'arr[i] = arr[j]', 'arr[j] = tmp'],
                activeLineOffset: 0,
            },
        );
        const calloutEntity = world.getEntities().find(e => world.entityHas(e, ECFloatingCallout))!;
        expect(calloutEntity).toBeDefined();
        expect(world.getComponent(calloutEntity, ECFloatingCallout)?.title).toBe('fn swap(arr, 0, 1)');
    });
});
