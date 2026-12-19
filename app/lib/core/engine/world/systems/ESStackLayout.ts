import { Easings, MathUtils, Vector2D } from "../../utils";
import { ECPosition } from "../components";
import { ECAxisAlignedBoundingBox } from "../components/ECAxisAlignedBoundingBox";
import { ECMoveTo } from "../components/ECMoveTo";
import { ECStackLayout, ECStackLayoutDirection } from "../components/ECStackLayout";
import type { Entity } from "../Entity";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class ESStackLayout implements EntitySystem {
    end(): void {
    }

    start(): boolean {
        return true;
    }

    private moveMemberTo(world: World, member: Entity, oldPos: ECPosition, targetX: number, targetY: number): void {
        if (MathUtils.equateFloats(oldPos.x, targetX) && MathUtils.equateFloats(oldPos.y, targetY)) {
            world.removeComponent(member, ECMoveTo);
            return;
        }
        const target = new Vector2D(targetX, targetY);
        world.addComponent(member, new ECMoveTo(oldPos.copy(), target, 250, Easings.easeInOutSin));
    }

    private layHorizontally(stackLayout: ECStackLayout, layoutCenter: Vector2D, members: Entity[], world: World): void {
        let stackHalfWidth = 0;
        for (const member of members) {
            const aabb = world.getComponent(member, ECAxisAlignedBoundingBox);
            if (!aabb) {
                throw new Error("Axis Aligned Bounding Box must be defined for a member of a stack layout entity.");
            }
            stackHalfWidth += aabb.halfWidth;
        }
        stackHalfWidth += stackLayout.spacing * Math.max(0, members.length - 1) / 2;

        let lastX = layoutCenter.x - stackHalfWidth;
        for (const member of members) {
            const aabb = world.getComponent(member, ECAxisAlignedBoundingBox);
            const oldPos = world.getComponent(member, ECPosition);
            if (!oldPos || !aabb) {
                throw new Error("Position must be defined for a member of a stack layout entity.");
            }

            lastX += aabb.halfWidth;
            this.moveMemberTo(world, member, oldPos, lastX, layoutCenter.y);
            lastX += aabb.halfWidth + stackLayout.spacing;
        }
    }

    private layVertically(stackLayout: ECStackLayout, layoutCenter: Vector2D, members: Entity[], world: World): void {
        let stackHalfHeight = 0;
        for (const member of members) {
            const aabb = world.getComponent(member, ECAxisAlignedBoundingBox);
            if (!aabb) {
                throw new Error("Axis Aligned Bounding Box must be defined for a member of a stack layout entity.");
            }
            stackHalfHeight += aabb.halfHeight;
        }
        stackHalfHeight += stackLayout.spacing * Math.max(0, members.length - 1) / 2;

        let lastY = layoutCenter.y - stackHalfHeight;
        for (const member of members) {
            const aabb = world.getComponent(member, ECAxisAlignedBoundingBox);
            const oldPos = world.getComponent(member, ECPosition);
            if (!oldPos || !aabb) {
                throw new Error("Position must be defined for a member of a stack layout entity.");
            }

            lastY += aabb.halfHeight;
            this.moveMemberTo(world, member, oldPos, layoutCenter.x, lastY);
            lastY += aabb.halfHeight + stackLayout.spacing;
        }
    }

    update(_: number, world: World): void {
        for (const entity of world.getEntities()) {
            const stackLayout = world.getComponent(entity, ECStackLayout);
            const layoutCenter = world.getComponent(entity, ECPosition);
            if (!stackLayout || !layoutCenter) continue;
            if (!stackLayout.isDirty) continue;

            const members = stackLayout.getMembers();
            if (stackLayout.direction === ECStackLayoutDirection.Horizontal) {
                this.layHorizontally(stackLayout, layoutCenter, members, world);
            } else {
                this.layVertically(stackLayout, layoutCenter, members, world);
            }

            stackLayout.isDirty = false;
        }
    }
}
