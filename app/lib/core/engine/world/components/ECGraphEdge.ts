import { Easings, type EasingFunction } from "../../utils/Easing";
import type { Entity } from "../Entity";
import type { EntityComponent } from "./EntityComponent";

export class ECGraphEdge implements EntityComponent {
    constructor(
        public fromEntity: Entity,
        public toEntity: Entity,
        public directed: boolean = false,
        public weight?: number,
        public highlighted: boolean = false,
        public operationLabel: string = "",
        public lineWidth: number = 1.5,
        public highlightProgress: number = 1,
        public highlightFromStart: boolean = true,
    ) {}
}

export class ECGraphEdgeHighlightTransition implements EntityComponent {
    elapsedTimeMs = 0;

    constructor(
        public durationMs: number = 420,
        public delayMs: number = 0,
        public easing: EasingFunction = Easings.easeInOutCubic,
        public onComplete?: () => void,
        public reverse: boolean = false,
    ) {}
}
