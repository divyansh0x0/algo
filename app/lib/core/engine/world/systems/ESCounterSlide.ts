import { ECCounterSlide } from "../components/ECCounterSlide";
import { ECText } from "../components/ECText";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class ESCounterSlide implements EntitySystem {
    start(): boolean {
        return true;
    }

    update(dt_ms: number, world: World): void {
        for (const entity of [...world.getEntities()]) {
            const slide = world.getComponent(entity, ECCounterSlide);
            if (!slide) continue;

            if (slide.delayMs > 0) {
                slide.delayMs -= dt_ms;
                if (slide.delayMs > 0) continue;
                const overflow = -slide.delayMs;
                slide.delayMs = 0;
                slide.elapsedTimeMs += overflow;
            } else {
                slide.elapsedTimeMs += dt_ms;
            }
            if (slide.elapsedTimeMs >= slide.durationMs) {
                const finalText = slide.values[slide.values.length - 1] ?? "";
                const existingText = world.getComponent(entity, ECText);
                if (existingText) {
                    existingText.text = finalText;
                } else {
                    world.addComponent(entity, new ECText(finalText, slide.fontSize, slide.fontFamily));
                }
                world.removeComponent(entity, ECCounterSlide);
            }
        }
    }

    end(): void {
    }
}
