import { type EasingFunction, Easings } from "../../utils/Easing";
import type { EntityComponent } from "./EntityComponent";

export class ECOpacity implements EntityComponent {
    constructor(public alpha: number = 1) {}
}

export class ECOpacityTransition implements EntityComponent {
    public elapsedTimeMs = 0;

    constructor(
        public startAlpha: number,
        public endAlpha: number,
        public durationMs: number = 220,
        public delayMs: number = 0,
        public removeEntityOnEnd: boolean = false,
        public easing: EasingFunction = Easings.easeInOutCubic,
    ) {}
}
