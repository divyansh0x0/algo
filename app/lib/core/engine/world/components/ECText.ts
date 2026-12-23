import type { EntityComponent } from "./EntityComponent";

export const DEFAULT_CANVAS_FONT_FAMILY = '"JetBrains Mono", monospace';

export class ECText implements EntityComponent {
    constructor(
        public text: string,
        public fontSize: number = 20,
        public fontFamily: string = DEFAULT_CANVAS_FONT_FAMILY,
        public relX: number = 0,
        public relY: number = 0,
        public textAlign: CanvasTextAlign = "center",
    ) {
    }
}
