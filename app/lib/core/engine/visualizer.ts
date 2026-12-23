import {
    DEFAULT_CANVAS_FONT_FAMILY,
    ECAxisAlignedBoundingBox,
    ECBackgroundColor,
    ECBorderColor,
    ECDrawableStyle,
    ECPosition,
    ECRectangle,
    ECStackLayout,
    ECStackLayoutDirection,
    ECText,
    ECTextColor,
} from "./world/components";
import type { Entity } from "./world/Entity";
import { ERCamera, ERMouse } from "./world/resources";
import { ESCamera, ESMoveTo, ESStackLayout, KinematicsSystem, ESRender, TransitionSystem } from "./world/systems";
import type { World } from "./world/World";

export type VisualValueType = null | boolean | string | number | VisualValueType[];

export interface VisualArraySnapshot {
    name: string;
    values: VisualValueType[];
    activeIndices: number[];
}

export interface ArrayHighlightState {
    name: string;
    activeIndices: number[];
}

const CELL_SIZE = 100;
const CELL_SPACING = 10;
const INDEX_OFFSET_Y = CELL_SIZE / 2 + 18;

interface VObject {
    spawn(): void;
    kill(): void;
}

class VArray implements VObject {
    private layout?: Entity;
    private children: Entity[] = [];
    private itemEntities: Entity[] = [];
    private indexEntities: Entity[] = [];
    private activeIndices: number[] = [];
    private stackLayout?: ECStackLayout;

    constructor(
        private internalArr: VisualValueType[],
        private world: World,
        private name = "unknown",
        private initialActiveIndices: number[] = [],
        private showIndices = true,
    ) {
    }

