import { ThemeManager, type ThemeStyle } from "../../theme";
import type { Color } from "../../utils";
import { Vector2D } from "../../utils";
import {
    ECBackgroundColor,
    ECBorderColor,
    ECCircle,
    ECDrawableStyle,
    ECPosition,
    ECRectangle,
    ECText,
    ECTextColor
} from "../components";
import type { Entity } from "../Entity";
import { ERCamera } from "../resources";
import type { ComponentClass, World } from "../World";
import type { EntitySystem } from "./EntitySystem";

type Renderer = (entity: Entity, pos: Vector2D, world: World) => void;

export interface ESRenderOptions {
    cellSize?: number;
    showGrid?: boolean;
    showDebugHud?: boolean;
}

export class ESRender implements EntitySystem {
    private readonly cellSize: number;
    private showGrid: boolean;
    private showDebugHud: boolean;

    private renderers = new Map<ComponentClass, Renderer>([
        [ECRectangle, this.renderRectangle.bind(this)],
        [ECCircle, this.renderCircle.bind(this)],
        [ECText, this.renderText.bind(this)]
    ]);
    private fpsTracker = {
        fps: 0,
        frameCount: 0,
        timePassed: 0,
    };

    constructor(private ctx: CanvasRenderingContext2D, options: ESRenderOptions = {}) {
        this.cellSize = options.cellSize ?? 30;
        this.showGrid = options.showGrid ?? true;
        this.showDebugHud = options.showDebugHud ?? false;
    }

    setOptions(options: Partial<Pick<ESRenderOptions, "showGrid" | "showDebugHud">>): void {
        if (options.showGrid !== undefined) {
            this.showGrid = options.showGrid;
        }
        if (options.showDebugHud !== undefined) {
            this.showDebugHud = options.showDebugHud;
        }
    }

    start(): boolean {
        return true;
    }

    update(dt_ms: number, world: World): void {
        this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

        const camera = world.getResource(ERCamera);
        if (!camera) {
            return;
        }

        const dpr = this.getDevicePixelRatio();
        const originX = this.ctx.canvas.width / 2;
        const originY = this.ctx.canvas.height / 2;

        this.ctx.save();
        this.ctx.translate(originX, originY);
        this.ctx.scale(camera.scale * dpr, camera.scale * dpr);
        this.ctx.translate(-camera.position.x, camera.position.y);

        if (this.showGrid) {
            this.renderGrids(camera, this.ctx.canvas.width / dpr, this.ctx.canvas.height / dpr);
        }

        const renderPos = new Vector2D(0, 0);
        for (const entity of world.getEntities()) {
            const pos = world.getComponent(entity, ECPosition);
            if (!pos) continue;

            renderPos.set(pos.x, pos.y);

            for (const [component, renderer] of this.renderers) {
                if (world.entityHas(entity, component)) {
                    renderer(entity, renderPos, world);
                }
            }
        }
        this.ctx.restore();

        if (this.showDebugHud) {
            this.renderInfo(world, dpr);
            this.updateFps(dt_ms);
        }
    }

    end(): void {
    }

    private getDevicePixelRatio(): number {
        if (typeof window === "undefined") return 1;
        return window.devicePixelRatio || 1;
    }

    private renderRectangle(entity: Entity, pos: Vector2D, world: World): void {
        const rect = world.getComponent(entity, ECRectangle)!;
        const x = -rect.width * 0.5;
        const y = -rect.height * 0.5;

        this.ctx.save();
        this.ctx.translate(pos.x, pos.y);

        if (rect.drawStyle === ECDrawableStyle.Fill || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
            const bg = world.getComponent(entity, ECBackgroundColor);
            this.applyFillColor(bg?.value, bg?.themeKey ?? "surface");
            this.ctx.fillRect(x, y, rect.width, rect.height);
        }

        if (rect.drawStyle === ECDrawableStyle.Stroke || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
            const border = world.getComponent(entity, ECBorderColor);
            this.applyStrokeColor(border?.value, border?.themeKey ?? "border");
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(x, y, rect.width, rect.height);
        }

        this.ctx.restore();
    }

