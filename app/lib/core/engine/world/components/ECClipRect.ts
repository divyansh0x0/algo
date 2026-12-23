import type { EntityComponent } from "./EntityComponent";

export class ECClipRect implements EntityComponent {
    constructor(
        public width: number,
        public height: number,
        public radius: number = 0,
    ) {}
}
