import { ThemeManager, type ThemeStyle } from "../../theme";
import type { Color } from "../../utils";
import { Vector2D } from "../../utils";
import {
    ECAxisAlignedBoundingBox,
    ECBackgroundColor,
    ECBezierArrow,
    ECBorderColor,
    ECCircle,
    ECClipRect,
    ECCounterSlide,
    ECDrawableStyle,
    ECGraphEdge,
    ECOpacity,
    ECPosition,
    ECRectangle,
    ECText,
    ECTextColor,
    ECZOrder,
} from "../components";
import type { Entity } from "../Entity";
import { ERCamera } from "../resources";
import type { ComponentClass, World } from "../World";
import { routeOrthogonalArrows, type ArrowRouteRequest, type BoxBounds, type RoutedArrow } from "./orthogonalRouter";
import type { EntitySystem } from "./EntitySystem";

type Renderer = (entity: Entity, pos: Vector2D, world: World) => void;

interface SideAnchor {
    x: number;
    y: number;
    nx: number;
    ny: number;
}

export interface ESRenderOptions {
    cellSize?: number;
    showGrid?: boolean;
    showDebugHud?: boolean;
}

function getBoxSideAnchors(pos: ECPosition, aabb: ECAxisAlignedBoundingBox): SideAnchor[] {
    return [
        { x: pos.x + aabb.halfWidth, y: pos.y, nx: 1, ny: 0 },
        { x: pos.x - aabb.halfWidth, y: pos.y, nx: -1, ny: 0 },
        { x: pos.x, y: pos.y + aabb.halfHeight, nx: 0, ny: 1 },
        { x: pos.x, y: pos.y - aabb.halfHeight, nx: 0, ny: -1 },
    ];
}

export function computeClosestSidePair(
    posA: ECPosition,
    aabbA: ECAxisAlignedBoundingBox,
    posB: ECPosition,
    aabbB: ECAxisAlignedBoundingBox,
): { from: SideAnchor; to: SideAnchor; distance: number } {
    const sidesA = getBoxSideAnchors(posA, aabbA);
    const sidesB = getBoxSideAnchors(posB, aabbB);

    let bestFrom = sidesA[0]!;
    let bestTo = sidesB[0]!;
    let bestDistSq = Infinity;

    for (const a of sidesA) {
        for (const b of sidesB) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                bestFrom = a;
                bestTo = b;
            }
        }
    }

    return { from: bestFrom, to: bestTo, distance: Math.sqrt(bestDistSq) };
}

export class ESRender implements EntitySystem {
    private readonly cellSize: number;
    private showGrid: boolean;
    private showDebugHud: boolean;
    private sortedEntities: Entity[] = [];
    private renderPos = new Vector2D(0, 0);

