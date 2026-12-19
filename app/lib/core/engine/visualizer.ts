import type { YNativeValueWrapper } from "../yasl";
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

type VValueType = null | boolean | string | number | VValueType[];

const CELL_SIZE = 100;
const CELL_SPACING = 10;
const INDEX_OFFSET_Y = CELL_SIZE / 2 + 18;

// Visual array
interface VObject {
    spawn(): void;

    kill(): void;
}

class VArray implements VObject {
    private layout?: Entity;
    private children: Entity[] = [];
    private itemEntities: Entity[] = [];
    private activeIndices: number[] = [];
    private stackLayout?: ECStackLayout;

    constructor(private internalArr: VValueType[], private world: World, private name = "unknown") {
    }

    spawn(): void {
        this.stackLayout = new ECStackLayout(this.name, ECStackLayoutDirection.Horizontal, CELL_SPACING);
        this.layout = this.world.createEntity();
        this.world.addComponent(this.layout, new ECPosition(0, 0))
            .addComponent(this.layout, this.stackLayout);

        const totalWidth = this.internalArr.length * CELL_SIZE + Math.max(0, this.internalArr.length - 1) * CELL_SPACING;
        let slotX = -totalWidth / 2 + CELL_SIZE / 2;

        for (let i = 0; i < this.internalArr.length; i++) {
            const el = this.internalArr[i]!;
            const elEntity = this.world.createEntity();
            this.world.addComponent(elEntity, new ECPosition(slotX, 0))
                .addComponent(elEntity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.FillAndStroke))
                .addComponent(elEntity, new ECBackgroundColor(undefined, "surface"))
                .addComponent(elEntity, new ECBorderColor(undefined, "border"))
                .addComponent(elEntity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
                .addComponent(elEntity, new ECText(el.toString(), 20, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(elEntity, new ECTextColor(undefined, "textPrimary"));

            this.stackLayout.add(elEntity);
            this.itemEntities.push(elEntity);
            this.children.push(elEntity);

            const indexEntity = this.world.createEntity();
            this.world.addComponent(indexEntity, new ECPosition(slotX, INDEX_OFFSET_Y))
                .addComponent(indexEntity, new ECText(String(i), 12, DEFAULT_CANVAS_FONT_FAMILY))
                .addComponent(indexEntity, new ECTextColor(undefined, "textSecondary"));
            this.children.push(indexEntity);

            slotX += CELL_SIZE + CELL_SPACING;
        }
    }

    kill(): void {
        if (this.layout !== undefined) this.world.deleteEntity(this.layout);
        if (this.children.length > 0) this.world.deleteEntities(...this.children);
        this.children = [];
        this.itemEntities = [];
        this.activeIndices = [];
    }

    swap(index1: number, index2: number): void {
        this.clearHighlights();
        this.stackLayout?.swap(index1, index2);

        const entityA = this.itemEntities[index1];
        const entityB = this.itemEntities[index2];
        if (entityA !== undefined && entityB !== undefined) {
            this.itemEntities[index1] = entityB;
            this.itemEntities[index2] = entityA;
            this.setHighlighted(entityA, true);
            this.setHighlighted(entityB, true);
            this.activeIndices = [index1, index2];
        }
    }

    private clearHighlights(): void {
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

class VValue implements VObject {
    constructor(private value: VValueType, private world: World, private name = "unknown") {
    }

    spawn(): void {
        const entity = this.world.createEntity();
        this.world.addComponent(entity, new ECPosition(0, 0))
            .addComponent(entity, new ECRectangle(CELL_SIZE, CELL_SIZE, ECDrawableStyle.Stroke))
            .addComponent(entity, ECAxisAlignedBoundingBox.fromRectangle(CELL_SIZE, CELL_SIZE))
            .addComponent(entity, new ECText(this.stringify()));
    }

    kill(): void {
    }

    private stringify() {
        return JSON.stringify(this.value);
    }
}

function resolveYASLArray(arr: YNativeValueWrapper[]): VValueType[] {
    const resolvedArr: VValueType[] = [];

    for (const el of arr) {
        if (!el.isArray()) resolvedArr.push(el.value as VValueType);
        else resolvedArr.push(resolveYASLArray(el.value.getArray()));
    }
    return resolvedArr;
}

export class Visualizer {
    private world?: World;
    private vobjects = new Map<string, VObject>();

    setScene(world: World, ctx: CanvasRenderingContext2D) {
        this.world = world;

        world.addSystem(new ESRender(ctx));
        world.addSystem(new KinematicsSystem());
        world.addSystem(new TransitionSystem());
        world.addSystem(new ESStackLayout());
        world.addSystem(new ESMoveTo());
        world.addSystem(new ESCamera());

        world.addResource(new ERCamera(ctx));
        world.addResource(new ERMouse(ctx));
    }

    addArray(name: string, arr: YNativeValueWrapper[]) {
        if (!this.world) {
            return;
        }
        const vArr: VValueType[] = resolveYASLArray(arr);

        const vArrObj = new VArray(vArr, this.world, name);
        this.insertObj(name, vArrObj);
    }

    resetScene(): void {
        for (const value of this.vobjects.values()) {
            value.kill();
        }

        this.vobjects.clear();
        this.world?.clearAllEntities();
    }

    swapArrayElements(name: string, index1: number, index2: number): void {
        const varr = this.vobjects.get(name);
        if (!varr) return;

        if (varr instanceof VArray) {
            varr.swap(index1, index2);
        }
    }

    private insertObj(name: string, obj: VObject) {
        if (this.vobjects.has(name)) {
            this.vobjects.get(name)?.kill();
        }
        this.vobjects.set(name, obj);
        obj.spawn();
    }
}
