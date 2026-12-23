import { Easings, Vector2D } from "./utils";
import {
    type ArrowRole,
    DEFAULT_CANVAS_FONT_FAMILY,
    ECAxisAlignedBoundingBox,
    ECBackgroundColor,
    ECBezierArrow,
    ECBorderColor,
    ECClipRect,
    ECCounterSlide,
    ECDrawableStyle,
    ECGhostFlight,
    ECMoveTo,
    ECOpacity,
    ECOpacityTransition,
    ECPosition,
    ECRectangle,
    ECText,
    ECTextColor,
    ECZOrder,
    buildCounterSlideValues,
} from "./world/components";
import type { Entity } from "./world/Entity";
import { ERCamera, ERMouse } from "./world/resources";
import {
    ESCamera,
    ESCounterSlide,
    ESGhostFlight,
    ESMoveTo,
    ESOpacityTransition,
    ESRender,
    ESStackLayout,
    KinematicsSystem,
    TransitionSystem,
} from "./world/systems";
import type { World } from "./world/World";

export type VisualValueType = null | boolean | string | number | VisualValueType[];

export interface ValueTarget {
    name: string;
    path?: number[];
}

export interface VisualMemoryVar {
    name: string;
    value: VisualValueType;
    isScalar: boolean;
    scopeDepth: number;
    activePaths: number[][];
}

export interface ArrayHighlightState {
    name: string;
    paths?: number[][];
    activeIndices?: number[];
}

export interface IndexLinkSpec {
    arrayName: string;
    index: number;
    indexVar?: string;
    indexVars?: string[];
    indexExpr?: string;
    role?: ArrowRole;
}

const CELL_SIZE = 72;
const CELL_SPACING = 10;
const INDEX_BAND = 18;
const CONTAINER_PAD = 12;
const NESTED_PAD = 8;
const LABEL_BAND = 22;
const CONTAINER_RADIUS = 0;
const CELL_RADIUS = 0;
const MEMORY_GAP_X = 36;
const MEMORY_GAP_Y = 52;
const MAX_ROW_WIDTH = 760;

interface BoxEntityRef {
    entity: Entity;
    localX: number;
    localY: number;
}

interface BuiltNode {
    width: number;
    height: number;
    entities: BoxEntityRef[];
    cells: Map<string, BoxEntityRef>;
    indexLabels: BoxEntityRef[];
}

interface VMemoryBox {
    name: string;
    label: string;
    value: VisualValueType;
    isScalar: boolean;
    scopeDepth: number;
    isTemp: boolean;
    width: number;
    height: number;
    worldX: number;
    worldY: number;
    isNew: boolean;
    containerEntity: Entity;
    entities: BoxEntityRef[];
    cellMap: Map<string, Entity>;
    indexEntities: Entity[];
    activeKeys: Set<string>;
}

function formatCellValue(value: VisualValueType): string {
    if (value === null || value === undefined) return "null";
    if (Array.isArray(value)) return `[${value.map(formatCellValue).join(", ")}]`;
    return String(value);
}

function pathKey(path: number[]): string {
    return path.length === 0 ? "" : path.join(".");
}

function cloneValue(value: VisualValueType): VisualValueType {
    return Array.isArray(value) ? value.map(cloneValue) : value;
}

export class Visualizer {
    private world?: World;
    private renderSystem?: ESRender;
    private showArrayIndices = true;
    private showDebugHud = false;
    private boxes = new Map<string, VMemoryBox>();
    private boxOrder: string[] = [];
    private tempEntities: Entity[] = [];
    private tempBoxNames: string[] = [];

    setScene(world: World, ctx: CanvasRenderingContext2D): void {
        this.world = world;
        this.renderSystem = new ESRender(ctx, { showDebugHud: this.showDebugHud });

        world.addSystem(this.renderSystem);
        world.addSystem(new KinematicsSystem());
        world.addSystem(new TransitionSystem());
        world.addSystem(new ESStackLayout());
        world.addSystem(new ESMoveTo());
        world.addSystem(new ESOpacityTransition());
        world.addSystem(new ESCounterSlide());
        world.addSystem(new ESGhostFlight());
        world.addSystem(new ESCamera());

        world.addResource(new ERCamera(ctx));
        world.addResource(new ERMouse(ctx));
    }

