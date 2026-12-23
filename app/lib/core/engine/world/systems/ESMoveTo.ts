import { lerp } from "../../utils";
import { ECPosition } from "../components";
import { ECMoveTo } from "../components/ECMoveTo";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class ESMoveTo implements EntitySystem {
    end(): void {
    }

    start(): boolean {
        return true;
    }

    update(dt_ms: number, world: World): void {
        for (const entity of world.getEntities()) {
            const moveTo = world.getComponent(entity, ECMoveTo);
            const pos = world.getComponent(entity, ECPosition);
            if (!moveTo || !pos) continue;

            if (moveTo.delayMs > 0) {
                moveTo.delayMs -= dt_ms;
                if (moveTo.delayMs > 0) {
                    continue;
                }
                const overflow = -moveTo.delayMs;
                moveTo.delayMs = 0;
                moveTo.elapsedTimeMs += overflow;
            } else {
                moveTo.elapsedTimeMs += dt_ms;
            }

            const t = Math.min(moveTo.elapsedTimeMs / Math.max(1, moveTo.durationMs), 1);
            if (t >= 1) {
                pos.set(moveTo.finalPos.x, moveTo.finalPos.y);
                world.removeComponent(entity, ECMoveTo);
                continue;
            }

            const newX = lerp(moveTo.initialPos.x, moveTo.finalPos.x, t, moveTo.easingFunction);
            const newY = lerp(moveTo.initialPos.y, moveTo.finalPos.y, t, moveTo.easingFunction);
            pos.set(newX, newY);
        }
    }
}
