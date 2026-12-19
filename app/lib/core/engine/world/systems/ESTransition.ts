import type { Color } from "../../utils/Color";
import { lerpColor } from "../../utils/Lerp";
import { ECBackgroundColor, ECBorderColor, ECTextColor } from "../components/ECColor";
import { ECColorTransition, ECColorTransitionType } from "../components/ECTransition";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class TransitionSystem implements EntitySystem {
    start(): boolean {
        return true;
    }

    update(dt: number, world: World): void {
        for (const entity of world.getEntities()) {
            const transition = world.getComponent(entity, ECColorTransition);
            if (!transition) continue;

            let colorComponent: Color | undefined;
            switch (transition.target) {
                case ECColorTransitionType.Fill:
                    colorComponent = world.getComponent(entity, ECBackgroundColor)?.value;
                    break;
                case ECColorTransitionType.Border:
                    colorComponent = world.getComponent(entity, ECBorderColor)?.value;
                    break;
                case ECColorTransitionType.Text:
                    colorComponent = world.getComponent(entity, ECTextColor)?.value;
                    break;
            }
            if (!colorComponent) continue;

            transition.elapsedTimeMs += dt;
            const t = Math.min(transition.elapsedTimeMs / transition.durationMs, 1);
            const easedT = transition.easing(t);
            lerpColor(colorComponent, transition.startColor, transition.endColor, easedT);

            if (t >= 1) {
                world.removeComponent(entity, ECColorTransition);
            }
        }
    }

    end(): void {
    }
}
