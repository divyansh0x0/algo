import { AABB } from "./AABB";
import { Size } from "./Size";
import { Vector2D } from "./Vector2D";

const MAX_DEPTH = 12;

function circleIntersectsAABB(center: Vector2D, radius: number, aabb: AABB): boolean {
    const minX = aabb.center.x - aabb.half_dimension.width;
    const maxX = aabb.center.x + aabb.half_dimension.width;
    const minY = aabb.center.y - aabb.half_dimension.height;
    const maxY = aabb.center.y + aabb.half_dimension.height;

    const closestX = Math.max(minX, Math.min(center.x, maxX));
    const closestY = Math.max(minY, Math.min(center.y, maxY));

    const dx = center.x - closestX;
    const dy = center.y - closestY;
    return dx * dx + dy * dy <= radius * radius;
}

function circleContainsPoint(center: Vector2D, radius: number, point: Vector2D): boolean {
    const dx = center.x - point.x;
    const dy = center.y - point.y;
    return dx * dx + dy * dy <= radius * radius;
}

export class QuadTreeNode {
    constructor(
        public id: string,
        public point: Vector2D,
        public mass = 1,
    ) {}
}

export class ForceQuadTree {
    static readonly FULL_ACCURACY_RADIUS = 100;
    COM: Vector2D | undefined;
    mass = 0;
    regions: ForceQuadTree[] = [];
    hasSubdivisions = false;
    boundary: AABB;
    node: QuadTreeNode | undefined;
    private readonly depth: number;
    private readonly theta: number;
    private regionName = "";

    constructor(boundary: AABB, theta = 0.7, depth = 0) {
        this.boundary = boundary;
        this.theta = theta;
        this.depth = depth;
    }

    subdivide(): void {
        const half = this.boundary.half_dimension;
        const center = this.boundary.center;
        const nextHalf = new Size(half.width * 0.5, half.height * 0.5);
        const nextDepth = this.depth + 1;

        this.regions.push(
            new ForceQuadTree(new AABB(new Vector2D(center.x + nextHalf.width, center.y - nextHalf.height), nextHalf.copy()), this.theta, nextDepth),
            new ForceQuadTree(new AABB(new Vector2D(center.x - nextHalf.width, center.y - nextHalf.height), nextHalf.copy()), this.theta, nextDepth),
            new ForceQuadTree(new AABB(new Vector2D(center.x - nextHalf.width, center.y + nextHalf.height), nextHalf.copy()), this.theta, nextDepth),
            new ForceQuadTree(new AABB(new Vector2D(center.x + nextHalf.width, center.y + nextHalf.height), nextHalf.copy()), this.theta, nextDepth),
        );
        this.hasSubdivisions = true;
    }

    insert(node: QuadTreeNode): boolean {
        if (!this.boundary.containsPoint(node.point)) {
            return false;
        }

        if (!this.node && !this.hasSubdivisions) {
            this.node = node;
            this.COM = node.point.copy();
            this.mass = node.mass;
            return true;
        }

        // Guard against coincident points causing infinite recursion.
        if (this.depth >= MAX_DEPTH) {
            const newMass = this.mass + node.mass;
            if (this.COM && newMass > 0) {
                this.COM.scale_self(this.mass)
                    .add_self(node.point.scale(node.mass))
                    .scale_self(1 / newMass);
            } else {
                this.COM = node.point.copy();
            }
            this.mass = newMass;
            return true;
        }

        if (!this.hasSubdivisions) {
            this.subdivide();
        }

        if (this.node) {
            const existing = this.node;
            this.node = undefined;
            for (const region of this.regions) {
                if (region.insert(existing)) break;
            }
        }

        let inserted = false;
        this.regionName = "";
        for (const region of this.regions) {
            if (!inserted && region.insert(node)) {
                inserted = true;
            }
            if (region.node) {
                this.regionName += region.node.id;
            }
        }

        if (inserted) {
            const newMass = this.mass + node.mass;
            if (this.COM && newMass > 0) {
                this.COM.scale_self(this.mass)
                    .add_self(node.point.scale(node.mass))
                    .scale_self(1 / newMass);
            } else {
                this.COM = node.point.copy();
            }
            this.mass = newMass;
        }

        return inserted;
    }

    getTotalForcesOnPoint(
        target: QuadTreeNode,
        forceFn: (a: QuadTreeNode, b: QuadTreeNode) => Vector2D,
    ): Vector2D {
        if (!this.hasSubdivisions) {
            if (this.node && this.node.id !== target.id) {
                return forceFn(target, this.node);
            }
            return new Vector2D(0, 0);
        }

        const total = new Vector2D(0, 0);
        const nearby = this.getNodesInCircularRange(target.point, ForceQuadTree.FULL_ACCURACY_RADIUS);
        const excluded = new Set<string>();
        for (const other of nearby) {
            if (other.id === target.id) continue;
            excluded.add(other.id);
            total.add_self(forceFn(target, other));
        }

        total.add_self(this.getForceDueToRegions(target, forceFn, excluded));
        return total;
    }

    getForceDueToRegions(
        target: QuadTreeNode,
        forceFn: (a: QuadTreeNode, b: QuadTreeNode) => Vector2D,
        excludedIds: Set<string>,
    ): Vector2D {
        const force = new Vector2D(0, 0);
        for (const region of this.regions) {
            if (!region.COM || region.mass === 0) continue;

            if (!region.hasSubdivisions) {
                if (region.node && (region.node.id === target.id || excludedIds.has(region.node.id))) {
                    continue;
                }
                const temp = new QuadTreeNode(region.regionName || region.node?.id || "region", region.COM, region.mass);
                force.add_self(forceFn(target, temp));
                continue;
            }

            const dx = region.COM.x - target.point.x;
            const dy = region.COM.y - target.point.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 1e-6) continue;

            const regionSize = region.boundary.half_dimension.width * 2;
            const threshold = regionSize / Math.sqrt(distSq);
            if (threshold > this.theta) {
                force.add_self(region.getForceDueToRegions(target, forceFn, excludedIds));
            } else {
                const temp = new QuadTreeNode(region.regionName || "region", region.COM, region.mass);
                force.add_self(forceFn(target, temp));
            }
        }
        return force;
    }

    getNodesInCircularRange(center: Vector2D, radius: number): QuadTreeNode[] {
        const result: QuadTreeNode[] = [];
        if (!circleIntersectsAABB(center, radius, this.boundary)) {
            return result;
        }
        if (!this.hasSubdivisions) {
            if (this.node && circleContainsPoint(center, radius, this.node.point)) {
                result.push(this.node);
            }
            return result;
        }
        for (const region of this.regions) {
            result.push(...region.getNodesInCircularRange(center, radius));
        }
        return result;
    }
}
