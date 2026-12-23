import { MathUtils } from "../../utils/MathUtils";
import { AABB } from "./AABB";
import { ForceQuadTree, QuadTreeNode } from "./QuadTree";
import { Size } from "./Size";
import { Vector2D } from "./Vector2D";

export interface ForceLayoutEdge {
    from: string;
    to: string;
    weight?: number;
}

export interface ForceLayoutOptions {
    isTree?: boolean;
    root?: string | null;
    nodeRadius?: number;
    naturalEdgeLength?: number;
    levelGap?: number;
    maxIterations?: number;
}

export interface ForceLayoutResult {
    positions: Map<string, Vector2D>;
    width: number;
    height: number;
}

const DEFAULT_NODE_RADIUS = 24;
const DEFAULT_NATURAL_EDGE_LENGTH = 128;
const DEFAULT_LEVEL_GAP = 108;
// Match f47d721's real physics magnitudes (mass = 100 -> m1*m2 = 1e4).
const NODE_MASS = 100;
const K_REPL = 1e4;
const K_ATTR = 15;
const SOFTENING_FACTOR = 100;
const ALPHA_DECAY = 0.015;
const VELOCITY_DECAY = 0.5;
const MAX_VELOCITY = 180;
const MIN_VELOCITY = 0.1;
const DT_S = 0.02;

function computeRepulsion(a: QuadTreeNode, b: QuadTreeNode): Vector2D {
    const dx = a.point.x - b.point.x;
    const dy = a.point.y - b.point.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1e-4) {
        return new Vector2D(0, 0);
    }
    const dist = Math.sqrt(distSq);
    const mag = (K_REPL / (distSq + SOFTENING_FACTOR)) * a.mass * b.mass;
    return new Vector2D((dx / dist) * mag, (dy / dist) * mag);
}

function computeAttraction(a: Vector2D, b: Vector2D, naturalLength: number): Vector2D {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1e-4) {
        return new Vector2D(0, 0);
    }
    const dist = Math.sqrt(distSq);
    const mag = K_ATTR * (dist - naturalLength);
    return new Vector2D(-(dx / dist) * mag, -(dy / dist) * mag);
}

