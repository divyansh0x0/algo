import { ECGhostFlight } from "../components/ECGhostFlight";
import { ECMoveTo } from "../components/ECMoveTo";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class ESGhostFlight implements EntitySystem {
    start(): boolean {
        return true;
    }

    update(_dt_ms: number, world: World): void {
        const finished = [];
        for (const entity of world.getEntities()) {
            const ghost = world.getComponent(entity, ECGhostFlight);
            if (!ghost) continue;
            if (!world.entityHas(entity, ECMoveTo)) {
                finished.push({ entity, onComplete: ghost.onComplete });
            }
        }

        for (const item of finished) {
            world.deleteEntity(item.entity);
            item.onComplete?.();
        }
    }

    end(): void {
    }
}
