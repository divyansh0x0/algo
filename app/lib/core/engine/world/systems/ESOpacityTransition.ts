import { lerp } from "../../utils";
import { ECOpacity, ECOpacityTransition } from "../components/ECOpacity";
import type { Entity } from "../Entity";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class ESOpacityTransition implements EntitySystem {
    start(): boolean {
        return true;
    }

    update(dt_ms: number, world: World): void {
        const toRemove: Entity[] = [];
        for (const entity of world.getEntities()) {
            const trans = world.getComponent(entity, ECOpacityTransition);
            if (!trans) continue;

            let opacity = world.getComponent(entity, ECOpacity);
            if (!opacity) {
                opacity = new ECOpacity(trans.startAlpha);
                world.addComponent(entity, opacity);
            }

            if (trans.delayMs > 0) {
                trans.delayMs -= dt_ms;
                if (trans.delayMs > 0) {
                    opacity.alpha = trans.startAlpha;
                    continue;
                }
                const overflow = -trans.delayMs;
                trans.delayMs = 0;
                trans.elapsedTimeMs += overflow;
            } else {
                trans.elapsedTimeMs += dt_ms;
            }

            const t = Math.min(trans.elapsedTimeMs / Math.max(1, trans.durationMs), 1);
            if (t >= 1) {
                opacity.alpha = trans.endAlpha;
                world.removeComponent(entity, ECOpacityTransition);
                if (trans.removeEntityOnEnd) {
                    toRemove.push(entity);
                }
                continue;
            }

            opacity.alpha = lerp(trans.startAlpha, trans.endAlpha, t, trans.easing);
        }

        if (toRemove.length > 0) {
            world.deleteEntities(...toRemove);
        }
    }

    end(): void {
    }
}
