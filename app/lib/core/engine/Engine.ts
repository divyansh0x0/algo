import type { World } from "./world/World";

const MAX_DT_MS = 50;

export class Engine {
    private frame_id: number | null = null;
    private world: World | null = null;
    private is_running = false;

    attachScene(scene: World): void {
        this.world = scene;
    }

    detachScene(scene: World): void {
        if (this.world === scene) {
            this.world = null;
        }
    }

    start(): void {
        if (this.is_running || !this.world) {
            return;
        }
        this.is_running = true;

        const now = performance.now();
        this.loop(now, now);
    }

    stop(): void {
        this.is_running = false;
        if (this.frame_id !== null) {
            cancelAnimationFrame(this.frame_id);
            this.frame_id = null;
        }
    }

    private loop(t1: number, t2: number): void {
        if (!this.is_running || !this.world) {
            return;
        }

        const dt_ms = Math.min(Math.max(0, t2 - t1), MAX_DT_MS);
        this.world.update(dt_ms);
        this.frame_id = requestAnimationFrame((t) => this.loop(t2, t));
    }
}
