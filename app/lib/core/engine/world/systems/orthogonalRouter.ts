export type BoxFace = "top" | "right" | "bottom" | "left";

export interface GridPoint {
    x: number;
    y: number;
}

export interface BoxBounds {
    id: number;
    x: number;
    y: number;
    halfWidth: number;
    halfHeight: number;
}

export interface ArrowRouteRequest {
    id: number;
    from: BoxBounds;
    to: BoxBounds;
}

export interface RoutedArrow {
    id: number;
    fromFace: BoxFace;
    toFace: BoxFace;
    points: GridPoint[];
    endNormal: { nx: number; ny: number };
    labelPos: GridPoint;
}

interface FaceAnchor {
    face: BoxFace;
    x: number;
    y: number;
    nx: number;
    ny: number;
}

interface Segment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

export const WIRE_CLEARANCE_PX = 10;

function getFaces(box: BoxBounds): FaceAnchor[] {
    return [
        { face: "right", x: box.x + box.halfWidth, y: box.y, nx: 1, ny: 0 },
        { face: "left", x: box.x - box.halfWidth, y: box.y, nx: -1, ny: 0 },
        { face: "bottom", x: box.x, y: box.y + box.halfHeight, nx: 0, ny: 1 },
        { face: "top", x: box.x, y: box.y - box.halfHeight, nx: 0, ny: -1 },
    ];
}

function pickFacePair(
    fromBox: BoxBounds,
    toBox: BoxBounds,
    usedFaces: Map<number, Set<BoxFace>>,
): { from: FaceAnchor; to: FaceAnchor } {
    const usedFrom = usedFaces.get(fromBox.id) ?? new Set<BoxFace>();
    const usedTo = usedFaces.get(toBox.id) ?? new Set<BoxFace>();

    const facesA = getFaces(fromBox);
    const facesB = getFaces(toBox);

    const candidates: Array<{ from: FaceAnchor; to: FaceAnchor; score: number }> = [];
    for (const a of facesA) {
        if (usedFrom.has(a.face)) continue;
        for (const b of facesB) {
            if (usedTo.has(b.face)) continue;
            const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
            const opposing = a.nx === -b.nx && a.ny === -b.ny ? -12 : 0;
            candidates.push({ from: a, to: b, score: dist + opposing });
        }
    }

    if (candidates.length === 0) {
        for (const a of facesA) {
            for (const b of facesB) {
                const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
                candidates.push({ from: a, to: b, score: dist });
            }
        }
    }

    candidates.sort((p, q) => p.score - q.score);
    const chosen = candidates[0]!;

    if (!usedFaces.has(fromBox.id)) usedFaces.set(fromBox.id, new Set());
    if (!usedFaces.has(toBox.id)) usedFaces.set(toBox.id, new Set());
    usedFaces.get(fromBox.id)!.add(chosen.from.face);
    usedFaces.get(toBox.id)!.add(chosen.to.face);

    return { from: chosen.from, to: chosen.to };
}

function snapToGridOutward(anchor: FaceAnchor, step: number): { gx: number; gy: number } {
    const pad = Math.max(step, WIRE_CLEARANCE_PX + 2);
    const rawX = anchor.x + anchor.nx * pad;
    const rawY = anchor.y + anchor.ny * pad;
    if (anchor.nx > 0) return { gx: Math.ceil(rawX / step), gy: Math.round(rawY / step) };
    if (anchor.nx < 0) return { gx: Math.floor(rawX / step), gy: Math.round(rawY / step) };
    if (anchor.ny > 0) return { gx: Math.round(rawX / step), gy: Math.ceil(rawY / step) };
    return { gx: Math.round(rawX / step), gy: Math.floor(rawY / step) };
}

/**
 * Connects an exact box face midpoint strictly perpendicularly to an outer grid point
 * using orthogonal segments only (never diagonal).
 */
function buildOrthogonalStub(anchor: FaceAnchor, gridWorld: GridPoint, isEnd: boolean): GridPoint[] {
    const isHoriz = anchor.nx !== 0;
    const elbow: GridPoint = isHoriz
        ? { x: gridWorld.x, y: anchor.y }
        : { x: anchor.x, y: gridWorld.y };
    if (isEnd) {
        return [gridWorld, elbow, { x: anchor.x, y: anchor.y }];
    }
    return [{ x: anchor.x, y: anchor.y }, elbow, gridWorld];
}

function isPointInsideObstacle(
    x: number,
    y: number,
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    margin: number,
): boolean {
    for (const obs of obstacles) {
        if (obs.id === ignoreA || obs.id === ignoreB) continue;
        if (
            x > obs.x - obs.halfWidth - margin
            && x < obs.x + obs.halfWidth + margin
            && y > obs.y - obs.halfHeight - margin
            && y < obs.y + obs.halfHeight + margin
        ) {
            return true;
        }
    }
    return false;
}

/**
 * Computes minimum distance between two axis-aligned orthogonal segments.
 */