function hashSeed(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function segmentsCross(a: Vector2D, b: Vector2D, c: Vector2D, d: Vector2D): boolean {
    const cross = (p: Vector2D, q: Vector2D, r: Vector2D) =>
        (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = cross(a, b, c);
    const d2 = cross(a, b, d);
    const d3 = cross(c, d, a);
    const d4 = cross(c, d, b);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
        && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function countEdgeCrossings(edges: ForceLayoutEdge[], positions: Map<string, Vector2D>): number {
    let count = 0;
    for (let i = 0; i < edges.length; i++) {
        const e1 = edges[i]!;
        for (let j = i + 1; j < edges.length; j++) {
            const e2 = edges[j]!;
            if (e1.from === e2.from || e1.from === e2.to || e1.to === e2.from || e1.to === e2.to) continue;
            const a = positions.get(e1.from);
            const b = positions.get(e1.to);
            const c = positions.get(e2.from);
            const d = positions.get(e2.to);
            if (a && b && c && d && segmentsCross(a, b, c, d)) {
                count++;
            }
        }
    }
    return count;
}

function runPhysicsSimulation(
    nodes: string[],
    edges: ForceLayoutEdge[],
    initialPositions: Map<string, Vector2D>,
    options: {
        isTree: boolean;
        root?: string | null;
        nodeRadius: number;
        naturalLength: number;
        levelGap: number;
        maxIterations: number;
        depths: Map<string, number>;
    },
): Map<string, Vector2D> {
    const positions = new Map<string, Vector2D>();
    const velocities = new Map<string, Vector2D>();
    const forces = new Map<string, Vector2D>();
    for (const id of nodes) {
        positions.set(id, initialPositions.get(id)!.copy());
        velocities.set(id, new Vector2D(0, 0));
        forces.set(id, new Vector2D(0, 0));
    }

    const { isTree, root, nodeRadius, naturalLength, levelGap, maxIterations, depths } = options;
    const minSep = nodeRadius * 3.2;
    const maxTreeDepth = isTree ? Math.max(...Array.from(depths.values()), 0) : 0;
    let alpha = 1;

    for (let iter = 0; iter < maxIterations && alpha > 0.005; iter++) {
        for (const id of nodes) {
            forces.get(id)!.set(0, 0);
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const pos of positions.values()) {
            if (pos.x < minX) minX = pos.x;
            if (pos.x > maxX) maxX = pos.x;
            if (pos.y < minY) minY = pos.y;
            if (pos.y > maxY) maxY = pos.y;
        }
        const pad = 120;
        const halfW = Math.max(80, (maxX - minX) * 0.5 + pad);
        const halfH = Math.max(80, (maxY - minY) * 0.5 + pad);
        const center = new Vector2D((minX + maxX) * 0.5, (minY + maxY) * 0.5);

        const useQuadTree = nodes.length > 16;
        const quadTree = useQuadTree ? new ForceQuadTree(new AABB(center, new Size(halfW, halfH))) : null;
        const qtNodes: QuadTreeNode[] = [];
        for (const id of nodes) {
            const qtNode = new QuadTreeNode(id, positions.get(id)!, NODE_MASS);
            qtNodes.push(qtNode);
            quadTree?.insert(qtNode);
        }

        if (quadTree) {
            for (const qtNode of qtNodes) {
                forces.get(qtNode.id)!.add_self(quadTree.getTotalForcesOnPoint(qtNode, computeRepulsion));
            }
        } else {
            for (let i = 0; i < qtNodes.length; i++) {
                const a = qtNodes[i]!;
                for (let j = i + 1; j < qtNodes.length; j++) {
                    const b = qtNodes[j]!;
                    const rep = computeRepulsion(a, b);
                    const fa = forces.get(a.id)!;
                    const fb = forces.get(b.id)!;
                    fa.x += rep.x;
                    fa.y += rep.y;
                    fb.x -= rep.x;
                    fb.y -= rep.y;
                }
            }
        }

        // Edge spring attraction (Hooke's law).
        for (const edge of edges) {
            const pA = positions.get(edge.from);
            const pB = positions.get(edge.to);
            if (!pA || !pB) continue;
            const attr = computeAttraction(pA, pB, naturalLength);
            const fa = forces.get(edge.from)!;
            const fb = forces.get(edge.to)!;
            fa.x += attr.x;
            fa.y += attr.y;
            fb.x -= attr.x;
            fb.y -= attr.y;
        }

        // Gentle centering gravity for graphs, top-down level spring for trees.
        if (isTree) {
            for (const id of nodes) {
                const d = depths.get(id) ?? 0;
                const targetY = (d - maxTreeDepth * 0.5) * levelGap;
                const pos = positions.get(id)!;
                const f = forces.get(id)!;
                f.y += (targetY - pos.y) * 80;
                if (d === 0 && id === root) {
                    f.x += -pos.x * 40;
                }
            }
        } else {
            for (const id of nodes) {
                const pos = positions.get(id)!;
                const f = forces.get(id)!;
                f.x += -pos.x * 2.5;
                f.y += -pos.y * 2.5;
            }
        }

        // Hard separation floor so node circles never overlap.
        for (let i = 0; i < nodes.length; i++) {
            const idA = nodes[i]!;
            const pA = positions.get(idA)!;
            for (let j = i + 1; j < nodes.length; j++) {
                const idB = nodes[j]!;
                const pB = positions.get(idB)!;
                const dx = pA.x - pB.x;
                const dy = pA.y - pB.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0.001 && dist < minSep) {
                    const push = (minSep - dist) * 120;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    forces.get(idA)!.x += nx * push;
                    forces.get(idA)!.y += ny * push;
                    forces.get(idB)!.x -= nx * push;
                    forces.get(idB)!.y -= ny * push;
                }
            }
        }

        let maxSpeed = 0;
        for (const id of nodes) {
            const pos = positions.get(id)!;
            const vel = velocities.get(id)!;
            const f = forces.get(id)!;

            f.scale_self(alpha);
            const dvx = MathUtils.clamp(f.x * DT_S, -MAX_VELOCITY, MAX_VELOCITY);
            const dvy = MathUtils.clamp(f.y * DT_S, -MAX_VELOCITY, MAX_VELOCITY);

            vel.x = (vel.x + dvx) * (1 - VELOCITY_DECAY);
            vel.y = (vel.y + dvy) * (1 - VELOCITY_DECAY);

            if (Math.abs(vel.x) < MIN_VELOCITY) vel.x = 0;
            if (Math.abs(vel.y) < MIN_VELOCITY) vel.y = 0;

            pos.x += vel.x * DT_S;
            if (isTree) {
                const d = depths.get(id) ?? 0;
                pos.y = (d - maxTreeDepth * 0.5) * levelGap;
                vel.y = 0;
            } else {
                pos.y += vel.y * DT_S;
            }

            const speed = Math.hypot(vel.x, vel.y);
            if (speed > maxSpeed) maxSpeed = speed;
        }

        alpha -= alpha * ALPHA_DECAY;
        if (iter > 80 && maxSpeed < 0.8) {
            break;
        }
    }

    return positions;
}

function computeTreeDepths(nodes: string[], edges: ForceLayoutEdge[], root: string | null | undefined): Map<string, number> {
    const depths = new Map<string, number>();
    const childrenMap = new Map<string, string[]>();
    const hasParent = new Set<string>();
    for (const id of nodes) {
        childrenMap.set(id, []);
    }
    for (const edge of edges) {
        childrenMap.get(edge.from)?.push(edge.to);
        hasParent.add(edge.to);
    }

    const start = root && childrenMap.has(root)
        ? root
        : nodes.find(id => !hasParent.has(id)) ?? nodes[0];

    if (!start) return depths;

    const queue: Array<{ id: string; depth: number }> = [{ id: start, depth: 0 }];
    depths.set(start, 0);
    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const child of childrenMap.get(current.id) ?? []) {
            if (depths.has(child)) continue;
            depths.set(child, current.depth + 1);
            queue.push({ id: child, depth: current.depth + 1 });
        }
    }

    for (const id of nodes) {
        if (!depths.has(id)) {
            depths.set(id, 0);
        }
    }
    return depths;
}

