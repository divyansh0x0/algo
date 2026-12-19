import { describe, expect, it, vi } from 'vitest';
import { ECPosition, ECVelocity } from '../../app/lib/core/engine/world/components';
import type { EntityResource } from '../../app/lib/core/engine/world/resources/EntityResource';
import type { EntitySystem } from '../../app/lib/core/engine/world/systems/EntitySystem';
import { World } from '../../app/lib/core/engine/world/World';

class MockResource implements EntityResource {
    constructor(public value: number) {}
}

describe('World', () => {
    it('creates entities, attaches components, and handles double deletes safely', () => {
        const world = new World();
        const a = world.createEntity();
        const b = world.createEntity();
        const c = world.createEntity();

        world.addComponent(a, new ECPosition(1, 2));
        world.addComponent(b, new ECPosition(3, 4));
        world.addComponent(c, new ECPosition(5, 6));
        world.addComponent(b, new ECVelocity(7, 8));

        world.deleteEntity(b);
        expect(world.entityHas(b, ECPosition)).toBe(false);
        expect(world.entityHas(b, ECVelocity)).toBe(false);
        expect(world.getEntities().length).toBe(2);

        // Deleting an already-deleted entity must not corrupt live entities.
        world.deleteEntity(b);
        expect(world.getEntities().length).toBe(2);
        expect(world.getComponent(a, ECPosition)?.x).toBe(1);
        expect(world.getComponent(c, ECPosition)?.x).toBe(5);
    });

    it('keeps resources separate from clearAllEntities and clears them in clearAll', () => {
        const world = new World();
        world.addResource(new MockResource(42));
        const e = world.createEntity();
        world.addComponent(e, new ECPosition(1, 2));

        world.clearAllEntities();
        expect(world.getEntities().length).toBe(0);
        expect(world.getComponent(e, ECPosition)).toBeUndefined();
        expect(world.getResource(MockResource)?.value).toBe(42);

        world.clearAll();
        expect(world.getResource(MockResource)).toBeUndefined();
    });

    it('registers each system once and calls start only when newly added', () => {
        const world = new World();
        const start = vi.fn(() => true);
        const update = vi.fn();
        const system: EntitySystem = { start, update, end: vi.fn() };

        world.addSystem(system);
        world.addSystem(system);
        expect(start).toHaveBeenCalledTimes(1);

        world.update(16);
        expect(update).toHaveBeenCalledTimes(1);
        expect(update).toHaveBeenCalledWith(16, world);
    });
});
