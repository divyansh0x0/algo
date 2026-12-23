import { computeForceDirectedLayout, Easings, Vector2D } from "./utils";
import {
    type ArrowRole,
    DEFAULT_CANVAS_FONT_FAMILY,
    ECAxisAlignedBoundingBox,
    ECBackgroundColor,
    ECBezierArrow,
    ECBorderColor,
    ECCircle,
    ECClipRect,
    ECCounterSlide,
    ECDrawableStyle,
    ECGhostFlight,
    ECGraphEdge,
    ECGraphEdgeHighlightTransition,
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

export interface VisualGraphEdge {
    from: string;
    to: string;
    weight?: number;
}

export interface VisualGraphSnapshot {
    bidirectional: boolean;
    isTree: boolean;
    root?: string | null;
    nodes: string[];
    edges: VisualGraphEdge[];
    visitedNodes?: string[];
    visitedEdges?: VisualGraphEdge[];
}

export interface VisualMemoryVar {
    name: string;
    value: VisualValueType;
    isScalar: boolean;
    scopeDepth: number;
    activePaths: number[][];
    graph?: VisualGraphSnapshot;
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

export interface FunctionCalloutSpec {
    title: string;
    lines: string[];
    activeLineOffset: number;
}

export const SWAP_STEP_DURATION_MS = 480;
export const SWAP_STEP_OFFSET_MS = 540;

const CELL_SIZE = 72;
const INDEX_SEG_HEIGHT = 20;
const INDEX_SEG_WIDTH = 22;
const CELL_SPACING = 10;
const CONTAINER_PAD = 8;
const NESTED_PAD = 6;
const LABEL_OFFSET_Y = 10;
const LABEL_HEIGHT = 16;
const CONTAINER_RADIUS = 0;
const CELL_RADIUS = 0;
const MEMORY_GAP_X = 48;
const MEMORY_GAP_Y = 72;
const MAX_ROW_WIDTH = 780;
const FILE_PAD_X = 32;
const FILE_PAD_TOP = 38;
const FILE_PAD_BOTTOM = 28;
const FILE_FILL_ALPHA = 0.28;
const STATUS_OFFSET_Y = 26;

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
    slots: Map<string, BoxEntityRef>;
    indexBoxes: Entity[];
}

const GRAPH_NODE_RADIUS = 24;
const GRAPH_PAD = 34;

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
    slotMap: Map<string, Entity>;
    indexEntities: Entity[];
    activeKeys: Set<string>;
    graph?: VisualGraphSnapshot;
    nodeMap?: Map<string, Entity>;
    edgeMap?: Map<string, Entity>;
    visitedNodes?: Set<string>;
    visitedEdges?: Set<string>;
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
    private fileName = "main.yasl";
    private fileBounds: { x: number; y: number; width: number; height: number } | null = null;
    private fileFrameEntity?: Entity;
    private fileLabelEntity?: Entity;
    private statusEntity?: Entity;
    private lastStatusText = "";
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

    setFileName(name: string): void {
        this.fileName = name;
        if (this.world && this.fileLabelEntity) {
            const text = this.world.getComponent(this.fileLabelEntity, ECText);
            if (text) text.text = name;
        }
    }

    getFileBounds(): { x: number; y: number; width: number; height: number } | null {
        return this.fileBounds ? { ...this.fileBounds } : null;
    }

    setOperationStatus(text: string, delayMs = 0): void {
        if (!this.world || !this.fileBounds) return;
        const trimmed = text.trim();
        if (!trimmed) return;

        const targetX = this.fileBounds.x;
        const targetY = this.fileBounds.y + this.fileBounds.height * 0.5 + STATUS_OFFSET_Y;

        if (!this.statusEntity) {
            const entity = this.world.createEntity();
            this.world.addComponent(entity, new ECPosition(targetX, targetY + 8))
                .addComponent(entity, new ECText(trimmed, 13, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(entity, new ECTextColor(undefined, "textPrimary"))
                .addComponent(entity, new ECZOrder(190))
                .addComponent(entity, new ECOpacity(0))
                .addComponent(entity, new ECOpacityTransition(0, 1, 220, delayMs))
                .addComponent(entity, new ECMoveTo(new Vector2D(targetX, targetY + 8), new Vector2D(targetX, targetY), 220, Easings.easeInOutCubic, delayMs));
            this.statusEntity = entity;
            this.lastStatusText = trimmed;
            return;
        }

        const textComp = this.world.getComponent(this.statusEntity, ECText);
        if (textComp) textComp.text = trimmed;
        const pos = this.world.getComponent(this.statusEntity, ECPosition);
        if (trimmed !== this.lastStatusText) {
            this.lastStatusText = trimmed;
            this.world.addComponent(this.statusEntity, new ECOpacity(0));
            this.world.addComponent(this.statusEntity, new ECOpacityTransition(0, 1, 220, delayMs));
            if (pos) {
                pos.set(targetX, targetY + 8);
                this.world.addComponent(
                    this.statusEntity,
                    new ECMoveTo(new Vector2D(targetX, targetY + 8), new Vector2D(targetX, targetY), 220, Easings.easeInOutCubic, delayMs),
                );
            }
        } else if (pos) {
            this.world.addComponent(
                this.statusEntity,
                new ECMoveTo(pos.copy(), new Vector2D(targetX, targetY), 220, Easings.easeInOutCubic),
            );
        }
    }

    focusOnTargets(targets: ValueTarget[]): number {
        if (!this.world || targets.length === 0) return 0;
        const camera = this.world.getResource(ERCamera);
        if (!camera) return 0;

        let sumX = 0;
        let sumY = 0;
        let count = 0;
        for (const target of targets) {
            const entity = this.resolveTargetAnchor(target);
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

    setGraph(
        name: string,
        snapshot: VisualGraphSnapshot,
        options?: {
            animate?: boolean;
            activeNode?: string;
            activeEdge?: { from: string; to: string };
            operationLabel?: string;
            focusCamera?: boolean;
        },
    ): number {
        if (!this.world) return 0;
        const shouldAnimateLayout = options?.animate ?? true;
        const existing = this.boxes.get(name);
        const prevX = existing?.worldX;
        const prevY = existing?.worldY;
        const prevNodePositions = new Map<string, Vector2D>();
        const prevVisitedNodes = existing?.visitedNodes ? new Set(existing.visitedNodes) : new Set<string>();
        const prevVisitedEdges = existing?.visitedEdges ? new Set(existing.visitedEdges) : new Set<string>();
        const hadExisting = existing !== undefined;

        if (existing?.nodeMap) {
            for (const [id, entity] of existing.nodeMap.entries()) {
                const pos = this.world.getComponent(entity, ECPosition);
                if (pos) {
                    prevNodePositions.set(id, pos.copy());
                }
            }
        }

        // Compute new force-directed layout before mutating entities so removed nodes can spring back.
        const layout = computeForceDirectedLayout(snapshot.nodes, snapshot.edges, {
            isTree: snapshot.isTree,
            root: snapshot.root,
            nodeRadius: GRAPH_NODE_RADIUS,
        });
        const newNodeSet = new Set(snapshot.nodes);

        if (existing) {
            if (shouldAnimateLayout && existing.nodeMap) {
                // Fade out removed nodes and spring them toward a surviving neighbor.
                for (const [id, entity] of existing.nodeMap.entries()) {
                    if (newNodeSet.has(id)) continue;
                    const pos = this.world.getComponent(entity, ECPosition);
                    if (pos) {
                        const neighborId = this.findNeighborInSnapshot(id, existing.graph?.edges ?? [], newNodeSet);
                        const targetPos = neighborId && layout.positions.has(neighborId)
                            ? new Vector2D(
                                (prevX ?? 0) + layout.positions.get(neighborId)!.x,
                                (prevY ?? 0) + layout.positions.get(neighborId)!.y,
                            )
                            : pos.copy();
                        this.world.addComponent(
                            entity,
                            new ECMoveTo(pos.copy(), targetPos, 320, Easings.easeInCubic),
                        );
                    }
                    this.fadeEntityOut(entity, 280);
                }
                // Remove old non-exiting entities immediately so we replace them cleanly with the updated layout.
                const keepFading = new Set<Entity>();
                for (const [id, entity] of existing.nodeMap.entries()) {
                    if (!newNodeSet.has(id)) keepFading.add(entity);
                }
                const toDelete = existing.entities.map(r => r.entity).filter(e => !keepFading.has(e));
                if (toDelete.length > 0) {
                    this.world.deleteEntities(...toDelete);
                }
            } else {
                this.destroyBox(existing, false);
            }
            this.boxes.delete(name);
        } else {
            this.boxOrder.push(name);
        }

        const mergedSnapshot = cloneGraphSnapshot(snapshot);
        const box = this.buildGraphBox(name, mergedSnapshot, layout);
        box.isNew = !hadExisting;
        // Preserve visited state when graph updates omit explicit visited arrays.
        if (snapshot.visitedNodes === undefined && prevVisitedNodes.size > 0) {
            box.visitedNodes = prevVisitedNodes;
        }
        if (snapshot.visitedEdges === undefined && prevVisitedEdges.size > 0) {
            box.visitedEdges = prevVisitedEdges;
        }
        this.boxes.set(name, box);

        if (prevX !== undefined && prevY !== undefined) {
            this.placeBoxAt(box, prevX, prevY, false);
        }

        this.layoutMemorySpace(shouldAnimateLayout);

        let delayMs = 0;
        if (options?.focusCamera) {
            delayMs = this.focusOnTargets([{ name, path: [] }]);
        }

        // Spring animation: existing nodes bounce to new equilibrium; new nodes pop out from their parent/neighbor.
        if (hadExisting && shouldAnimateLayout && box.nodeMap) {
            for (const [id, entity] of box.nodeMap.entries()) {
                const pos = this.world.getComponent(entity, ECPosition);
                if (!pos) continue;
                const targetPos = pos.copy();
                const prevPos = prevNodePositions.get(id);
                if (prevPos) {
                    if (Math.hypot(prevPos.x - targetPos.x, prevPos.y - targetPos.y) > 0.5) {
                        pos.set(prevPos.x, prevPos.y);
                        this.world.addComponent(
                            entity,
                            new ECMoveTo(prevPos.copy(), targetPos, 460, Easings.easeOutBack, delayMs),
                        );
                    }
                } else {
                    const anchorId = this.findNeighborInSnapshot(id, snapshot.edges, new Set(prevNodePositions.keys()));
                    const startPos = anchorId && prevNodePositions.has(anchorId)
                        ? prevNodePositions.get(anchorId)!.copy()
                        : new Vector2D(box.worldX, box.worldY);
                    pos.set(startPos.x, startPos.y);
                    this.world.addComponent(entity, new ECOpacity(0));
                    this.world.addComponent(entity, new ECOpacityTransition(0, 1, 240, delayMs));
                    this.world.addComponent(
                        entity,
                        new ECMoveTo(startPos, targetPos, 480, Easings.easeOutBack, delayMs),
                    );
                }
            }
        } else if (!hadExisting && shouldAnimateLayout) {
            this.fadeBoxIn(box, 220, delayMs);
        }

        if (options?.activeNode && box.nodeMap) {
            const nodeEntity = box.nodeMap.get(options.activeNode);
            if (nodeEntity) {
                this.setEntityHighlighted(nodeEntity, true);
                box.activeKeys.add(`node:${options.activeNode}`);
            }
        }
        if (options?.activeEdge && box.edgeMap) {
            const edgeEntity = this.findEdgeEntity(box, options.activeEdge.from, options.activeEdge.to);
            if (edgeEntity) {
                const edgeComp = this.world.getComponent(edgeEntity, ECGraphEdge);
                if (edgeComp) {
                    edgeComp.highlighted = true;
                    edgeComp.operationLabel = options.operationLabel ?? "";
                    if (shouldAnimateLayout) {
                        const fromEnt = box.nodeMap?.get(options.activeEdge.from);
                        edgeComp.highlightProgress = 0;
                        edgeComp.highlightFromStart = fromEnt ? edgeComp.fromEntity === fromEnt : true;
                        this.world.addComponent(
                            edgeEntity,
                            new ECGraphEdgeHighlightTransition(420, delayMs, Easings.easeInOutCubic),
                        );
                    }
                }
            }
        }

        this.applyPersistentGraphHighlights(box);

        return delayMs;
    }

    animateGraphUntraverse(
        name: string,
        fromId: string,
        toId: string,
        prevSnapshot: VisualGraphSnapshot,
        options?: { durationMs?: number },
    ): void {
        if (!this.world) return;
        const box = this.boxes.get(name);
        if (!box || !box.nodeMap || !box.graph) {
            this.setGraph(name, prevSnapshot, { animate: false });
            return;
        }

        const nextVisitedNodes = new Set(prevSnapshot.visitedNodes ?? []);
        const nextVisitedEdges = new Set(
            (prevSnapshot.visitedEdges ?? []).map(e => edgeKey(e.from, e.to, prevSnapshot.bidirectional)),
        );
        box.visitedNodes = nextVisitedNodes;
        box.visitedEdges = nextVisitedEdges;

        const edgeEntity = this.findEdgeEntity(box, fromId, toId);
        const keepEdge = nextVisitedEdges.has(edgeKey(fromId, toId, box.graph.bidirectional));
        if (edgeEntity && !keepEdge) {
            const edgeComp = this.world.getComponent(edgeEntity, ECGraphEdge);
            if (edgeComp) {
                const fromEnt = box.nodeMap.get(fromId);
                const startProgress = edgeComp.highlightProgress > 0 && edgeComp.highlightProgress < 1
                    ? edgeComp.highlightProgress
                    : 1;
                edgeComp.highlighted = true;
                edgeComp.highlightProgress = startProgress;
                edgeComp.highlightFromStart = fromEnt ? edgeComp.fromEntity === fromEnt : true;
                edgeComp.operationLabel = "";
                const durationMs = Math.max(120, Math.round((options?.durationMs ?? 420) * startProgress));
                this.world.removeComponent(edgeEntity, ECGraphEdgeHighlightTransition);
                this.world.addComponent(
                    edgeEntity,
                    new ECGraphEdgeHighlightTransition(durationMs, 0, Easings.easeInOutCubic, () => {
                        for (const id of [fromId, toId]) {
                            if (!box.visitedNodes?.has(id)) {
                                const ent = box.nodeMap?.get(id);
                                if (ent) this.setEntityHighlighted(ent, false);
                            }
                        }
                    }, true),
                );
                return;
            }
        }

        for (const id of [fromId, toId]) {
            if (!nextVisitedNodes.has(id)) {
                const ent = box.nodeMap.get(id);
                if (ent) this.setEntityHighlighted(ent, false);
            }
        }
    }

    animateGraphTraverse(
        name: string,
        fromId: string,
        toId: string,
        operation: string,
        snapshot?: VisualGraphSnapshot,
        options?: { delayMs?: number; durationMs?: number; focusCamera?: boolean },
    ): number {
        if (!this.world) return 0;
        if (!this.boxes.has(name) && snapshot) {
            this.setGraph(name, snapshot, { animate: false });
        }
        const box = this.boxes.get(name);
        if (!box || !box.nodeMap) return 0;

        this.clearGraphHighlights(box, false);

        let delayMs = options?.delayMs ?? 0;
        if (options?.focusCamera) {
            delayMs = this.focusOnTargets([{ name, path: [] }]);
        }

        if (snapshot?.visitedNodes) {
            for (const id of snapshot.visitedNodes) {
                box.visitedNodes?.add(id);
            }
        }
        if (snapshot?.visitedEdges && box.graph) {
            for (const e of snapshot.visitedEdges) {
                box.visitedEdges?.add(edgeKey(e.from, e.to, box.graph.bidirectional));
            }
        }

        box.visitedNodes?.add(fromId);
        box.visitedNodes?.add(toId);
        if (box.graph) {
            box.visitedEdges?.add(edgeKey(fromId, toId, box.graph.bidirectional));
        }

        const fromEntity = box.nodeMap.get(fromId);
        const toEntity = box.nodeMap.get(toId);
        if (fromEntity) {
            this.setEntityHighlighted(fromEntity, true);
            box.activeKeys.add(`node:${fromId}`);
        }

        const edgeEntity = this.findEdgeEntity(box, fromId, toId);
        if (edgeEntity) {
            const edgeComp = this.world.getComponent(edgeEntity, ECGraphEdge);
            if (edgeComp) {
                const alreadyHighlighted = edgeComp.highlighted && edgeComp.highlightProgress >= 1;
                edgeComp.highlighted = true;
                edgeComp.operationLabel = operation;
                if (!alreadyHighlighted) {
                    edgeComp.highlightProgress = 0;
                    edgeComp.highlightFromStart = fromEntity ? edgeComp.fromEntity === fromEntity : true;
                    const durationMs = options?.durationMs ?? 420;
                    this.world.addComponent(
                        edgeEntity,
                        new ECGraphEdgeHighlightTransition(durationMs, delayMs, Easings.easeInOutCubic, () => {
                            if (toEntity) {
                                this.setEntityHighlighted(toEntity, true);
                                box.activeKeys.add(`node:${toId}`);
                            }
                        }),
                    );
                } else if (toEntity) {
                    this.setEntityHighlighted(toEntity, true);
                    box.activeKeys.add(`node:${toId}`);
                }
            }
        } else if (toEntity) {
            this.setEntityHighlighted(toEntity, true);
            box.activeKeys.add(`node:${toId}`);
        }

        // Apply persistent highlights for previously visited nodes/edges without prematurely lighting toEntity mid-sweep.
        if (box.nodeMap && box.visitedNodes) {
            for (const [id, entity] of box.nodeMap.entries()) {
                if (id === toId && edgeEntity) continue;
                if (box.visitedNodes.has(id)) {
                    this.setEntityHighlighted(entity, true);
                    box.activeKeys.add(`node:${id}`);
                }
            }
        }
        if (box.edgeMap && box.visitedEdges) {
            for (const [key, entity] of box.edgeMap.entries()) {
                if (box.visitedEdges.has(key)) {
                    const edge = this.world.getComponent(entity, ECGraphEdge);
                    if (edge) edge.highlighted = true;
                }
            }
        }

        return delayMs;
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
        for (const box of this.boxes.values()) {
            if (box.graph) {
                this.clearGraphHighlights(box, false);
            }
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
        this.world.addComponent(
            cell,
            new ECCounterSlide(values, direction, CELL_SIZE, 420, 18, DEFAULT_CANVAS_FONT_FAMILY, Easings.easeInOutCubic, delayMs),
        );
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
        const fromCellPos = fromCell ? this.world.getComponent(fromCell, ECPosition) : undefined;
        const toCellPos = toCell ? this.world.getComponent(toCell, ECPosition) : undefined;
        const fromPos = fromCellPos ?? this.world.getComponent(fromAnchor, ECPosition);
        const toPos = toCellPos ?? this.world.getComponent(toAnchor, ECPosition);
        if (!fromPos || !toPos) return;

        // Show one clean directional arrow anchored to the full 2-segment block (or container).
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
                durationMs: SWAP_STEP_DURATION_MS,
                autoHideArrow: true,
            });
            // Step 2: arr[index2] -> arr[index1]
            this.animateCopy({ name, path: [index2] }, { name, path: [index1] }, val2, {
                delayMs: baseDelay + SWAP_STEP_OFFSET_MS,
                durationMs: SWAP_STEP_DURATION_MS,
                autoHideArrow: true,
            });
            // Step 3: tmp -> arr[index2]
            this.animateCopy({ name: tmpKey, path: [] }, { name, path: [index2] }, val1, {
                delayMs: baseDelay + SWAP_STEP_OFFSET_MS * 2,
                durationMs: SWAP_STEP_DURATION_MS,
                autoHideArrow: true,
            });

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

    showIndexLinks(link: IndexLinkSpec, delayMs = 0, clearExisting = true): void {
        if (!this.world) return;
        if (clearExisting) {
            this.clearTransientDecorations(false);
        }

        const arrBox = this.boxes.get(link.arrayName);
        if (!arrBox) return;
        const targetAnchor = arrBox.slotMap.get(String(link.index)) ?? arrBox.cellMap.get(String(link.index));
        if (!targetAnchor) return;

        const role: ArrowRole = link.role ?? "read";
        const label = role === "write" ? "write" : "read";

        if (link.indexVar && (!link.indexExpr || link.indexExpr === link.indexVar)) {
            const varBox = this.boxes.get(link.indexVar);
            const varAnchor = varBox?.containerEntity;
            if (varAnchor) {
                this.spawnArrow(varAnchor, targetAnchor, role, label, delayMs);
            }
            return;
        }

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
            this.spawnArrow(exprAnchor, targetAnchor, role, label, delayMs);
        }
    }

    applySnapshot(vars: VisualMemoryVar[]): void {
        this.resetScene();
        for (const v of vars) {
            if (v.graph) {
                this.setGraph(v.name, v.graph, { animate: false });
            } else {
                this.setVariable(v.name, v.value, v.isScalar, v.scopeDepth, v.activePaths, { animate: false });
            }
        }
    }

    resetScene(): void {
        this.clearTransientDecorations(false);
        for (const box of this.boxes.values()) {
            this.destroyBox(box, false);
        }
        this.boxes.clear();
        this.boxOrder = [];
        this.fileBounds = null;
        this.fileFrameEntity = undefined;
        this.fileLabelEntity = undefined;
        this.statusEntity = undefined;
        this.lastStatusText = "";
        this.world?.clearAllEntities();
    }

    resetCamera(): void {
        const camera = this.world?.getResource(ERCamera);
        if (!camera) return;
        camera.cancelPan();
        camera.position.set(0, 0);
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

    private resolveTargetAnchor(target: ValueTarget): Entity | undefined {
        const box = this.boxes.get(target.name);
        if (!box) return undefined;
        const path = target.path ?? [];
        if (path.length === 0) {
            return box.containerEntity;
        }
        const key = pathKey(path);
        return box.slotMap.get(key) ?? box.cellMap.get(key) ?? box.containerEntity;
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
        const height = contentH + CONTAINER_PAD * 2;

        // Sharp container hugging the memory cells tightly (no empty dark header strip).
        const containerEntity = world.createEntity();
        world.addComponent(containerEntity, new ECPosition(0, 0))
            .addComponent(containerEntity, new ECRectangle(width, height, ECDrawableStyle.FillAndStroke, CONTAINER_RADIUS))
            .addComponent(containerEntity, new ECBackgroundColor(undefined, "surface"))
            .addComponent(containerEntity, new ECBorderColor(undefined, isTemp ? "primary" : "border"))
            .addComponent(containerEntity, ECAxisAlignedBoundingBox.fromRectangle(width, height))
            .addComponent(containerEntity, new ECZOrder(isTemp ? 12 : 0));

        // Bright variable name label sitting close above the box with NO background fill,
        // registered with an AABB so the channel router never runs a wire across it.
        const labelWidth = Math.max(18, Math.ceil(label.length * 7.8 + 4));
        const labelCenterX = -width * 0.5 + labelWidth * 0.5;
        const labelCenterY = -height * 0.5 - LABEL_OFFSET_Y;
        const labelEntity = world.createEntity();
        world.addComponent(labelEntity, new ECPosition(0, 0))
            .addComponent(
                labelEntity,
                new ECText(label, 12, DEFAULT_CANVAS_FONT_FAMILY, -labelWidth * 0.5, 0, "left"),
            )
            .addComponent(labelEntity, new ECTextColor(undefined, isTemp ? "primary" : "textPrimary"))
            .addComponent(labelEntity, ECAxisAlignedBoundingBox.fromRectangle(labelWidth, LABEL_HEIGHT))
            .addComponent(labelEntity, new ECZOrder(110));

        const entities: BoxEntityRef[] = [
            { entity: containerEntity, localX: 0, localY: 0 },
            { entity: labelEntity, localX: labelCenterX, localY: labelCenterY },
        ];
        const cellMap = new Map<string, Entity>();
        const slotMap = new Map<string, Entity>();
        for (const [key, ref] of inner.cells.entries()) {
            cellMap.set(key, ref.entity);
        }
        for (const [key, ref] of inner.slots.entries()) {
            slotMap.set(key, ref.entity);
        }
        for (const ref of inner.entities) {
            entities.push({ entity: ref.entity, localX: ref.localX, localY: ref.localY });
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
            slotMap,
            indexEntities: inner.indexBoxes,
            activeKeys: new Set<string>(),
        };
    }

    /**
     * Builds a 2-segment array element block when an index is provided:
     * - Big top segment (72x72) containing the value.
     * - Small attached segment containing the index (below for horizontal, left for vertical).
     * - Unified slot bounds entity wrapping both segments so arrows never cross index text.
     */
    private buildElementBlock(
        value: VisualValueType,
        path: number[],
        indexLabel: string | null,
        indexSide: "bottom" | "left",
    ): BuiltNode {
        const world = this.world!;
        const hasIndex = indexLabel !== null && this.showArrayIndices;

        const blockW = hasIndex && indexSide === "left" ? CELL_SIZE + INDEX_SEG_WIDTH : CELL_SIZE;
        const blockH = hasIndex && indexSide === "bottom" ? CELL_SIZE + INDEX_SEG_HEIGHT : CELL_SIZE;

        const valLocalX = hasIndex && indexSide === "left" ? INDEX_SEG_WIDTH * 0.5 : 0;
        const valLocalY = hasIndex && indexSide === "bottom" ? -INDEX_SEG_HEIGHT * 0.5 : 0;

        const cellEntity = world.createEntity();
        world.addComponent(cellEntity, new ECPosition(0, 0))
            .addComponent(cellEntity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke, CELL_RADIUS))
            .addComponent(cellEntity, new ECBackgroundColor(undefined, "surface"))
            .addComponent(cellEntity, new ECBorderColor(undefined, "border"))
            .addComponent(cellEntity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
            .addComponent(cellEntity, new ECText(formatCellValue(value), 18, DEFAULT_CANVAS_FONT_FAMILY))
            .addComponent(cellEntity, new ECTextColor(undefined, "textPrimary"))
            .addComponent(cellEntity, new ECZOrder(102));

        const entities: BoxEntityRef[] = [
            { entity: cellEntity, localX: valLocalX, localY: valLocalY },
        ];
        const indexBoxes: Entity[] = [];

        if (hasIndex) {
            const idxW = indexSide === "bottom" ? CELL_SIZE : INDEX_SEG_WIDTH;
            const idxH = indexSide === "bottom" ? INDEX_SEG_HEIGHT : CELL_SIZE;
            const idxLocalX = indexSide === "left" ? -CELL_SIZE * 0.5 : 0;
            const idxLocalY = indexSide === "bottom" ? CELL_SIZE * 0.5 : 0;

            const idxEntity = world.createEntity();
            world.addComponent(idxEntity, new ECPosition(0, 0))
                .addComponent(idxEntity, new ECRectangle(idxW, idxH, ECDrawableStyle.FillAndStroke, CELL_RADIUS))
                .addComponent(idxEntity, new ECBackgroundColor(undefined, "background"))
                .addComponent(idxEntity, new ECBorderColor(undefined, "border"))
                .addComponent(idxEntity, ECAxisAlignedBoundingBox.fromRectangle(idxW, idxH))
                .addComponent(idxEntity, new ECText(indexLabel, 11, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(idxEntity, new ECTextColor(undefined, "textSecondary"))
                .addComponent(idxEntity, new ECZOrder(101));

            entities.push({ entity: idxEntity, localX: idxLocalX, localY: idxLocalY });
            indexBoxes.push(idxEntity);
        }

        // Invisible unified slot bounds entity wrapping both segments for wire routing & obstacles.
        const slotEntity = world.createEntity();
        world.addComponent(slotEntity, new ECPosition(0, 0))
            .addComponent(slotEntity, ECAxisAlignedBoundingBox.fromRectangle(blockW, blockH))
            .addComponent(slotEntity, new ECZOrder(100));
        entities.push({ entity: slotEntity, localX: 0, localY: 0 });

        const key = pathKey(path);
        const valRef: BoxEntityRef = { entity: cellEntity, localX: valLocalX, localY: valLocalY };
        const slotRef: BoxEntityRef = { entity: slotEntity, localX: 0, localY: 0 };

        return {
            width: blockW,
            height: blockH,
            entities,
            cells: new Map([[key, valRef]]),
            slots: new Map([[key, slotRef]]),
            indexBoxes,
        };
    }

    private buildRecursiveNode(
        value: VisualValueType,
        depth: number,
        path: number[],
        showIndexForChildren: boolean,
        selfIndexLabel: string | null = null,
        selfIndexSide: "bottom" | "left" = "bottom",
    ): BuiltNode {
        const world = this.world!;

        if (!Array.isArray(value)) {
            return this.buildElementBlock(value, path, selfIndexLabel, selfIndexSide);
        }

        if (value.length === 0) {
            return this.buildElementBlock("[]", path, selfIndexLabel, selfIndexSide);
        }

        // Depth 0 is Horizontal; depth 1 is Vertical; depth 2 is Horizontal...
        const isHorizontal = depth % 2 === 0;
        const childIndexSide: "bottom" | "left" = isHorizontal ? "bottom" : "left";
        const children: BuiltNode[] = [];
        for (let i = 0; i < value.length; i++) {
            const childVal = value[i]!;
            const isChildScalar = !Array.isArray(childVal);
            children.push(
                this.buildRecursiveNode(
                    childVal,
                    depth + 1,
                    [...path, i],
                    true,
                    showIndexForChildren && isChildScalar ? String(i) : null,
                    childIndexSide,
                ),
            );
        }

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

        const innerW = isHorizontal ? totalSpan : maxCross;
        const innerH = isHorizontal ? maxCross : totalSpan;
        const pad = depth > 0 ? NESTED_PAD : 0;
        const width = innerW + pad * 2;
        const height = innerH + pad * 2;

        const entities: BoxEntityRef[] = [];
        const cells = new Map<string, BoxEntityRef>();
        const slots = new Map<string, BoxEntityRef>();
        const indexBoxes: Entity[] = [];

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
            const childCenterX = isHorizontal ? cursor + span * 0.5 : 0;
            const childCenterY = isHorizontal ? 0 : cursor + span * 0.5;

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
            for (const [key, ref] of child.slots.entries()) {
                slots.set(key, {
                    entity: ref.entity,
                    localX: childCenterX + ref.localX,
                    localY: childCenterY + ref.localY,
                });
            }
            indexBoxes.push(...child.indexBoxes);

            cursor += span + CELL_SPACING;
        }

        return { width, height, entities, cells, slots, indexBoxes };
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

        this.updateFileFrame(animate);
    }

    private updateFileFrame(animate: boolean): void {
        if (!this.world) return;
        if (this.boxOrder.length === 0) {
            if (this.fileFrameEntity) {
                this.world.deleteEntity(this.fileFrameEntity);
                this.fileFrameEntity = undefined;
            }
            if (this.fileLabelEntity) {
                this.world.deleteEntity(this.fileLabelEntity);
                this.fileLabelEntity = undefined;
            }
            if (this.statusEntity) {
                this.world.deleteEntity(this.statusEntity);
                this.statusEntity = undefined;
                this.lastStatusText = "";
            }
            this.fileBounds = null;
            return;
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const name of this.boxOrder) {
            const box = this.boxes.get(name);
            if (!box) continue;
            minX = Math.min(minX, box.worldX - box.width * 0.5);
            maxX = Math.max(maxX, box.worldX + box.width * 0.5);
            minY = Math.min(minY, box.worldY - box.height * 0.5);
            maxY = Math.max(maxY, box.worldY + box.height * 0.5);
        }

        const frameMinX = minX - FILE_PAD_X;
        const frameMaxX = maxX + FILE_PAD_X;
        const frameMinY = minY - FILE_PAD_TOP;
        const frameMaxY = maxY + FILE_PAD_BOTTOM;
        const width = frameMaxX - frameMinX;
        const height = frameMaxY - frameMinY;
        const centerX = (frameMinX + frameMaxX) * 0.5;
        const centerY = (frameMinY + frameMaxY) * 0.5;

        this.fileBounds = { x: centerX, y: centerY, width, height };

        if (!this.fileFrameEntity) {
            const frame = this.world.createEntity();
            this.world.addComponent(frame, new ECPosition(centerX, centerY))
                .addComponent(frame, new ECRectangle(width, height, ECDrawableStyle.FillAndStroke, CONTAINER_RADIUS, FILE_FILL_ALPHA))
                .addComponent(frame, new ECBackgroundColor(undefined, "surface"))
                .addComponent(frame, new ECBorderColor(undefined, "border"))
                .addComponent(frame, new ECZOrder(-20));
            this.fileFrameEntity = frame;
        } else {
            const rect = this.world.getComponent(this.fileFrameEntity, ECRectangle);
            if (rect) {
                rect.width = width;
                rect.height = height;
            }
            const pos = this.world.getComponent(this.fileFrameEntity, ECPosition);
            if (pos) {
                if (animate) {
                    this.world.addComponent(
                        this.fileFrameEntity,
                        new ECMoveTo(pos.copy(), new Vector2D(centerX, centerY), 260, Easings.easeInOutCubic),
                    );
                } else {
                    pos.set(centerX, centerY);
                }
            }
        }

        const labelX = frameMinX;
        const labelY = frameMinY - 12;
        if (!this.fileLabelEntity) {
            const label = this.world.createEntity();
            this.world.addComponent(label, new ECPosition(labelX, labelY))
                .addComponent(label, new ECText(this.fileName, 12, DEFAULT_CANVAS_FONT_FAMILY, 0, 0, "left"))
                .addComponent(label, new ECTextColor(undefined, "textPrimary"))
                .addComponent(label, new ECZOrder(110));
            this.fileLabelEntity = label;
        } else {
            const pos = this.world.getComponent(this.fileLabelEntity, ECPosition);
            if (pos) {
                if (animate) {
                    this.world.addComponent(
                        this.fileLabelEntity,
                        new ECMoveTo(pos.copy(), new Vector2D(labelX, labelY), 260, Easings.easeInOutCubic),
                    );
                } else {
                    pos.set(labelX, labelY);
                }
            }
        }

        if (this.statusEntity) {
            const pos = this.world.getComponent(this.statusEntity, ECPosition);
            const targetY = centerY + height * 0.5 + STATUS_OFFSET_Y;
            if (pos && (Math.abs(pos.x - centerX) > 1 || Math.abs(pos.y - targetY) > 1)) {
                this.world.addComponent(
                    this.statusEntity,
                    new ECMoveTo(pos.copy(), new Vector2D(centerX, targetY), 220, Easings.easeInOutCubic),
                );
            }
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

    private buildGraphBox(
        name: string,
        snapshot: VisualGraphSnapshot,
        precomputedLayout?: { positions: Map<string, Vector2D>; width: number; height: number },
    ): VMemoryBox {
        const world = this.world!;
        const layout = precomputedLayout ?? computeForceDirectedLayout(snapshot.nodes, snapshot.edges, {
            isTree: snapshot.isTree,
            root: snapshot.root,
            nodeRadius: GRAPH_NODE_RADIUS,
        });

        const width = Math.max(180, layout.width + GRAPH_PAD * 2);
        const height = Math.max(140, layout.height + GRAPH_PAD * 2);

        const containerEntity = world.createEntity();
        world.addComponent(containerEntity, new ECPosition(0, 0))
            .addComponent(containerEntity, new ECRectangle(width, height, ECDrawableStyle.FillAndStroke, CONTAINER_RADIUS))
            .addComponent(containerEntity, new ECBackgroundColor(undefined, "surface"))
            .addComponent(containerEntity, new ECBorderColor(undefined, "border"))
            .addComponent(containerEntity, ECAxisAlignedBoundingBox.fromRectangle(width, height))
            .addComponent(containerEntity, new ECZOrder(0));

        const labelWidth = Math.max(18, Math.ceil(name.length * 7.8 + 4));
        const labelCenterX = -width * 0.5 + labelWidth * 0.5;
        const labelCenterY = -height * 0.5 - LABEL_OFFSET_Y;
        const labelEntity = world.createEntity();
        world.addComponent(labelEntity, new ECPosition(0, 0))
            .addComponent(labelEntity, new ECText(name, 12, DEFAULT_CANVAS_FONT_FAMILY, -labelWidth * 0.5, 0, "left"))
            .addComponent(labelEntity, new ECTextColor(undefined, "textPrimary"))
            .addComponent(labelEntity, ECAxisAlignedBoundingBox.fromRectangle(labelWidth, LABEL_HEIGHT))
            .addComponent(labelEntity, new ECZOrder(110));

        const entities: BoxEntityRef[] = [
            { entity: containerEntity, localX: 0, localY: 0 },
            { entity: labelEntity, localX: labelCenterX, localY: labelCenterY },
        ];
        const nodeMap = new Map<string, Entity>();
        const edgeMap = new Map<string, Entity>();

        for (const nodeId of snapshot.nodes) {
            const pos = layout.positions.get(nodeId) ?? new Vector2D(0, 0);
            const nodeEntity = world.createEntity();
            world.addComponent(nodeEntity, new ECPosition(pos.x, pos.y))
                .addComponent(nodeEntity, new ECCircle(GRAPH_NODE_RADIUS, ECDrawableStyle.FillAndStroke))
                .addComponent(nodeEntity, new ECBackgroundColor(undefined, "surface"))
                .addComponent(nodeEntity, new ECBorderColor(undefined, "border"))
                .addComponent(nodeEntity, new ECText(nodeId, 13, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(nodeEntity, new ECTextColor(undefined, "textPrimary"))
                .addComponent(nodeEntity, new ECZOrder(102));
            entities.push({ entity: nodeEntity, localX: pos.x, localY: pos.y });
            nodeMap.set(nodeId, nodeEntity);
        }

        const directed = !snapshot.bidirectional || snapshot.isTree;
        for (const edge of snapshot.edges) {
            const fromEntity = nodeMap.get(edge.from);
            const toEntity = nodeMap.get(edge.to);
            if (!fromEntity || !toEntity) continue;
            const edgeEntity = world.createEntity();
            world.addComponent(edgeEntity, new ECGraphEdge(fromEntity, toEntity, directed, edge.weight, false, ""))
                .addComponent(edgeEntity, new ECZOrder(50));
            entities.push({ entity: edgeEntity, localX: 0, localY: 0 });
            edgeMap.set(edgeKey(edge.from, edge.to, snapshot.bidirectional), edgeEntity);
        }

        return {
            name,
            label: name,
            value: null,
            isScalar: false,
            scopeDepth: 0,
            isTemp: false,
            width,
            height,
            worldX: 0,
            worldY: 0,
            isNew: true,
            containerEntity,
            entities,
            cellMap: new Map(),
            slotMap: new Map(),
            indexEntities: [],
            activeKeys: new Set(),
            graph: snapshot,
            nodeMap,
            edgeMap,
            visitedNodes: new Set(snapshot.visitedNodes ?? []),
            visitedEdges: new Set(
                (snapshot.visitedEdges ?? []).map(e => edgeKey(e.from, e.to, snapshot.bidirectional)),
            ),
        };
    }

    private findNeighborInSnapshot(
        nodeId: string,
        edges: VisualGraphEdge[],
        allowed: Set<string>,
    ): string | undefined {
        for (const edge of edges) {
            if (edge.to === nodeId && allowed.has(edge.from)) return edge.from;
            if (edge.from === nodeId && allowed.has(edge.to)) return edge.to;
        }
        return undefined;
    }

    private findEdgeEntity(box: VMemoryBox, fromId: string, toId: string): Entity | undefined {
        if (!box.edgeMap || !box.graph) return undefined;
        return box.edgeMap.get(edgeKey(fromId, toId, box.graph.bidirectional))
            ?? box.edgeMap.get(edgeKey(fromId, toId, true));
    }

    private applyPersistentGraphHighlights(box: VMemoryBox): void {
        if (!this.world || !box.graph) return;
        if (box.nodeMap && box.visitedNodes) {
            for (const [id, entity] of box.nodeMap.entries()) {
                if (box.visitedNodes.has(id)) {
                    this.setEntityHighlighted(entity, true);
                    box.activeKeys.add(`node:${id}`);
                }
            }
        }
        if (box.edgeMap && box.visitedEdges) {
            for (const [key, entity] of box.edgeMap.entries()) {
                if (box.visitedEdges.has(key)) {
                    const edge = this.world.getComponent(entity, ECGraphEdge);
                    if (edge) {
                        edge.highlighted = true;
                    }
                }
            }
        }
    }

    private clearGraphHighlights(box: VMemoryBox, includeVisited = false): void {
        if (!this.world) return;
        if (includeVisited) {
            box.visitedNodes?.clear();
            box.visitedEdges?.clear();
        }
        if (box.nodeMap) {
            for (const [id, entity] of box.nodeMap.entries()) {
                const keep = !includeVisited && Boolean(box.visitedNodes?.has(id));
                this.setEntityHighlighted(entity, keep);
            }
        }
        if (box.edgeMap) {
            for (const [key, entity] of box.edgeMap.entries()) {
                const edge = this.world.getComponent(entity, ECGraphEdge);
                if (edge) {
                    const keep = !includeVisited && Boolean(box.visitedEdges?.has(key));
                    edge.highlighted = keep;
                    edge.operationLabel = "";
                }
            }
        }
        if (includeVisited) {
            box.activeKeys.clear();
        }
    }

    private clearBoxHighlights(box: VMemoryBox): void {
        if (box.graph) {
            this.clearGraphHighlights(box, false);
            return;
        }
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

function edgeKey(from: string, to: string, bidirectional: boolean): string {
    return bidirectional ? [from, to].sort().join("\0") : `${from}\0${to}`;
}

function cloneGraphSnapshot(snapshot: VisualGraphSnapshot): VisualGraphSnapshot {
    return {
        bidirectional: snapshot.bidirectional,
        isTree: snapshot.isTree,
        root: snapshot.root,
        nodes: [...snapshot.nodes],
        edges: snapshot.edges.map(e => (e.weight !== undefined ? { from: e.from, to: e.to, weight: e.weight } : { from: e.from, to: e.to })),
        visitedNodes: snapshot.visitedNodes ? [...snapshot.visitedNodes] : undefined,
        visitedEdges: snapshot.visitedEdges ? snapshot.visitedEdges.map(e => ({ from: e.from, to: e.to })) : undefined,
    };
}