export function computeForceDirectedLayout(
    nodes: string[],
    edges: ForceLayoutEdge[],
    options: ForceLayoutOptions = {},
): ForceLayoutResult {
    const positions = new Map<string, Vector2D>();
    if (nodes.length === 0) {
        return { positions, width: 0, height: 0 };
    }

    const nodeRadius = options.nodeRadius ?? DEFAULT_NODE_RADIUS;
    const naturalLength = options.naturalEdgeLength ?? DEFAULT_NATURAL_EDGE_LENGTH;
    const levelGap = options.levelGap ?? DEFAULT_LEVEL_GAP;
    const maxIterations = options.maxIterations ?? 420;
    const isTree = options.isTree ?? false;

    if (nodes.length === 1) {
        positions.set(nodes[0]!, new Vector2D(0, 0));
        return { positions, width: nodeRadius * 2, height: nodeRadius * 2 };
    }

    const depths = isTree ? computeTreeDepths(nodes, edges, options.root) : new Map<string, number>();

    let bestPositions: Map<string, Vector2D>;

    if (isTree) {
        const initial = new Map<string, Vector2D>();
        const levels = new Map<number, string[]>();
        for (const id of nodes) {
            const d = depths.get(id) ?? 0;
            const list = levels.get(d) ?? [];
            list.push(id);
            levels.set(d, list);
        }
        const maxDepth = Math.max(...Array.from(levels.keys()), 0);
        for (const [depth, list] of levels.entries()) {
            const rowWidth = (list.length - 1) * naturalLength;
            const y = (depth - maxDepth * 0.5) * levelGap;
            for (let i = 0; i < list.length; i++) {
                initial.set(list[i]!, new Vector2D(-rowWidth * 0.5 + i * naturalLength, y));
            }
        }
        bestPositions = runPhysicsSimulation(nodes, edges, initial, {
            isTree: true,
            root: options.root,
            nodeRadius,
            naturalLength,
            levelGap,
            maxIterations,
            depths,
        });
    } else {
        // Run the physics simulation from a few deterministic seeded starts and pick the
        // lowest-crossing equilibrium (breaks symmetric deadlocks without random jitter).
        const attempts = nodes.length <= 24 ? 5 : 1;
        let bestCrossings = Infinity;
        let bestResult = new Map<string, Vector2D>();

        for (let a = 0; a < attempts; a++) {
            const initial = new Map<string, Vector2D>();
            const spread = naturalLength * Math.max(1.2, Math.sqrt(nodes.length) * 0.75);
            for (let i = 0; i < nodes.length; i++) {
                const id = nodes[i]!;
                const h1 = hashSeed(`${id}:${a}:x`);
                const h2 = hashSeed(`${id}:${a}:y`);
                const rx = ((h1 % 1000) / 1000 - 0.5) * 2 * spread;
                const ry = ((h2 % 1000) / 1000 - 0.5) * 2 * spread;
                initial.set(id, new Vector2D(rx, ry));
            }
            const settled = runPhysicsSimulation(nodes, edges, initial, {
                isTree: false,
                root: options.root,
                nodeRadius,
                naturalLength,
                levelGap,
                maxIterations,
                depths,
            });
            const crossings = countEdgeCrossings(edges, settled);
            if (crossings < bestCrossings) {
                bestCrossings = crossings;
                bestResult = settled;
                if (crossings === 0) break;
            }
        }
        bestPositions = bestResult;
    }

    // Center final layout cleanly around (0, 0).
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pos of bestPositions.values()) {
        if (pos.x < minX) minX = pos.x;
        if (pos.x > maxX) maxX = pos.x;
        if (pos.y < minY) minY = pos.y;
        if (pos.y > maxY) maxY = pos.y;
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    for (const pos of bestPositions.values()) {
        pos.x -= cx;
        pos.y -= cy;
    }

    return {
        positions: bestPositions,
        width: Math.max(nodeRadius * 2, maxX - minX + nodeRadius * 2),
        height: Math.max(nodeRadius * 2, maxY - minY + nodeRadius * 2),
    };
}