export function orthogonalSegmentDistance(a: Segment, b: Segment): number {
    const aMinX = Math.min(a.x1, a.x2);
    const aMaxX = Math.max(a.x1, a.x2);
    const aMinY = Math.min(a.y1, a.y2);
    const aMaxY = Math.max(a.y1, a.y2);

    const bMinX = Math.min(b.x1, b.x2);
    const bMaxX = Math.max(b.x1, b.x2);
    const bMinY = Math.min(b.y1, b.y2);
    const bMaxY = Math.max(b.y1, b.y2);

    const dx = Math.max(0, bMinX - aMaxX, aMinX - bMaxX);
    const dy = Math.max(0, bMinY - aMaxY, aMinY - bMaxY);
    return Math.hypot(dx, dy);
}

function isSegmentHoriz(s: Segment): boolean {
    return Math.abs(s.y1 - s.y2) < 0.01;
}

function violatesClearance(candidate: Segment, existing: Segment[], clearance: number): boolean {
    const candHoriz = isSegmentHoriz(candidate);
    for (const seg of existing) {
        const segHoriz = isSegmentHoriz(seg);
        const dist = orthogonalSegmentDistance(candidate, seg);
        if (candHoriz === segHoriz) {
            // Parallel segments cannot overlap or sit within `clearance` px of each other.
            if (dist < clearance) return true;
        }
    }
    return false;
}

function crossesExisting(candidate: Segment, existing: Segment[]): boolean {
    const candHoriz = isSegmentHoriz(candidate);
    for (const seg of existing) {
        if (candHoriz === isSegmentHoriz(seg)) continue;
        if (orthogonalSegmentDistance(candidate, seg) < 0.01) return true;
    }
    return false;
}

function simplifyPolyline(raw: GridPoint[]): GridPoint[] {
    if (raw.length <= 2) return raw;
    // Remove zero-length duplicates first.
    const dedup: GridPoint[] = [raw[0]!];
    for (let i = 1; i < raw.length; i++) {
        const prev = dedup[dedup.length - 1]!;
        const curr = raw[i]!;
        if (Math.abs(curr.x - prev.x) < 0.01 && Math.abs(curr.y - prev.y) < 0.01) continue;
        dedup.push(curr);
    }
    if (dedup.length <= 2) return dedup;

    const out: GridPoint[] = [dedup[0]!];
    for (let i = 1; i < dedup.length - 1; i++) {
        const prev = out[out.length - 1]!;
        const curr = dedup[i]!;
        const next = dedup[i + 1]!;
        const sameX = Math.abs(prev.x - curr.x) < 0.01 && Math.abs(curr.x - next.x) < 0.01;
        const sameY = Math.abs(prev.y - curr.y) < 0.01 && Math.abs(curr.y - next.y) < 0.01;
        if (sameX || sameY) continue;
        out.push(curr);
    }
    out.push(dedup[dedup.length - 1]!);
    return out;
}

function toSegments(points: GridPoint[]): Segment[] {
    const segs: Segment[] = [];
    for (let i = 0; i < points.length - 1; i++) {
        segs.push({
            x1: points[i]!.x,
            y1: points[i]!.y,
            x2: points[i + 1]!.x,
            y2: points[i + 1]!.y,
        });
    }
    return segs;
}

function findLongestSegmentMidpoint(points: GridPoint[]): GridPoint {
    if (points.length === 0) return { x: 0, y: 0 };
    if (points.length === 1) return points[0]!;

    let bestLen = -1;
    let bestMid: GridPoint = points[0]!;
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i]!;
        const b = points[i + 1]!;
        const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
        if (len > bestLen) {
            bestLen = len;
            bestMid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        }
    }
    return bestMid;
}

interface SearchNode {
    gx: number;
    gy: number;
    dir: number;
    g: number;
    f: number;
}

const DIRS: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

