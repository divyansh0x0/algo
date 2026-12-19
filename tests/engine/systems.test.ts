import { afterEach, describe, expect, it, vi } from 'vitest';
import { Engine } from '../../app/lib/core/engine/Engine';
import { Color, Easings, Vector2D } from '../../app/lib/core/engine/utils';
import {
    ECAxisAlignedBoundingBox,
    ECBackgroundColor,
    ECColorTransition,
    ECColorTransitionType,
    ECPosition,
    ECStackLayout,
    ECStackLayoutDirection,
    ECVelocity,
} from '../../app/lib/core/engine/world/components';
import { ECMoveTo } from '../../app/lib/core/engine/world/components/ECMoveTo';
import {
    ESMoveTo,
    ESStackLayout,
    KinematicsSystem,
    TransitionSystem,
} from '../../app/lib/core/engine/world/systems';
import { World } from '../../app/lib/core/engine/world/World';

describe('ECS systems and Engine', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('snaps position to finalPos and removes ECMoveTo when finished', () => {
        const world = new World();
        world.addSystem(new ESMoveTo());
        const entity = world.createEntity();
        world.addComponent(entity, new ECPosition(0, 0));
        world.addComponent(entity, new ECMoveTo(new Vector2D(0, 0), new Vector2D(100, 50), 200, Easings.easeInQuad));

        world.update(100);
        const midPos = world.getComponent(entity, ECPosition)!;
        expect(midPos.x).toBeCloseTo(25, 2);
        expect(midPos.y).toBeCloseTo(12.5, 2);

        world.update(200);
        const endPos = world.getComponent(entity, ECPosition)!;
        expect(endPos.x).toBe(100);
        expect(endPos.y).toBe(50);
        expect(world.entityHas(entity, ECMoveTo)).toBe(false);
    });

    it('animates both horizontal and vertical ECStackLayout and overwrites running moves on swap', () => {
        const world = new World();
        world.addSystem(new ESStackLayout());

        const hLayoutEntity = world.createEntity();
        const hLayout = new ECStackLayout('h', ECStackLayoutDirection.Horizontal, 10);
        const a = world.createEntity();
        const b = world.createEntity();
        world.addComponent(a, new ECPosition(0, 0)).addComponent(a, new ECAxisAlignedBoundingBox(50, 50));
        world.addComponent(b, new ECPosition(0, 0)).addComponent(b, new ECAxisAlignedBoundingBox(50, 50));
        hLayout.add(a);
        hLayout.add(b);
        world.addComponent(hLayoutEntity, new ECPosition(0, 0)).addComponent(hLayoutEntity, hLayout);

        world.update(0);
        expect(world.getComponent(a, ECMoveTo)?.finalPos.x).toBe(-55);
        expect(world.getComponent(b, ECMoveTo)?.finalPos.x).toBe(55);

        hLayout.swap(0, 1);
        world.update(0);
        expect(world.getComponent(a, ECMoveTo)?.finalPos.x).toBe(55);
        expect(world.getComponent(b, ECMoveTo)?.finalPos.x).toBe(-55);

        const vLayoutEntity = world.createEntity();
        const vLayout = new ECStackLayout('v', ECStackLayoutDirection.Vertical, 10);
        const c = world.createEntity();
        const d = world.createEntity();
        world.addComponent(c, new ECPosition(0, 0)).addComponent(c, new ECAxisAlignedBoundingBox(50, 50));
        world.addComponent(d, new ECPosition(0, 0)).addComponent(d, new ECAxisAlignedBoundingBox(50, 50));
        vLayout.add(c);
        vLayout.add(d);
        world.addComponent(vLayoutEntity, new ECPosition(0, 0)).addComponent(vLayoutEntity, vLayout);

        world.update(0);
        expect(world.getComponent(c, ECMoveTo)?.finalPos.y).toBe(-55);
        expect(world.getComponent(d, ECMoveTo)?.finalPos.y).toBe(55);
    });

    it('updates colors in TransitionSystem and removes completed transitions', () => {
        const world = new World();
        const system = new TransitionSystem();
        world.addSystem(system);
        const entity = world.createEntity();
        world.addComponent(entity, new ECBackgroundColor(new Color(0, 0, 0, 1)));
        world.addComponent(
            entity,
            new ECColorTransition(new Color(0, 0, 0, 1), new Color(200, 100, 50, 1), 100, ECColorTransitionType.Fill),
        );

        world.update(50);
        expect(world.getComponent(entity, ECBackgroundColor)?.value.r).toBe(100);
        expect(world.entityHas(entity, ECColorTransition)).toBe(true);

        world.update(100);
        expect(world.getComponent(entity, ECBackgroundColor)?.value.r).toBe(200);
        expect(world.entityHas(entity, ECColorTransition)).toBe(false);
        expect(() => system.end()).not.toThrow();
    });

    it('integrates position from velocity in KinematicsSystem', () => {
        const world = new World();
        world.addSystem(new KinematicsSystem());
        const entity = world.createEntity();
        world.addComponent(entity, new ECPosition(10, 20));
        world.addComponent(entity, new ECVelocity(2, -3));

        world.update(5);
        const pos = world.getComponent(entity, ECPosition)!;
        expect(pos.x).toBe(20);
        expect(pos.y).toBe(5);
    });

    it('clamps dt_ms to 50ms and detaches matching scenes in Engine', () => {
        let rafCallback: ((t: number) => void) | null = null;
        vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => {
            rafCallback = cb;
            return 1;
        });
        vi.stubGlobal('cancelAnimationFrame', vi.fn());
        vi.spyOn(performance, 'now').mockReturnValue(0);

        const world = new World();
        const updateSpy = vi.spyOn(world, 'update');
        const engine = new Engine();
        engine.attachScene(world);
        engine.start();

        expect(updateSpy).toHaveBeenCalledWith(0);
        // Simulate a 2000ms tab-switch jump.
        rafCallback?.(2000);
        expect(updateSpy).toHaveBeenLastCalledWith(50);

        // Detaching a different world keeps current world attached; detaching matching world clears it.
        const otherWorld = new World();
        engine.detachScene(otherWorld);
        rafCallback?.(2020);
        expect(updateSpy).toHaveBeenCalledTimes(3);

        engine.detachScene(world);
        const callsBeforeStop = updateSpy.mock.calls.length;
        rafCallback?.(2040);
        expect(updateSpy).toHaveBeenCalledTimes(callsBeforeStop);
        engine.stop();
    });
});
