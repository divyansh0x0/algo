import type { EntityComponent } from "./EntityComponent";

export class ECZOrder implements EntityComponent {
    constructor(public z: number = 100) {}
}