    private renderCircle(entity: Entity, pos: Vector2D, world: World): void {
        const circle = world.getComponent(entity, ECCircle)!;

        this.ctx.beginPath();
        this.ctx.arc(pos.x, pos.y, circle.radius, 0, 2 * Math.PI);
        this.ctx.closePath();

        if (circle.drawStyle === ECDrawableStyle.Fill || circle.drawStyle === ECDrawableStyle.FillAndStroke) {
            const bg = world.getComponent(entity, ECBackgroundColor);
            this.applyFillColor(bg?.value, bg?.themeKey ?? "surface");
            this.ctx.fill();
        }

        if (circle.drawStyle === ECDrawableStyle.Stroke || circle.drawStyle === ECDrawableStyle.FillAndStroke) {
            const border = world.getComponent(entity, ECBorderColor);
            this.applyStrokeColor(border?.value, border?.themeKey ?? "border");
            this.ctx.lineWidth = 1;
            this.ctx.stroke();
        }
    }

    private renderText(entity: Entity, pos: Vector2D, world: World): void {
        const text = world.getComponent(entity, ECText)!;
        const color = world.getComponent(entity, ECTextColor);

        this.ctx.save();
        this.applyFillColor(color?.value, color?.themeKey ?? "textPrimary");
        this.ctx.font = `${text.fontSize}px ${text.fontFamily}`;
        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";

        this.ctx.translate(pos.x, pos.y);
        this.ctx.fillText(text.text, text.relX, text.relY);
        this.ctx.restore();
    }

    private applyStrokeColor<K extends keyof ThemeStyle>(color: Color | undefined, defaultColor: K): void {
        this.ctx.strokeStyle = color?.hex ?? ThemeManager.color(defaultColor).hex;
    }

    private applyFillColor<K extends keyof ThemeStyle>(color: Color | undefined, defaultColor: K): void {
        this.ctx.fillStyle = color?.hex ?? ThemeManager.color(defaultColor).hex;
    }

    private renderGrids(camera: ERCamera, width: number, height: number): void {
        this.ctx.save();
        const cellSize = this.cellSize;
        const halfRows = Math.floor(height / 2 / camera.scale / cellSize) + 1;
        const halfColumns = Math.floor(width / 2 / camera.scale / cellSize) + 1;
        const halfGridWidth = halfColumns * cellSize;
        const halfGridHeight = halfRows * cellSize;
        const gridStartX = -camera.position.x % cellSize;
        const gridStartY = camera.position.y % cellSize;

        this.ctx.strokeStyle = ThemeManager.color("grid").hex;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();

        for (let i = -halfColumns; i <= halfColumns; i++) {
            const x = gridStartX + cellSize * i + camera.position.x;
            this.ctx.moveTo(x, -halfGridHeight - camera.position.y);
            this.ctx.lineTo(x, halfGridHeight - camera.position.y);
        }

        for (let i = -halfRows; i <= halfRows; i++) {
            const y = gridStartY + cellSize * i - camera.position.y;
            this.ctx.moveTo(-halfGridWidth + camera.position.x, y);
            this.ctx.lineTo(halfGridWidth + camera.position.x, y);
        }

        this.ctx.closePath();
        this.ctx.stroke();
        this.ctx.restore();
    }

    private renderInfo(world: World, dpr: number): void {
        const camera = world.getResource(ERCamera);
        const x = 8;
        let y = 8;

        this.ctx.save();
        this.ctx.scale(dpr, dpr);
        this.ctx.fillStyle = ThemeManager.color("textSecondary").hex;
        this.ctx.textAlign = "start";
        this.ctx.textBaseline = "top";
        this.ctx.font = '13px "JetBrains Mono", monospace';
        if (camera) {
            this.ctx.fillText(`Camera: ${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}`, x, y);
            y += 18;
        }
        this.ctx.fillText(`FPS: ${this.fpsTracker.fps.toFixed(1)}`, x, y);
        this.ctx.restore();
    }

    private updateFps(dt_ms: number): void {
        this.fpsTracker.frameCount += 1;
        this.fpsTracker.timePassed += dt_ms;
        if (this.fpsTracker.timePassed >= 1000) {
            this.fpsTracker.fps = (this.fpsTracker.frameCount * 1000) / this.fpsTracker.timePassed;
            this.fpsTracker.timePassed = 0;
            this.fpsTracker.frameCount = 0;
        }
    }
}
