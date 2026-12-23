import { type EasingFunction, Easings } from "../../utils/Easing";
import { DEFAULT_CANVAS_FONT_FAMILY } from "./ECText";
import type { EntityComponent } from "./EntityComponent";

export const MAX_COUNTER_SLIDE_STEPS = 10;

export function buildCounterSlideValues(fromValue: number, toValue: number, maxSteps = MAX_COUNTER_SLIDE_STEPS): string[] {
    const diff = toValue - fromValue;
    if (diff === 0) {
        return [String(toValue)];
    }
    const absDiff = Math.abs(diff);
    const steps = Math.min(Math.max(1, Math.round(maxSteps)), Math.max(1, Math.ceil(absDiff)));
    const values: string[] = [];
    for (let i = 0; i <= steps; i++) {
        if (i === 0) {
            values.push(formatCounterNumber(fromValue));
        } else if (i === steps) {
            values.push(formatCounterNumber(toValue));
        } else {
            const raw = fromValue + (diff * i) / steps;
            const rounded = Number.isInteger(fromValue) && Number.isInteger(toValue) && absDiff >= steps
                ? Math.round(raw)
                : Number(raw.toFixed(2));
            values.push(formatCounterNumber(rounded));
        }
    }
    return values;
}

function formatCounterNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export class ECCounterSlide implements EntityComponent {
    public elapsedTimeMs = 0;

    constructor(
        public values: string[],
        public direction: "increase" | "decrease",
        public cellWidth: number,
        public durationMs: number = 420,
        public fontSize: number = 18,
        public fontFamily: string = DEFAULT_CANVAS_FONT_FAMILY,
        public easing: EasingFunction = Easings.easeInOutCubic,
        public delayMs: number = 0,
    ) {}
}
