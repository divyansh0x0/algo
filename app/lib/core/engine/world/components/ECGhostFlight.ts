import type { EntityComponent } from "./EntityComponent";

export class ECGhostFlight implements EntityComponent {
    constructor(public onComplete?: () => void) {}
}
