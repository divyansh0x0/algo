import type { Color } from "../../utils/Color";
import { lerpColor } from "../../utils/Lerp";
import { ECBackgroundColor, ECBorderColor, ECTextColor } from "../components/ECColor";
import { ECGraphEdge, ECGraphEdgeHighlightTransition } from "../components/ECGraphEdge";
import { ECColorTransition, ECColorTransitionType } from "../components/ECTransition";
import type { World } from "../World";
import type { EntitySystem } from "./EntitySystem";

export class TransitionSystem implements EntitySystem {
    start(): boolean {
        return true;
    }

    update(dt: number, world: World): void {
        for (const entity of world.getEntities()) {
            const edgeTransition = world.getComponent(entity, ECGraphEdgeHighlightTransition);
            if (edgeTransition) {
                const edge = world.getComponent(entity, ECGraphEdge);
                if (!edge) {
                    world.removeComponent(entity, ECGraphEdgeHighlightTransition);
                } else if (edgeTransition.delayMs > 0) {
                    edgeTransition.delayMs = Math.max(0, edgeTransition.delayMs - dt);
                } else {
                    edgeTransition.elapsedTimeMs += dt;
                    const t = Math.min(edgeTransition.elapsedTimeMs / Math.max(1, edgeTransition.durationMs), 1);
                    const eased = edgeTransition.easing(t);
                    edge.highlightProgress = edgeTransition.reverse ? 1 - eased : eased;
                    if (t >= 1) {
                        edge.highlightProgress = edgeTransition.reverse ? 0 : 1;
                        if (edgeTransition.reverse) {
                            edge.highlighted = false;
                            edge.operationLabel = "";
                        }
                        const onComplete = edgeTransition.onComplete;
                        world.removeComponent(entity, ECGraphEdgeHighlightTransition);
                        onComplete?.();
                    }
                }
            }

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
