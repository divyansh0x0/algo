import type { ThemeStyle } from "../../theme/ThemeStyle";
import type { Entity } from "../Entity";
import type { EntityComponent } from "./EntityComponent";

export type ArrowRole = "read" | "write" | "index";

export class ECBezierArrow implements EntityComponent {
    constructor(
        public fromEntity: Entity,
        public toEntity: Entity,
        public themeKey: keyof ThemeStyle = "primary",
        public lineWidth: number = 1.5,
        public role: ArrowRole = "read",
        public label?: string,
    ) {}
}