    spawn(): void {
        this.stackLayout = new ECStackLayout(this.name, ECStackLayoutDirection.Horizontal, CELL_SPACING);
        this.layout = this.world.createEntity();
        this.world.addComponent(this.layout, new ECPosition(0, 0))
            .addComponent(this.layout, this.stackLayout);

        const totalWidth = this.internalArr.length * CELL_SIZE + Math.max(0, this.internalArr.length - 1) * CELL_SPACING;
        let slotX = -totalWidth / 2 + CELL_SIZE / 2;

        for (let i = 0; i < this.internalArr.length; i++) {
            const el = this.internalArr[i];
            const elEntity = this.world.createEntity();
            this.world.addComponent(elEntity, new ECPosition(slotX, 0))
                .addComponent(elEntity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke))
                .addComponent(elEntity, new ECBackgroundColor(undefined, "surface"))
                .addComponent(elEntity, new ECBorderColor(undefined, "border"))
                .addComponent(elEntity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
                .addComponent(elEntity, new ECText(el === null || el === undefined ? "null" : String(el), 20, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(elEntity, new ECTextColor(undefined, "textPrimary"));

            this.stackLayout.add(elEntity);
            this.itemEntities.push(elEntity);
            this.children.push(elEntity);

            if (this.showIndices) {
                this.spawnIndexEntity(slotX, i);
            }

            slotX += CELL_SIZE + CELL_SPACING;
        }

        this.setActiveIndices(this.initialActiveIndices);
    }

    setShowIndices(show: boolean): void {
        if (this.showIndices === show) return;
        this.showIndices = show;
        if (!show) {
            if (this.indexEntities.length > 0) {
                this.world.deleteEntities(...this.indexEntities);
                this.children = this.children.filter((e) => !this.indexEntities.includes(e));
                this.indexEntities = [];
            }
            return;
        }
        const totalWidth = this.internalArr.length * CELL_SIZE + Math.max(0, this.internalArr.length - 1) * CELL_SPACING;
        let slotX = -totalWidth / 2 + CELL_SIZE / 2;
        for (let i = 0; i < this.internalArr.length; i++) {
            this.spawnIndexEntity(slotX, i);
            slotX += CELL_SIZE + CELL_SPACING;
        }
    }

    private spawnIndexEntity(slotX: number, index: number): void {
        const indexEntity = this.world.createEntity();
        this.world.addComponent(indexEntity, new ECPosition(slotX, INDEX_OFFSET_Y))
            .addComponent(indexEntity, new ECText(String(index), 12, DEFAULT_CANVAS_FONT_FAMILY))
            .addComponent(indexEntity, new ECTextColor(undefined, "textSecondary"));
        this.indexEntities.push(indexEntity);
        this.children.push(indexEntity);
    }

    kill(): void {
        if (this.layout !== undefined) this.world.deleteEntity(this.layout);
        if (this.children.length > 0) this.world.deleteEntities(...this.children);
        this.children = [];
        this.itemEntities = [];
        this.indexEntities = [];
        this.activeIndices = [];
    }

    swap(index1: number, index2: number, highlightIndices?: number[]): void {
        this.clearHighlights();
        this.stackLayout?.swap(index1, index2);

        const entityA = this.itemEntities[index1];
        const entityB = this.itemEntities[index2];
        if (entityA !== undefined && entityB !== undefined) {
            this.itemEntities[index1] = entityB;
            this.itemEntities[index2] = entityA;
            if (highlightIndices !== undefined) {
                this.setActiveIndices(highlightIndices);
            } else {
                this.setActiveIndices([index1, index2]);
            }
        }
    }

    setActiveIndices(indices: number[]): void {
        this.clearHighlights();
        for (const idx of indices) {
            const entity = this.itemEntities[idx];
            if (entity !== undefined) {
                this.setHighlighted(entity, true);
                this.activeIndices.push(idx);
            }
        }
    }

    clearHighlights(): void {
        for (const idx of this.activeIndices) {
            const entity = this.itemEntities[idx];
            if (entity !== undefined) {
                this.setHighlighted(entity, false);
            }
        }
        this.activeIndices = [];
    }

    private setHighlighted(entity: Entity, active: boolean): void {
        const border = this.world.getComponent(entity, ECBorderColor);
        const textColor = this.world.getComponent(entity, ECTextColor);

        if (border) border.themeKey = active ? "primary" : "border";
        if (textColor) textColor.themeKey = active ? "primary" : "textPrimary";
    }
}

export class Visualizer {
    private world?: World;
    private renderSystem?: ESRender;
    private showArrayIndices = true;
    private showDebugHud = false;
    private vobjects = new Map<string, VObject>();

    setScene(world: World, ctx: CanvasRenderingContext2D): void {
        this.world = world;
        this.renderSystem = new ESRender(ctx, { showDebugHud: this.showDebugHud });

        world.addSystem(this.renderSystem);
        world.addSystem(new KinematicsSystem());
        world.addSystem(new TransitionSystem());
        world.addSystem(new ESStackLayout());
        world.addSystem(new ESMoveTo());
        world.addSystem(new ESCamera());

        world.addResource(new ERCamera(ctx));
        world.addResource(new ERMouse(ctx));
    }

    setShowArrayIndices(show: boolean): void {
        this.showArrayIndices = show;
        for (const obj of this.vobjects.values()) {
            if (obj instanceof VArray) {
                obj.setShowIndices(show);
            }
        }
    }

    setShowDebugHud(show: boolean): void {
        this.showDebugHud = show;
        this.renderSystem?.setOptions({ showDebugHud: show });
    }

    addArray(name: string, values: VisualValueType[], activeIndices: number[] = []): void {
        if (!this.world) {
            return;
        }
        const vArrObj = new VArray(values, this.world, name, activeIndices, this.showArrayIndices);
        this.insertObj(name, vArrObj);
    }

    removeArray(name: string): void {
        const existing = this.vobjects.get(name);
        if (!existing) return;
        existing.kill();
        this.vobjects.delete(name);
    }

    applySnapshot(arrays: VisualArraySnapshot[]): void {
        this.resetScene();
        for (const arr of arrays) {
            this.addArray(arr.name, arr.values, arr.activeIndices);
        }
    }

    setHighlights(highlights: ArrayHighlightState[]): void {
        const map = new Map<string, number[]>();
        for (const entry of highlights) {
            map.set(entry.name, entry.activeIndices);
        }
        for (const [name, obj] of this.vobjects.entries()) {
            if (obj instanceof VArray) {
                obj.setActiveIndices(map.get(name) ?? []);
            }
        }
    }

    resetScene(): void {
        for (const value of this.vobjects.values()) {
            value.kill();
        }
        this.vobjects.clear();
        this.world?.clearAllEntities();
    }

    swapArrayElements(name: string, index1: number, index2: number, highlightIndices?: number[]): void {
        const varr = this.vobjects.get(name);
        if (!varr) return;

        if (varr instanceof VArray) {
            varr.swap(index1, index2, highlightIndices);
        }
    }

    private insertObj(name: string, obj: VObject): void {
        if (this.vobjects.has(name)) {
            this.vobjects.get(name)?.kill();
        }
        this.vobjects.set(name, obj);
        obj.spawn();
    }
}