    setShowArrayIndices(show: boolean): void {
        if (this.showArrayIndices === show) return;
        this.showArrayIndices = show;
        const snapshots: VisualMemoryVar[] = [];
        for (const name of this.boxOrder) {
            const box = this.boxes.get(name);
            if (!box || box.isTemp) continue;
            snapshots.push({
                name: box.name,
                value: cloneValue(box.value),
                isScalar: box.isScalar,
                scopeDepth: box.scopeDepth,
                activePaths: Array.from(box.activeKeys).map(k => (k === "" ? [] : k.split(".").map(Number))),
            });
        }
        this.applySnapshot(snapshots);
    }

    setShowDebugHud(show: boolean): void {
        this.showDebugHud = show;
        this.renderSystem?.setOptions({ showDebugHud: show });
    }

    focusOnTargets(targets: ValueTarget[]): number {
        if (!this.world || targets.length === 0) return 0;
        const camera = this.world.getResource(ERCamera);
        if (!camera) return 0;

        let sumX = 0;
        let sumY = 0;
        let count = 0;
        for (const target of targets) {
            const entity = this.resolveTargetEntity(target);
            if (!entity) continue;
            const pos = this.world.getComponent(entity, ECPosition);
            if (!pos) continue;
            sumX += pos.x;
            sumY += pos.y;
            count++;
        }
        if (count === 0) return 0;
        return camera.focusOn(sumX / count, sumY / count);
    }

    setVariable(
        name: string,
        value: VisualValueType,
        isScalar: boolean,
        scopeDepth = 0,
        activePaths: number[][] = [],
        options?: { isTemp?: boolean; animate?: boolean; label?: string; delayMs?: number; focusCamera?: boolean },
    ): number {
        if (!this.world) return 0;
        const existing = this.boxes.get(name);
        const prevX = existing?.worldX;
        const prevY = existing?.worldY;
        const hadExisting = existing !== undefined;
        if (existing) {
            this.destroyBox(existing, false);
            this.boxes.delete(name);
        } else {
            this.boxOrder.push(name);
        }

        const box = this.buildVariableBox(
            name,
            options?.label ?? name,
            cloneValue(value),
            isScalar,
            scopeDepth,
            options?.isTemp ?? false,
        );
        box.isNew = !hadExisting;
        this.boxes.set(name, box);

        if (prevX !== undefined && prevY !== undefined) {
            this.placeBoxAt(box, prevX, prevY, false);
        }

        const shouldAnimateLayout = options?.animate ?? true;
        this.layoutMemorySpace(shouldAnimateLayout);

        let delayMs = options?.delayMs ?? 0;
        if (options?.focusCamera) {
            delayMs = this.focusOnTargets([{ name, path: [] }]);
        }

        if (!hadExisting && shouldAnimateLayout) {
            this.fadeBoxIn(box, 220, delayMs);
        }

        this.applyBoxHighlights(box, activePaths);
        return delayMs;
    }

    addArray(name: string, values: VisualValueType[], activeIndices: number[] = []): void {
        this.setVariable(
            name,
            values,
            false,
            0,
            activeIndices.map(i => [i]),
        );
    }

    removeVariable(name: string, animate = true): void {
        const existing = this.boxes.get(name);
        if (!existing) return;
        this.destroyBox(existing, animate);
        this.boxes.delete(name);
        this.boxOrder = this.boxOrder.filter(item => item !== name);
        this.layoutMemorySpace(animate);
    }

    removeArray(name: string): void {
        this.removeVariable(name);
    }

    clearTransientDecorations(animate = true): void {
        if (!this.world) return;
        if (this.tempEntities.length > 0) {
            if (animate) {
                for (const entity of this.tempEntities) {
                    this.fadeEntityOut(entity, 160);
                }
            } else {
                this.world.deleteEntities(...this.tempEntities);
            }
            this.tempEntities = [];
        }
        if (this.tempBoxNames.length > 0) {
            for (const name of this.tempBoxNames) {
                const box = this.boxes.get(name);
                if (box) {
                    this.destroyBox(box, animate);
                    this.boxes.delete(name);
                }
                this.boxOrder = this.boxOrder.filter(item => item !== name);
            }
            this.tempBoxNames = [];
            this.layoutMemorySpace(animate);
        }
    }

