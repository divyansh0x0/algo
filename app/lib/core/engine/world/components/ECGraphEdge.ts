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
    ) {}
}
