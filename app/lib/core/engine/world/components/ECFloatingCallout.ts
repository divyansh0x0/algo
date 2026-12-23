import type { Entity } from "../Entity";
import type { EntityComponent } from "./EntityComponent";

export class ECFloatingCallout implements EntityComponent {
    constructor(
        public title: string,
        public lines: string[],
        public activeLineOffset: number,
        public targetEntity: Entity,
        public width: number = 220,
        public lineHeight: number = 16,
    ) {}

    get height(): number {
        const bodyLines = Math.max(1, this.lines.length);
        return 26 + bodyLines * this.lineHeight + 10;
    }
}