    setHighlights(highlights: ArrayHighlightState[]): void {
        for (const box of this.boxes.values()) {
            this.clearBoxHighlights(box);
        }
        for (const entry of highlights) {
            const box = this.boxes.get(entry.name);
            if (!box) continue;
            const paths = entry.paths ?? (entry.activeIndices ? entry.activeIndices.map(i => [i]) : []);
            this.applyBoxHighlights(box, paths);
        }
    }

    animateCounterSlide(name: string, fromValue: number, toValue: number, delayMs = 0): void {
        if (!this.world) return;
        let box = this.boxes.get(name);
        if (!box) {
            this.setVariable(name, toValue, true, 0, [[]]);
            box = this.boxes.get(name);
            if (!box) return;
        }
        box.value = toValue;
        const cell = box.cellMap.get("");
        if (!cell) return;

        const direction: "increase" | "decrease" = toValue >= fromValue ? "increase" : "decrease";
        const values = buildCounterSlideValues(fromValue, toValue, 10);
        const textComp = this.world.getComponent(cell, ECText);
        if (textComp) {
            textComp.text = String(toValue);
        }
        this.world.addComponent(cell, new ECClipRect(CELL_SIZE - 4, CELL_SIZE - 4, CELL_RADIUS));
        this.world.addComponent(cell, new ECCounterSlide(values, direction, CELL_SIZE, 420, 18, DEFAULT_CANVAS_FONT_FAMILY, Easings.easeInOutCubic, delayMs));
        this.applyBoxHighlights(box, [[]]);
    }

    animateCopy(
        from: ValueTarget,
        to: ValueTarget,
        value: VisualValueType,
        options?: {
            durationMs?: number;
            delayMs?: number;
            writeDestination?: boolean;
            restoreDestinationValue?: VisualValueType;
            autoHideArrow?: boolean;
        },
    ): void {
        if (!this.world) return;
        const fromAnchor = this.resolveTargetAnchor(from);
        const toAnchor = this.resolveTargetAnchor(to);
        const fromCell = this.resolveTargetCell(from);
        const toCell = this.resolveTargetCell(to);
        const shouldWriteDest = options?.writeDestination ?? true;

        if (shouldWriteDest) {
            this.updateTargetValue(to, value);
        } else if (options?.restoreDestinationValue !== undefined) {
            this.updateTargetValue(from, options.restoreDestinationValue);
            const fromText = fromCell ? this.world.getComponent(fromCell, ECText) : undefined;
            if (fromText) {
                fromText.text = formatCellValue(options.restoreDestinationValue);
            }
        }

        if (!fromAnchor || !toAnchor) return;
        const fromPos = this.world.getComponent(fromAnchor, ECPosition);
        const toPos = this.world.getComponent(toAnchor, ECPosition);
        if (!fromPos || !toPos) return;

        // Show one clean directional arrow matching this copy's active window.
        const durationMs = options?.durationMs ?? 360;
        const delayMs = options?.delayMs ?? 0;
        const arrowEntity = this.spawnArrow(fromAnchor, toAnchor, "write", "write", delayMs);

        const ghost = this.world.createEntity();
        const start = new Vector2D(fromPos.x, fromPos.y);
        const end = new Vector2D(toPos.x, toPos.y);

        this.world.addComponent(ghost, new ECPosition(start.x, start.y))
            .addComponent(ghost, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke, CELL_RADIUS))
            .addComponent(ghost, new ECBackgroundColor(undefined, "surface"))
            .addComponent(ghost, new ECBorderColor(undefined, "primary"))
            .addComponent(ghost, new ECZOrder(200))
            .addComponent(ghost, new ECText(formatCellValue(value), 18, DEFAULT_CANVAS_FONT_FAMILY))
            .addComponent(ghost, new ECTextColor(undefined, "primary"))
            .addComponent(ghost, new ECOpacity(delayMs > 0 ? 0 : 1))
            .addComponent(ghost, new ECMoveTo(start, end, durationMs, Easings.easeInOutCubic, delayMs))
            .addComponent(ghost, new ECGhostFlight(() => {
                if (options?.autoHideArrow && arrowEntity) {
                    this.fadeEntityOut(arrowEntity, 120);
                }
                if (!shouldWriteDest || !toCell) return;
                const destText = this.world?.getComponent(toCell, ECText);
                if (destText) {
                    destText.text = formatCellValue(value);
                }
            }));

