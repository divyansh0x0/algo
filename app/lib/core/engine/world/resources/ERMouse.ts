import { Vector2D } from "../../utils";
import type { EntityResource } from "./EntityResource";
import type { ERCamera } from "./ERCamera";

export class ERMouse implements EntityResource {
    private mousePosition = new Vector2D(0, 0);
    private mousePressed = false;
    private mouseClicked = false;
    private scrollDelta = 0;
    private buttonsConsumed = false;

    private readonly handleMouseUp = (e: MouseEvent) => {
        this.updatePositionFromClient(e.clientX, e.clientY);
        this.mousePressed = false;
    };

    private readonly handleMouseMove = (e: MouseEvent) => {
        this.updatePositionFromClient(e.clientX, e.clientY);
    };

    private readonly handleMouseDown = (e: MouseEvent) => {
        this.updatePositionFromClient(e.clientX, e.clientY);
        this.mousePressed = true;
    };

    private readonly handleClick = (e: MouseEvent) => {
        this.updatePositionFromClient(e.clientX, e.clientY);
        this.mouseClicked = true;
    };

    private readonly handleWheel = (e: WheelEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.scrollDelta = Math.sign(e.deltaY);
    };

    constructor(private ctx: CanvasRenderingContext2D) {
        const canvas = ctx.canvas;
        if (typeof window !== "undefined") {
            window.addEventListener("mouseup", this.handleMouseUp);
            window.addEventListener("mousemove", this.handleMouseMove);
        }
        canvas.addEventListener("mousedown", this.handleMouseDown);
        canvas.addEventListener("click", this.handleClick);
        canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    }

    dispose(): void {
        const canvas = this.ctx.canvas;
        if (typeof window !== "undefined") {
            window.removeEventListener("mouseup", this.handleMouseUp);
            window.removeEventListener("mousemove", this.handleMouseMove);
        }
        canvas.removeEventListener("mousedown", this.handleMouseDown);
        canvas.removeEventListener("click", this.handleClick);
        canvas.removeEventListener("wheel", this.handleWheel);
    }

    private updatePositionFromClient(clientX: number, clientY: number): void {
        const canvas = this.ctx.canvas;
        const rect = canvas.getBoundingClientRect();
        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        this.mousePosition.set((clientX - rect.left) * dpr, (clientY - rect.top) * dpr);
    }

    setCursorType(name: "default" | "move" | "pointer"): void {
        this.ctx.canvas.style.cursor = name;
    }

    isConsumed(): boolean {
        return this.buttonsConsumed;
    }

    consumeButtons(): void {
        this.buttonsConsumed = true;
    }

    getWorldPosition(camera: ERCamera): Vector2D {
        const originX = this.ctx.canvas.width / 2;
        const originY = this.ctx.canvas.height / 2;
        return new Vector2D(
            camera.position.x + (this.mousePosition.x - originX) / camera.scale,
            camera.position.y - (this.mousePosition.y - originY) / camera.scale
        );
    }

    get lastScrollDelta(): number {
        const lastScrollDelta = this.scrollDelta;
        this.scrollDelta = 0;
        return lastScrollDelta;
    }

    get position(): Vector2D {
        return this.mousePosition;
    }

    get clicked(): boolean {
        const wasClicked = this.mouseClicked;
        this.mouseClicked = false;
        return wasClicked;
    }

    get pressed(): boolean {
        return this.mousePressed;
    }

    releaseButtons(): void {
        this.buttonsConsumed = false;
    }
}
