import { Easings, lerp, Vector2D } from "../../utils";
import type { EntityResource } from "./EntityResource";

export interface CameraPanState {
    start: Vector2D;
    end: Vector2D;
    elapsedTimeMs: number;
    durationMs: number;
}

export class ERCamera implements EntityResource {
    position = new Vector2D(0, 0);
    private _scale = 1;
    private panState: CameraPanState | null = null;

    constructor(private ctx: CanvasRenderingContext2D) {}

    get scale(): number {
        return this._scale;
    }

    get isPanning(): boolean {
        return this.panState !== null;
    }

    setScale(newScale: number, pivot: Vector2D): void {
        const initialPivot = this.getWorldCoordinate(pivot);
        this._scale = newScale;
        const finalPivot = this.getWorldCoordinate(pivot);
        this.position.x -= finalPivot.x - initialPivot.x;
        this.position.y -= finalPivot.y - initialPivot.y;
    }

    getWorldCoordinate(point: Vector2D): Vector2D {
        const viewportCenterX = this.ctx.canvas.width / 2;
        const viewportCenterY = this.ctx.canvas.height / 2;

        return new Vector2D(
            this.position.x + (point.x - viewportCenterX) / this.scale,
            this.position.y - (point.y - viewportCenterY) / this.scale,
        );
    }

    /**
     * Smoothly pans the camera so world point (worldX, worldY) sits at viewport center.
     * Note: ESRender applies translate(-camera.x, +camera.y), so camera.y = -worldY.
     * Returns the pan duration in ms (0 if the camera is already in place).
     */
    focusOn(worldX: number, worldY: number, durationMs?: number): number {
        const targetX = worldX;
        const targetY = -worldY;
        const dx = targetX - this.position.x;
        const dy = targetY - this.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
            this.panState = null;
            return 0;
        }

        const resolvedDuration = durationMs ?? Math.max(180, Math.min(420, Math.round(dist * 1.1)));
        this.panState = {
            start: this.position.copy(),
            end: new Vector2D(targetX, targetY),
            elapsedTimeMs: 0,
            durationMs: resolvedDuration,
        };
        return resolvedDuration;
    }

    cancelPan(): void {
        this.panState = null;
    }

    updatePan(dt_ms: number): void {
        if (!this.panState) return;
        this.panState.elapsedTimeMs += dt_ms;
        const t = Math.min(1, this.panState.elapsedTimeMs / Math.max(1, this.panState.durationMs));
        if (t >= 1) {
            this.position.set(this.panState.end.x, this.panState.end.y);
            this.panState = null;
            return;
        }
        const nx = lerp(this.panState.start.x, this.panState.end.x, t, Easings.easeInOutCubic);
        const ny = lerp(this.panState.start.y, this.panState.end.y, t, Easings.easeInOutCubic);
        this.position.set(nx, ny);
    }
}