        if (delayMs > 0) {
            this.world.addComponent(ghost, new ECOpacityTransition(0, 1, 70, delayMs));
        }
    }

    swapArrayElements(
        name: string,
        index1: number,
        index2: number,
        highlightIndices?: number[],
        options?: { useTempBox?: boolean; delayMs?: number },
    ): void {
        if (!this.world) return;
        const box = this.boxes.get(name);
        if (!box || !Array.isArray(box.value)) return;
        if (index1 < 0 || index1 >= box.value.length || index2 < 0 || index2 >= box.value.length) return;

        const val1 = cloneValue(box.value[index1]!);
        const val2 = cloneValue(box.value[index2]!);
        const baseDelay = options?.delayMs ?? 0;

        if (options?.useTempBox) {
            this.clearTransientDecorations(false);
            const tmpKey = "__swap_tmp";
            this.setVariable(tmpKey, val1, true, box.scopeDepth + 1, [[]], {
                isTemp: true,
                animate: true,
                label: "tmp",
                delayMs: baseDelay,
            });
            this.tempBoxNames.push(tmpKey);

            // Step 1: arr[index1] -> tmp
            this.animateCopy({ name, path: [index1] }, { name: tmpKey, path: [] }, val1, {
                delayMs: baseDelay,
                durationMs: 480,
                autoHideArrow: true,
            });
            // Step 2: arr[index2] -> arr[index1]
            this.animateCopy({ name, path: [index2] }, { name, path: [index1] }, val2, {
                delayMs: baseDelay + 540,
                durationMs: 480,
                autoHideArrow: true,
            });
            // Step 3: tmp -> arr[index2]
            this.animateCopy({ name: tmpKey, path: [] }, { name, path: [index2] }, val1, {
                delayMs: baseDelay + 1080,
                durationMs: 480,
                autoHideArrow: true,
            });

            // Update logical model immediately so snapshots and subsequent steps stay exact.
            box.value[index1] = val2;
            box.value[index2] = val1;
        } else {
            box.value[index1] = val2;
            box.value[index2] = val1;
            const c1 = box.cellMap.get(String(index1));
            const c2 = box.cellMap.get(String(index2));
            if (c1 && c2) {
                const p1 = this.world.getComponent(c1, ECPosition);
                const p2 = this.world.getComponent(c2, ECPosition);
                const t1 = this.world.getComponent(c1, ECText);
                const t2 = this.world.getComponent(c2, ECText);
                if (p1 && p2) {
                    const pos1 = p1.copy();
                    const pos2 = p2.copy();
                    this.world.addComponent(c1, new ECMoveTo(pos1, pos2, 260, Easings.easeInOutCubic));
                    this.world.addComponent(c2, new ECMoveTo(pos2, pos1, 260, Easings.easeInOutCubic));
                }
                if (t1) t1.text = formatCellValue(val2);
                if (t2) t2.text = formatCellValue(val1);
                box.cellMap.set(String(index1), c2);
                box.cellMap.set(String(index2), c1);
            }
        }

        const nextHighlights = highlightIndices ?? [index1, index2];
        this.applyBoxHighlights(box, nextHighlights.map(i => [i]));
    }

    showIndexLinks(link: IndexLinkSpec, delayMs = 0): void {
        if (!this.world) return;
        this.clearTransientDecorations(false);

        const arrBox = this.boxes.get(link.arrayName);
        if (!arrBox) return;
        const targetCell = arrBox.cellMap.get(String(link.index));
        if (!targetCell) return;

        const role: ArrowRole = link.role ?? "read";
        const label = role === "write" ? "write" : "read";

        // Simple variable index: draw one orthogonal arrow straight from the variable container edge to the slot.
        if (link.indexVar && (!link.indexExpr || link.indexExpr === link.indexVar)) {
            const varBox = this.boxes.get(link.indexVar);
            const varAnchor = varBox?.containerEntity;
            if (varAnchor) {
                this.spawnArrow(varAnchor, targetCell, role, label, delayMs);
            }
            return;
        }

        // Computed index expression (e.g. `j + 1`): spawn a temporary box and chain arrows through it.
        if (link.indexExpr) {
            const exprKey = `__expr_${link.indexExpr}`;
            this.setVariable(exprKey, link.index, true, 99, [[]], {
                isTemp: true,
                animate: true,
                label: link.indexExpr,
                delayMs,
            });
            this.tempBoxNames.push(exprKey);
            const exprBox = this.boxes.get(exprKey);
            const exprAnchor = exprBox?.containerEntity;
            if (!exprAnchor) return;

            const srcNames = link.indexVars ?? [];
            for (const srcName of srcNames) {
                const srcBox = this.boxes.get(srcName);
                const srcAnchor = srcBox?.containerEntity;
                if (srcAnchor) {
                    this.spawnArrow(srcAnchor, exprAnchor, "read", "read", delayMs);
                }
            }
            this.spawnArrow(exprAnchor, targetCell, role, label, delayMs);
        }
    }

    applySnapshot(vars: VisualMemoryVar[]): void {
        this.resetScene();
        for (const v of vars) {
            this.setVariable(v.name, v.value, v.isScalar, v.scopeDepth, v.activePaths, { animate: false });
        }
    }

    resetScene(): void {
        this.clearTransientDecorations(false);
        for (const box of this.boxes.values()) {
            this.destroyBox(box, false);
        }
        this.boxes.clear();
        this.boxOrder = [];
        this.world?.clearAllEntities();
    }

    getVariableNames(): string[] {
        return this.boxOrder.map(key => this.boxes.get(key)?.label ?? key);
    }

    getVariableBounds(name: string): { x: number; y: number; width: number; height: number } | null {
        const box = this.boxes.get(name);
        if (!box) return null;
        return { x: box.worldX, y: box.worldY, width: box.width, height: box.height };
    }

    private spawnArrow(
        fromEntity: Entity,
        toEntity: Entity,
        role: ArrowRole = "read",
        label?: string,
        delayMs = 0,
    ): Entity | null {
        if (!this.world) return null;
        const arrowEntity = this.world.createEntity();
        const themeKey = role === "write" ? "write" : "primary";
        this.world.addComponent(arrowEntity, new ECBezierArrow(fromEntity, toEntity, themeKey, 1.5, role, label))
            .addComponent(arrowEntity, new ECZOrder(180))
            .addComponent(arrowEntity, new ECOpacity(0))
            .addComponent(arrowEntity, new ECOpacityTransition(0, 1, 160, delayMs));
        this.tempEntities.push(arrowEntity);
        return arrowEntity;
    }

    private resolveTargetEntity(target: ValueTarget): Entity | undefined {
        return this.resolveTargetAnchor(target);
    }

    private resolveTargetAnchor(target: ValueTarget): Entity | undefined {
        const box = this.boxes.get(target.name);
        if (!box) return undefined;
        const path = target.path ?? [];
        if (path.length === 0) {
            return box.containerEntity;
        }
        const key = pathKey(path);
        return box.cellMap.get(key) ?? box.containerEntity;
    }

    private resolveTargetCell(target: ValueTarget): Entity | undefined {
        const box = this.boxes.get(target.name);
        if (!box) return undefined;
        const key = pathKey(target.path ?? []);
        return box.cellMap.get(key) ?? box.cellMap.get("");
    }

    private updateTargetValue(target: ValueTarget, value: VisualValueType): void {
        const box = this.boxes.get(target.name);
        if (!box) return;
        const path = target.path ?? [];
        if (path.length === 0) {
            box.value = cloneValue(value);
            return;
        }
        let cursor: VisualValueType = box.value;
        for (let i = 0; i < path.length - 1; i++) {
            if (!Array.isArray(cursor)) return;
            cursor = cursor[path[i]!]!;
        }
        if (Array.isArray(cursor)) {
            cursor[path[path.length - 1]!] = cloneValue(value);
        }
    }

    private buildVariableBox(
        name: string,
        label: string,
        value: VisualValueType,
        isScalar: boolean,
        scopeDepth: number,
        isTemp: boolean,
    ): VMemoryBox {
        const world = this.world!;
        const inner = this.buildRecursiveNode(value, 0, [], !isScalar);
        const contentW = Math.max(CELL_SIZE, inner.width);
        const contentH = Math.max(CELL_SIZE, inner.height);
        const width = contentW + CONTAINER_PAD * 2;
        const height = contentH + CONTAINER_PAD * 2 + LABEL_BAND;

        const containerEntity = world.createEntity();
        world.addComponent(containerEntity, new ECPosition(0, 0))
            .addComponent(containerEntity, new ECRectangle(width, height, ECDrawableStyle.FillAndStroke, CONTAINER_RADIUS))
            .addComponent(containerEntity, new ECBackgroundColor(undefined, "surface"))
            .addComponent(containerEntity, new ECBorderColor(undefined, isTemp ? "primary" : "border"))
            .addComponent(containerEntity, ECAxisAlignedBoundingBox.fromRectangle(width, height))
            .addComponent(containerEntity, new ECZOrder(isTemp ? 12 : 0));

        const labelEntity = world.createEntity();
        world.addComponent(labelEntity, new ECPosition(0, 0))
            .addComponent(
                labelEntity,
                new ECText(label, 12, DEFAULT_CANVAS_FONT_FAMILY, -width * 0.5 + CONTAINER_PAD, -height * 0.5 + 14, "left"),
            )
            .addComponent(labelEntity, new ECTextColor(undefined, isTemp ? "primary" : "textSecondary"))
            .addComponent(labelEntity, new ECZOrder(110));

        const offsetY = LABEL_BAND * 0.5;
        const entities: BoxEntityRef[] = [
            { entity: containerEntity, localX: 0, localY: 0 },
            { entity: labelEntity, localX: 0, localY: 0 },
        ];
        const cellMap = new Map<string, Entity>();
        for (const [key, ref] of inner.cells.entries()) {
            cellMap.set(key, ref.entity);
        }
        for (const ref of inner.entities) {
            entities.push({ entity: ref.entity, localX: ref.localX, localY: ref.localY + offsetY });
        }

        return {
            name,
            label,
            value,
            isScalar,
            scopeDepth,
            isTemp,
            width,
            height,
            worldX: 0,
            worldY: 0,
            isNew: true,
            containerEntity,
            entities,
            cellMap,
            indexEntities: inner.indexLabels.map(r => r.entity),
            activeKeys: new Set<string>(),
        };
    }

    private buildRecursiveNode(
        value: VisualValueType,
        depth: number,
        path: number[],
        showIndexForChildren: boolean,
    ): BuiltNode {
        const world = this.world!;

        if (!Array.isArray(value)) {
            const cellEntity = world.createEntity();
            world.addComponent(cellEntity, new ECPosition(0, 0))
                .addComponent(cellEntity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke, CELL_RADIUS))
                .addComponent(cellEntity, new ECBackgroundColor(undefined, "surface"))
                .addComponent(cellEntity, new ECBorderColor(undefined, "border"))
                .addComponent(cellEntity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
                .addComponent(cellEntity, new ECText(formatCellValue(value), 18, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(cellEntity, new ECTextColor(undefined, "textPrimary"))
                .addComponent(cellEntity, new ECZOrder(100));

            const ref: BoxEntityRef = { entity: cellEntity, localX: 0, localY: 0 };
            const cells = new Map<string, BoxEntityRef>([[pathKey(path), ref]]);
            return {
                width: CELL_SIZE,
                height: CELL_SIZE,
                entities: [ref],
                cells,
                indexLabels: [],
            };
        }

        // Empty array draws one subtle placeholder slot.
        if (value.length === 0) {
            const emptyEntity = world.createEntity();
            world.addComponent(emptyEntity, new ECPosition(0, 0))
                .addComponent(emptyEntity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke, CELL_RADIUS))
                .addComponent(emptyEntity, new ECBackgroundColor(undefined, "surface"))
                .addComponent(emptyEntity, new ECBorderColor(undefined, "border"))
                .addComponent(emptyEntity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
                .addComponent(emptyEntity, new ECText("[]", 14, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(emptyEntity, new ECTextColor(undefined, "textSecondary"))
                .addComponent(emptyEntity, new ECZOrder(100));

            const ref: BoxEntityRef = { entity: emptyEntity, localX: 0, localY: 0 };
            return {
                width: CELL_SIZE,
                height: CELL_SIZE,
                entities: [ref],
                cells: new Map([[pathKey(path), ref]]),
                indexLabels: [],
            };
        }

        // Depth 0 is Horizontal; depth 1 is Vertical; depth 2 is Horizontal...
        const isHorizontal = depth % 2 === 0;
        const children: BuiltNode[] = [];
        for (let i = 0; i < value.length; i++) {
            children.push(this.buildRecursiveNode(value[i]!, depth + 1, [...path, i], true));
        }

        const extraIndexBand = showIndexForChildren && this.showArrayIndices ? INDEX_BAND : 0;
        let totalSpan = 0;
        let maxCross = 0;
        for (let i = 0; i < children.length; i++) {
            const child = children[i]!;
            const span = isHorizontal ? child.width : child.height;
            const cross = isHorizontal ? child.height : child.width;
            totalSpan += span;
            if (i < children.length - 1) totalSpan += CELL_SPACING;
            if (cross > maxCross) maxCross = cross;
        }

        const innerW = isHorizontal ? totalSpan : maxCross + extraIndexBand;
        const innerH = isHorizontal ? maxCross + extraIndexBand : totalSpan;
        const pad = depth > 0 ? NESTED_PAD : 0;
        const width = innerW + pad * 2;
        const height = innerH + pad * 2;

        const entities: BoxEntityRef[] = [];
        const cells = new Map<string, BoxEntityRef>();
        const indexLabels: BoxEntityRef[] = [];

        if (depth > 0) {
            const subFrame = world.createEntity();
            world.addComponent(subFrame, new ECPosition(0, 0))
                .addComponent(subFrame, new ECRectangle(width, height, ECDrawableStyle.FillAndStroke, CONTAINER_RADIUS))
                .addComponent(subFrame, new ECBackgroundColor(undefined, "surface"))
                .addComponent(subFrame, new ECBorderColor(undefined, "border"))
                .addComponent(subFrame, ECAxisAlignedBoundingBox.fromRectangle(width, height))
                .addComponent(subFrame, new ECZOrder(10 + depth));
            entities.push({ entity: subFrame, localX: 0, localY: 0 });
        }

        let cursor = -totalSpan * 0.5;
        for (let i = 0; i < children.length; i++) {
            const child = children[i]!;
            const span = isHorizontal ? child.width : child.height;
            const childCenterX = isHorizontal ? cursor + span * 0.5 : extraIndexBand * 0.5;
            const childCenterY = isHorizontal ? -extraIndexBand * 0.5 : cursor + span * 0.5;

            for (const ref of child.entities) {
                entities.push({
                    entity: ref.entity,
                    localX: childCenterX + ref.localX,
                    localY: childCenterY + ref.localY,
                });
            }
            for (const [key, ref] of child.cells.entries()) {
                cells.set(key, {
                    entity: ref.entity,
                    localX: childCenterX + ref.localX,
                    localY: childCenterY + ref.localY,
                });
            }
            for (const lbl of child.indexLabels) {
                indexLabels.push(lbl);
            }

            if (showIndexForChildren && this.showArrayIndices) {
                const idxEntity = world.createEntity();
                const lx = isHorizontal ? childCenterX : -maxCross * 0.5;
                const ly = isHorizontal ? childCenterY + child.height * 0.5 + 11 : childCenterY;
                world.addComponent(idxEntity, new ECPosition(0, 0))
                    .addComponent(idxEntity, new ECText(String(i), 11, DEFAULT_CANVAS_FONT_FAMILY))
                    .addComponent(idxEntity, new ECTextColor(undefined, "textSecondary"))
                    .addComponent(idxEntity, new ECZOrder(110));
                const lblRef: BoxEntityRef = { entity: idxEntity, localX: lx, localY: ly };
                entities.push(lblRef);
                indexLabels.push(lblRef);
            }

            cursor += span + CELL_SPACING;
        }

        return { width, height, entities, cells, indexLabels };
    }

    private layoutMemorySpace(animate: boolean): void {
        const rows: Array<{ boxes: VMemoryBox[]; width: number; height: number }> = [];
        let currentRow: VMemoryBox[] = [];
        let rowW = 0;
        let rowH = 0;

        for (const name of this.boxOrder) {
            const box = this.boxes.get(name);
            if (!box) continue;
            const needed = currentRow.length === 0 ? box.width : rowW + MEMORY_GAP_X + box.width;
            if (currentRow.length > 0 && needed > MAX_ROW_WIDTH) {
                rows.push({ boxes: currentRow, width: rowW, height: rowH });
                currentRow = [box];
                rowW = box.width;
                rowH = box.height;
            } else {
                currentRow.push(box);
                rowW = needed;
                rowH = Math.max(rowH, box.height);
            }
        }
        if (currentRow.length > 0) {
            rows.push({ boxes: currentRow, width: rowW, height: rowH });
        }

        let totalH = 0;
        for (let i = 0; i < rows.length; i++) {
            totalH += rows[i]!.height;
            if (i < rows.length - 1) totalH += MEMORY_GAP_Y;
        }

        let cursorY = -totalH * 0.5;
        for (const row of rows) {
            const centerY = cursorY + row.height * 0.5;
            let cursorX = -row.width * 0.5;
            for (const box of row.boxes) {
                const centerX = cursorX + box.width * 0.5;
                this.placeBoxAt(box, centerX, centerY, animate);
                cursorX += box.width + MEMORY_GAP_X;
            }
            cursorY += row.height + MEMORY_GAP_Y;
        }
    }

    private placeBoxAt(box: VMemoryBox, centerX: number, centerY: number, animate: boolean): void {
        if (!this.world) return;
        const shouldMove = animate && !box.isNew;
        box.worldX = centerX;
        box.worldY = centerY;
        box.isNew = false;

        for (const ref of box.entities) {
            const pos = this.world.getComponent(ref.entity, ECPosition);
            if (!pos) continue;
            const targetX = centerX + ref.localX;
            const targetY = centerY + ref.localY;
            if (shouldMove && (Math.abs(pos.x - targetX) > 0.5 || Math.abs(pos.y - targetY) > 0.5)) {
                this.world.addComponent(
                    ref.entity,
                    new ECMoveTo(pos.copy(), new Vector2D(targetX, targetY), 260, Easings.easeInOutCubic),
                );
            } else {
                pos.set(targetX, targetY);
                this.world.removeComponent(ref.entity, ECMoveTo);
            }
        }
    }

    private fadeBoxIn(box: VMemoryBox, durationMs: number, delayMs = 0): void {
        if (!this.world) return;
        for (const ref of box.entities) {
            this.world.addComponent(ref.entity, new ECOpacity(0));
            this.world.addComponent(ref.entity, new ECOpacityTransition(0, 1, durationMs, delayMs));
        }
    }

    private fadeEntityOut(entity: Entity, durationMs: number): void {
        if (!this.world) return;
        const currentAlpha = this.world.getComponent(entity, ECOpacity)?.alpha ?? 1;
        this.world.addComponent(entity, new ECOpacity(currentAlpha));
        this.world.addComponent(entity, new ECOpacityTransition(currentAlpha, 0, durationMs, 0, true));
    }

    private applyBoxHighlights(box: VMemoryBox, paths: number[][]): void {
        for (const path of paths) {
            const key = pathKey(path);
            const cell = box.cellMap.get(key) ?? (box.isScalar ? box.cellMap.get("") : undefined);
            if (!cell) continue;
            this.setEntityHighlighted(cell, true);
            box.activeKeys.add(key);
        }
    }

    private clearBoxHighlights(box: VMemoryBox): void {
        for (const key of box.activeKeys) {
            const cell = box.cellMap.get(key);
            if (cell) {
                this.setEntityHighlighted(cell, false);
            }
        }
        box.activeKeys.clear();
    }

    private setEntityHighlighted(entity: Entity, active: boolean): void {
        if (!this.world) return;
        const border = this.world.getComponent(entity, ECBorderColor);
        const textColor = this.world.getComponent(entity, ECTextColor);
        if (border) border.themeKey = active ? "primary" : "border";
        if (textColor) textColor.themeKey = active ? "primary" : "textPrimary";
    }

    private destroyBox(box: VMemoryBox, animate = false): void {
        if (!this.world) return;
        const list = box.entities.map(ref => ref.entity);
        if (list.length === 0) return;
        if (animate) {
            for (const entity of list) {
                this.fadeEntityOut(entity, 180);
            }
        } else {
            this.world.deleteEntities(...list);
        }
    }
}