    private renderers = new Map<ComponentClass, Renderer>([
        [ECRectangle, this.renderRectangle.bind(this)],
        [ECCircle, this.renderCircle.bind(this)],
        [ECCounterSlide, this.renderCounterSlide.bind(this)],
        [ECText, this.renderText.bind(this)],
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

        const entities = world.getEntities();
        this.sortedEntities.length = entities.length;
        for (let i = 0; i < entities.length; i++) {
            this.sortedEntities[i] = entities[i]!;
        }
        this.sortedEntities.sort((a, b) => {
            const za = world.getComponent(a, ECZOrder)?.z ?? 100;
            const zb = world.getComponent(b, ECZOrder)?.z ?? 100;
            return za - zb;
        });

        // Collect EVERY box, cell, 2-segment index block, container, and variable label as an obstacle.
        const arrowRequests: ArrowRouteRequest[] = [];
        const obstacles: BoxBounds[] = [];
        const seenObstacles = new Set<number>();

        for (let i = 0; i < this.sortedEntities.length; i++) {
            const entity = this.sortedEntities[i]!;
            const z = world.getComponent(entity, ECZOrder)?.z ?? 100;
            if (z >= 180) continue; // skip arrows and flying ghosts
            const pos = world.getComponent(entity, ECPosition);
            const aabb = world.getComponent(entity, ECAxisAlignedBoundingBox);
            if (pos && aabb && !seenObstacles.has(entity.id)) {
                seenObstacles.add(entity.id);
                obstacles.push({
                    id: entity.id,
                    x: pos.x,
                    y: pos.y,
                    halfWidth: aabb.halfWidth,
                    halfHeight: aabb.halfHeight,
                });
            }
        }

        for (let i = 0; i < this.sortedEntities.length; i++) {
            const entity = this.sortedEntities[i]!;
            const graphEdge = world.getComponent(entity, ECGraphEdge);
            if (graphEdge) {
                const selfAlpha = world.getComponent(entity, ECOpacity)?.alpha ?? 1;
                if (selfAlpha > 0.01) {
                    this.renderGraphEdge(graphEdge, world, selfAlpha);
                }
                continue;
            }
            const arrow = world.getComponent(entity, ECBezierArrow);
            if (!arrow) continue;
            const selfAlpha = world.getComponent(entity, ECOpacity)?.alpha ?? 1;
            if (selfAlpha <= 0.01) continue;

            const posA = world.getComponent(arrow.fromEntity, ECPosition);
            const posB = world.getComponent(arrow.toEntity, ECPosition);
            const aabbA = world.getComponent(arrow.fromEntity, ECAxisAlignedBoundingBox);
            const aabbB = world.getComponent(arrow.toEntity, ECAxisAlignedBoundingBox);
            if (!posA || !posB || !aabbA || !aabbB) continue;

            arrowRequests.push({
                id: entity.id,
                from: { id: arrow.fromEntity.id, x: posA.x, y: posA.y, halfWidth: aabbA.halfWidth, halfHeight: aabbA.halfHeight },
                to: { id: arrow.toEntity.id, x: posB.x, y: posB.y, halfWidth: aabbB.halfWidth, halfHeight: aabbB.halfHeight },
                label: arrow.label,
            });
        }

        const routedById = new Map<number, RoutedArrow>();
        if (arrowRequests.length > 0) {
            const routes = routeOrthogonalArrows(arrowRequests, obstacles, this.cellSize);
            for (const route of routes) {
                routedById.set(route.id, route);
            }
        }

        for (let i = 0; i < this.sortedEntities.length; i++) {
            const entity = this.sortedEntities[i]!;
            const graphEdge = world.getComponent(entity, ECGraphEdge);
            if (graphEdge) {
                const selfAlpha = world.getComponent(entity, ECOpacity)?.alpha ?? 1;
                if (selfAlpha > 0.01) {
                    this.renderGraphEdge(graphEdge, world, selfAlpha);
                }
                continue;
            }
            const arrow = world.getComponent(entity, ECBezierArrow);
            if (arrow) {
                const route = routedById.get(entity.id);
                const selfAlpha = world.getComponent(entity, ECOpacity)?.alpha ?? 1;
                if (route && selfAlpha > 0.01) {
                    this.renderOrthogonalArrow(arrow, route, world, selfAlpha);
                }
                continue;
            }

            const pos = world.getComponent(entity, ECPosition);
            if (!pos) continue;

            const alpha = world.getComponent(entity, ECOpacity)?.alpha ?? 1;
            if (alpha <= 0.01) continue;

            this.renderPos.set(pos.x, pos.y);
            const hasSlide = world.entityHas(entity, ECCounterSlide);

            this.ctx.save();
            this.ctx.globalAlpha *= alpha;
            for (const [component, renderer] of this.renderers) {
                if (component === ECText && hasSlide) continue;
                if (world.entityHas(entity, component)) {
                    renderer(entity, this.renderPos, world);
                }
            }
            this.ctx.restore();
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

    private traceRoundedRect(x: number, y: number, w: number, h: number, radius: number): void {
        const r = Math.min(radius, w * 0.5, h * 0.5);
        this.ctx.beginPath();
        if (typeof this.ctx.roundRect === "function") {
            this.ctx.roundRect(x, y, w, h, r);
        } else {
            this.ctx.moveTo(x + r, y);
            this.ctx.lineTo(x + w - r, y);
            this.ctx.arcTo(x + w, y, x + w, y + r, r);
            this.ctx.lineTo(x + w, y + h - r);
            this.ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
            this.ctx.lineTo(x + r, y + h);
            this.ctx.arcTo(x, y + h, x, y + h - r, r);
            this.ctx.lineTo(x, y + r);
            this.ctx.arcTo(x, y, x + r, y, r);
        }
        this.ctx.closePath();
    }

    private renderRectangle(entity: Entity, pos: Vector2D, world: World): void {
        const rect = world.getComponent(entity, ECRectangle)!;
        const x = -rect.width * 0.5;
        const y = -rect.height * 0.5;

        this.ctx.save();
        this.ctx.translate(pos.x, pos.y);

        if (rect.radius > 0) {
            this.traceRoundedRect(x, y, rect.width, rect.height, rect.radius);
            if (rect.drawStyle === ECDrawableStyle.Fill || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
                const bg = world.getComponent(entity, ECBackgroundColor);
                this.ctx.save();
                this.ctx.globalAlpha *= rect.fillAlpha;
                this.applyFillColor(bg?.value, bg?.themeKey ?? "surface");
                this.ctx.fill();
                this.ctx.restore();
            }
            if (rect.drawStyle === ECDrawableStyle.Stroke || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
                const border = world.getComponent(entity, ECBorderColor);
                this.applyStrokeColor(border?.value, border?.themeKey ?? "border");
                this.ctx.lineWidth = 1;
                this.ctx.stroke();
            }
        } else {
            if (rect.drawStyle === ECDrawableStyle.Fill || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
                const bg = world.getComponent(entity, ECBackgroundColor);
                this.ctx.save();
                this.ctx.globalAlpha *= rect.fillAlpha;
                this.applyFillColor(bg?.value, bg?.themeKey ?? "surface");
                this.ctx.fillRect(x, y, rect.width, rect.height);
                this.ctx.restore();
            }
            if (rect.drawStyle === ECDrawableStyle.Stroke || rect.drawStyle === ECDrawableStyle.FillAndStroke) {
                const border = world.getComponent(entity, ECBorderColor);
                this.applyStrokeColor(border?.value, border?.themeKey ?? "border");
                this.ctx.lineWidth = 1;
                this.ctx.strokeRect(x, y, rect.width, rect.height);
            }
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
        const clip = world.getComponent(entity, ECClipRect);

        this.ctx.save();
        this.ctx.translate(pos.x, pos.y);
        if (clip) {
            this.traceRoundedRect(-clip.width * 0.5, -clip.height * 0.5, clip.width, clip.height, clip.radius);
            this.ctx.clip();
        }
        this.applyFillColor(color?.value, color?.themeKey ?? "textPrimary");
        this.ctx.font = `${text.fontSize}px ${text.fontFamily}`;
        this.ctx.textAlign = text.textAlign;
        this.ctx.textBaseline = "middle";
        this.ctx.fillText(text.text, text.relX, text.relY);
        this.ctx.restore();
    }

    private renderCounterSlide(entity: Entity, pos: Vector2D, world: World): void {
        const slide = world.getComponent(entity, ECCounterSlide)!;
        const color = world.getComponent(entity, ECTextColor);
        const clip = world.getComponent(entity, ECClipRect);
        const count = slide.values.length;
        if (count === 0) return;

        const rawT = slide.delayMs > 0
            ? 0
            : Math.min(1, Math.max(0, slide.elapsedTimeMs / Math.max(1, slide.durationMs)));
        const progress = slide.easing(rawT);
        const span = Math.max(0, count - 1);
        const stepWidth = slide.cellWidth * 0.92;

        this.ctx.save();
        this.ctx.translate(pos.x, pos.y);
        if (clip) {
            this.traceRoundedRect(-clip.width * 0.5, -clip.height * 0.5, clip.width, clip.height, clip.radius);
            this.ctx.clip();
        } else {
            this.traceRoundedRect(-slide.cellWidth * 0.5, -slide.cellWidth * 0.5, slide.cellWidth, slide.cellWidth, 6);
            this.ctx.clip();
        }

        this.applyFillColor(color?.value, color?.themeKey ?? "primary");
        this.ctx.font = `${slide.fontSize}px ${slide.fontFamily}`;
        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";

        const baseAlpha = this.ctx.globalAlpha;
        for (let i = 0; i < count; i++) {
            // Increase runs right-to-left; decrease runs left-to-right.
            const offset = slide.direction === "increase"
                ? (i - progress * span) * stepWidth
                : (progress * span - i) * stepWidth;
            if (Math.abs(offset) > slide.cellWidth) continue;

            const fade = Math.max(0, 1 - Math.abs(offset) / (slide.cellWidth * 0.85));
            this.ctx.globalAlpha = baseAlpha * fade;
            this.ctx.fillText(slide.values[i]!, offset, 0);
        }

        this.ctx.restore();
    }

    private renderOrthogonalArrow(
        arrow: ECBezierArrow,
        route: RoutedArrow,
        world: World,
        selfAlpha: number,
    ): void {
        const alphaA = world.getComponent(arrow.fromEntity, ECOpacity)?.alpha ?? 1;
        const alphaB = world.getComponent(arrow.toEntity, ECOpacity)?.alpha ?? 1;
        const arrowAlpha = Math.min(selfAlpha, alphaA, alphaB);
        if (arrowAlpha <= 0.01 || route.points.length < 2) return;

        const colorKey: keyof ThemeStyle = arrow.role === "write" ? "write" : arrow.themeKey;
        const strokeColor = ThemeManager.color(colorKey).hex;

        this.ctx.save();
        this.ctx.globalAlpha *= arrowAlpha;
        this.ctx.strokeStyle = strokeColor;
        this.ctx.lineWidth = arrow.lineWidth;
        this.ctx.lineJoin = "miter";
        this.ctx.lineCap = "square";

        this.ctx.beginPath();
        const first = route.points[0]!;
        this.ctx.moveTo(first.x, first.y);
        for (let i = 1; i < route.points.length; i++) {
            const p = route.points[i]!;
            this.ctx.lineTo(p.x, p.y);
        }
        this.ctx.stroke();

        // Arrowhead arrives perpendicular into the target box face.
        const end = route.points[route.points.length - 1]!;
        const dirX = -route.endNormal.nx;
        const dirY = -route.endNormal.ny;
        const perpX = -dirY;
        const perpY = dirX;
        const headLen = 7;
        const headHalfWidth = 4;

        this.ctx.beginPath();
        this.ctx.moveTo(end.x - dirX * headLen + perpX * headHalfWidth, end.y - dirY * headLen + perpY * headHalfWidth);
        this.ctx.lineTo(end.x, end.y);
        this.ctx.lineTo(end.x - dirX * headLen - perpX * headHalfWidth, end.y - dirY * headLen - perpY * headHalfWidth);
        this.ctx.stroke();

        // Label ("read" / "write") placed cleanly above or below the wire.
        if (arrow.label) {
            const label = arrow.label;
            this.ctx.font = '11px "JetBrains Mono", monospace';
            this.ctx.fillStyle = strokeColor;
            this.ctx.textAlign = route.labelAlign;
            this.ctx.textBaseline = route.labelBaseline;
            this.ctx.fillText(label, route.labelPos.x, route.labelPos.y);
        }

        this.ctx.restore();
    }

    private renderGraphEdge(edge: ECGraphEdge, world: World, selfAlpha: number): void {
        const posA = world.getComponent(edge.fromEntity, ECPosition);
        const posB = world.getComponent(edge.toEntity, ECPosition);
        if (!posA || !posB) return;

        const alphaA = world.getComponent(edge.fromEntity, ECOpacity)?.alpha ?? 1;
        const alphaB = world.getComponent(edge.toEntity, ECOpacity)?.alpha ?? 1;
        const edgeAlpha = Math.min(selfAlpha, alphaA, alphaB);
        if (edgeAlpha <= 0.01) return;

        const radiusA = world.getComponent(edge.fromEntity, ECCircle)?.radius ?? 0;
        const radiusB = world.getComponent(edge.toEntity, ECCircle)?.radius ?? 0;

        const dx = posB.x - posA.x;
        const dy = posB.y - posA.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= radiusA + radiusB + 1) return;

        const ux = dx / dist;
        const uy = dy / dist;
        const startX = posA.x + ux * radiusA;
        const startY = posA.y + uy * radiusA;
        const endX = posB.x - ux * radiusB;
        const endY = posB.y - uy * radiusB;

        const borderColor = ThemeManager.color("border").hex;
        const primaryColor = ThemeManager.color("primary").hex;
        const progress = edge.highlighted ? Math.max(0, Math.min(1, edge.highlightProgress)) : 0;

        this.ctx.save();
        this.ctx.globalAlpha *= edgeAlpha;
        this.ctx.lineCap = "round";

        // Base edge line underneath everything.
        this.ctx.strokeStyle = borderColor;
        this.ctx.lineWidth = edge.lineWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(startX, startY);
        this.ctx.lineTo(endX, endY);
        this.ctx.stroke();

        // Progressive highlight stroke flowing from one rim to the other.
        if (edge.highlighted && progress > 0) {
            const hStartX = edge.highlightFromStart ? startX : endX;
            const hStartY = edge.highlightFromStart ? startY : endY;
            const hEndX = edge.highlightFromStart ? endX : startX;
            const hEndY = edge.highlightFromStart ? endY : startY;
            const curX = hStartX + (hEndX - hStartX) * progress;
            const curY = hStartY + (hEndY - hStartY) * progress;

            this.ctx.strokeStyle = primaryColor;
            this.ctx.lineWidth = edge.lineWidth + 1;
            this.ctx.beginPath();
            this.ctx.moveTo(hStartX, hStartY);
            this.ctx.lineTo(curX, curY);
            this.ctx.stroke();
        }

        // Directed arrowhead on the destination circle rim (lights up when color arrives).
        if (edge.directed) {
            const perpX = -uy;
            const perpY = ux;
            const headLen = 9;
            const headHalfWidth = 5;
            this.ctx.strokeStyle = edge.highlighted && progress >= 0.92 ? primaryColor : borderColor;
            this.ctx.lineWidth = edge.highlighted && progress >= 0.92 ? edge.lineWidth + 1 : edge.lineWidth;
            this.ctx.beginPath();
            this.ctx.moveTo(endX - ux * headLen + perpX * headHalfWidth, endY - uy * headLen + perpY * headHalfWidth);
            this.ctx.lineTo(endX, endY);
            this.ctx.lineTo(endX - ux * headLen - perpX * headHalfWidth, endY - uy * headLen - perpY * headHalfWidth);
            this.ctx.stroke();
        }

        const midX = (startX + endX) * 0.5;
        const midY = (startY + endY) * 0.5;
        const hasWeight = edge.weight !== undefined;
        const hasOp = edge.highlighted && edge.operationLabel.length > 0;

        // Draw midpoint weight text block on top of the line (never covered by the highlight).
        if (hasWeight) {
            this.drawEdgeTextBlock(String(edge.weight), midX, midY, edge.highlighted);
        }

        // Draw operation text block during traversal without overlapping the weight text block.
        if (hasOp) {
            if (hasWeight) {
                const perpX = -uy;
                const perpY = ux;
                const offsetX = midX + perpX * 22;
                const offsetY = midY + perpY * 22;
                this.drawEdgeTextBlock(edge.operationLabel, offsetX, offsetY, true);
            } else {
                this.drawEdgeTextBlock(edge.operationLabel, midX, midY, true);
            }
        }

        this.ctx.restore();
    }

    private drawEdgeTextBlock(text: string, x: number, y: number, highlighted: boolean): void {
        const fontSize = 11;
        this.ctx.font = `${fontSize}px "JetBrains Mono", monospace`;
        const metrics = typeof this.ctx.measureText === "function" ? this.ctx.measureText(text) : { width: text.length * 7 };
        const padX = 6;
        const boxW = Math.max(20, Math.ceil(metrics.width) + padX * 2);
        const boxH = 18;
        const left = x - boxW * 0.5;
        const top = y - boxH * 0.5;

        this.ctx.fillStyle = ThemeManager.color("surface").hex;
        this.ctx.fillRect(left, top, boxW, boxH);

        this.ctx.strokeStyle = highlighted
            ? ThemeManager.color("primary").hex
            : ThemeManager.color("border").hex;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(left, top, boxW, boxH);

        this.ctx.fillStyle = highlighted
            ? ThemeManager.color("primary").hex
            : ThemeManager.color("textPrimary").hex;
        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";
        this.ctx.fillText(text, x, y);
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