function findGridPath(
    start: { gx: number; gy: number },
    goal: { gx: number; gy: number },
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    step: number,
    existingSegments: Segment[],
    clearance: number,
): Array<{ gx: number; gy: number }> {
    let minGx = Math.min(start.gx, goal.gx);
    let maxGx = Math.max(start.gx, goal.gx);
    let minGy = Math.min(start.gy, goal.gy);
    let maxGy = Math.max(start.gy, goal.gy);

    for (const obs of obstacles) {
        minGx = Math.min(minGx, Math.floor((obs.x - obs.halfWidth) / step));
        maxGx = Math.max(maxGx, Math.ceil((obs.x + obs.halfWidth) / step));
        minGy = Math.min(minGy, Math.floor((obs.y - obs.halfHeight) / step));
        maxGy = Math.max(maxGy, Math.ceil((obs.y + obs.halfHeight) / step));
    }

    const pad = 6;
    minGx -= pad;
    maxGx += pad;
    minGy -= pad;
    maxGy += pad;

    const keyOf = (gx: number, gy: number, dir: number) => `${gx},${gy},${dir}`;
    const open: SearchNode[] = [
        {
            gx: start.gx,
            gy: start.gy,
            dir: -1,
            g: 0,
            f: Math.abs(goal.gx - start.gx) + Math.abs(goal.gy - start.gy),
        },
    ];
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[keyOf(start.gx, start.gy, -1), 0]]);
    const closed = new Set<string>();

    let bestEndKey: string | null = null;
    let iterations = 0;
    const maxIterations = 5000;

    while (open.length > 0 && iterations < maxIterations) {
        iterations++;
        let bestIdx = 0;
        for (let i = 1; i < open.length; i++) {
            if (open[i]!.f < open[bestIdx]!.f) bestIdx = i;
        }
        const curr = open.splice(bestIdx, 1)[0]!;
        const currKey = keyOf(curr.gx, curr.gy, curr.dir);
        if (closed.has(currKey)) continue;
        closed.add(currKey);

        if (curr.gx === goal.gx && curr.gy === goal.gy) {
            bestEndKey = currKey;
            break;
        }

        for (let d = 0; d < DIRS.length; d++) {
            const [dx, dy] = DIRS[d]!;
            const nx = curr.gx + dx;
            const ny = curr.gy + dy;
            if (nx < minGx || nx > maxGx || ny < minGy || ny > maxGy) continue;

            const isGoal = nx === goal.gx && ny === goal.gy;
            if (!isGoal && isPointInsideObstacle(nx * step, ny * step, obstacles, ignoreA, ignoreB, clearance)) {
                continue;
            }

            const candidate: Segment = {
                x1: curr.gx * step,
                y1: curr.gy * step,
                x2: nx * step,
                y2: ny * step,
            };
            // Strictly forbid overlapping or closer-than-clearance parallel wires.
            if (!isGoal && violatesClearance(candidate, existingSegments, clearance)) {
                continue;
            }

            const turnCost = curr.dir !== -1 && curr.dir !== d ? 2 : 0;
            const crossCost = crossesExisting(candidate, existingSegments) ? 45 : 0;
            const tentativeG = curr.g + 1 + turnCost + crossCost;

            const nKey = keyOf(nx, ny, d);
            const prevG = gScore.get(nKey);
            if (prevG !== undefined && tentativeG >= prevG) continue;

            cameFrom.set(nKey, currKey);
            gScore.set(nKey, tentativeG);
            const h = Math.abs(goal.gx - nx) + Math.abs(goal.gy - ny);
            open.push({ gx: nx, gy: ny, dir: d, g: tentativeG, f: tentativeG + h });
        }
    }

    if (!bestEndKey) {
        // Fallback: strictly orthogonal outer detour offset above obstacles.
        const detourY = minGy + 1;
        return [
            start,
            { gx: start.gx, gy: detourY },
            { gx: goal.gx, gy: detourY },
            goal,
        ];
    }

    const path: Array<{ gx: number; gy: number }> = [];
    let cursor: string | undefined = bestEndKey;
    while (cursor) {
        const [gxStr, gyStr] = cursor.split(",");
        path.push({ gx: Number(gxStr), gy: Number(gyStr) });
        cursor = cameFrom.get(cursor);
    }
    path.reverse();
    return path;
}

export function routeOrthogonalArrows(
    requests: ArrowRouteRequest[],
    obstacles: BoxBounds[],
    gridSize: number = 30,
    clearance: number = WIRE_CLEARANCE_PX,
): RoutedArrow[] {
    // Use half-grid spacing (>= clearance + 2) so parallel wires sit cleanly on grid lines with >= 10px gap.
    const step = Math.max(clearance + 2, Math.round(gridSize / 2));
    const usedFaces = new Map<number, Set<BoxFace>>();
    const existingSegments: Segment[] = [];
    const routed: RoutedArrow[] = [];

    for (const req of requests) {
        const { from, to } = pickFacePair(req.from, req.to, usedFaces);
        const startGrid = snapToGridOutward(from, step);
        const goalGrid = snapToGridOutward(to, step);

        const gridPath = findGridPath(
            startGrid,
            goalGrid,
            obstacles,
            req.from.id,
            req.to.id,
            step,
            existingSegments,
            clearance,
        );

        const startWorld = { x: startGrid.gx * step, y: startGrid.gy * step };
        const endWorld = { x: goalGrid.gx * step, y: goalGrid.gy * step };

        const worldPoints: GridPoint[] = [
            ...buildOrthogonalStub(from, startWorld, false),
            ...gridPath.map(p => ({ x: p.gx * step, y: p.gy * step })),
            ...buildOrthogonalStub(to, endWorld, true),
        ];
        const points = simplifyPolyline(worldPoints);
        existingSegments.push(...toSegments(points));

        routed.push({
            id: req.id,
            fromFace: from.face,
            toFace: to.face,
            points,
            endNormal: { nx: to.nx, ny: to.ny },
            labelPos: findLongestSegmentMidpoint(points),
        });
    }

    return routed;
}
