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
    label?: string;
}

export interface RoutedArrow {
    id: number;
    fromFace: BoxFace;
    toFace: BoxFace;
    points: GridPoint[];
    endNormal: { nx: number; ny: number };
    labelPos: GridPoint;
    labelAlign: CanvasTextAlign;
    labelBaseline: CanvasTextBaseline;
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
const LABEL_GAP_PX = 6;
const BLOCKED_FACE_CLEARANCE = 34;

export function getMinLabelLength(label?: string): number {
    if (!label) return 0;
    return Math.max(44, Math.ceil(label.length * 7.5 + 12));
}

function getFaces(box: BoxBounds): FaceAnchor[] {
    return [
        { face: "right", x: box.x + box.halfWidth, y: box.y, nx: 1, ny: 0 },
        { face: "left", x: box.x - box.halfWidth, y: box.y, nx: -1, ny: 0 },
        { face: "bottom", x: box.x, y: box.y + box.halfHeight, nx: 0, ny: 1 },
        { face: "top", x: box.x, y: box.y - box.halfHeight, nx: 0, ny: -1 },
    ];
}

/**
 * Checks whether a neighboring box sits right in front of a face (for example
 * adjacent slots inside a horizontal array separated by only 10px).
 */
function isFaceBlockedByNeighbor(
    anchor: FaceAnchor,
    ownerId: number,
    obstacles: BoxBounds[],
): boolean {
    const probeDist = BLOCKED_FACE_CLEARANCE;
    for (const obs of obstacles) {
        if (obs.id === ownerId) continue;
        if (anchor.nx !== 0) {
            const overlapY = anchor.y > obs.y - obs.halfHeight - 2 && anchor.y < obs.y + obs.halfHeight + 2;
            if (!overlapY) continue;
            const gap = anchor.nx > 0
                ? (obs.x - obs.halfWidth) - anchor.x
                : anchor.x - (obs.x + obs.halfWidth);
            if (gap >= -2 && gap < probeDist) return true;
        } else {
            const overlapX = anchor.x > obs.x - obs.halfWidth - 2 && anchor.x < obs.x + obs.halfWidth + 2;
            if (!overlapX) continue;
            const gap = anchor.ny > 0
                ? (obs.y - obs.halfHeight) - anchor.y
                : anchor.y - (obs.y + obs.halfHeight);
            if (gap >= -2 && gap < probeDist) return true;
        }
    }
    return false;
}

function pickFacePair(
    fromBox: BoxBounds,
    toBox: BoxBounds,
    obstacles: BoxBounds[],
    minLabelSpan: number,
    usedFaces: Map<number, Set<BoxFace>>,
): { from: FaceAnchor; to: FaceAnchor } {
    const usedFrom = usedFaces.get(fromBox.id) ?? new Set<BoxFace>();
    const usedTo = usedFaces.get(toBox.id) ?? new Set<BoxFace>();

    const facesA = getFaces(fromBox);
    const facesB = getFaces(toBox);

    const buildCandidates = (allowUsed: boolean, allowBlocked: boolean) => {
        const out: Array<{ from: FaceAnchor; to: FaceAnchor; score: number }> = [];
        for (const a of facesA) {
            if (!allowUsed && usedFrom.has(a.face)) continue;
            const aBlocked = isFaceBlockedByNeighbor(a, fromBox.id, obstacles);
            if (!allowBlocked && aBlocked) continue;
            for (const b of facesB) {
                if (!allowUsed && usedTo.has(b.face)) continue;
                const bBlocked = isFaceBlockedByNeighbor(b, toBox.id, obstacles);
                if (!allowBlocked && bBlocked) continue;

                const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
                const opposing = a.nx === -b.nx && a.ny === -b.ny;
                // Avoid squeezing a labeled wire into a gap shorter than the word itself.
                const tooShortPenalty = opposing && dist < minLabelSpan ? 220 : 0;
                const blockedPenalty = (aBlocked ? 180 : 0) + (bBlocked ? 180 : 0);
                // Slightly prefer open facing sides when distance is big enough for the label.
                const opposingBonus = opposing && dist >= minLabelSpan ? -16 : 0;

                out.push({
                    from: a,
                    to: b,
                    score: dist + tooShortPenalty + blockedPenalty + opposingBonus,
                });
            }
        }
        return out;
    };

    let candidates = buildCandidates(false, false);
    if (candidates.length === 0) candidates = buildCandidates(false, true);
    if (candidates.length === 0) candidates = buildCandidates(true, true);

    candidates.sort((p, q) => p.score - q.score);
    const chosen = candidates[0]!;

    if (!usedFaces.has(fromBox.id)) usedFaces.set(fromBox.id, new Set());
    if (!usedFaces.has(toBox.id)) usedFaces.set(toBox.id, new Set());
    usedFaces.get(fromBox.id)!.add(chosen.from.face);
    usedFaces.get(toBox.id)!.add(chosen.to.face);

    return { from: chosen.from, to: chosen.to };
}

function snapToGridOutward(anchor: FaceAnchor, step: number): { gx: number; gy: number } {
    const pad = Math.max(step, WIRE_CLEARANCE_PX + 4);
    const rawX = anchor.x + anchor.nx * pad;
    const rawY = anchor.y + anchor.ny * pad;
    if (anchor.nx > 0) return { gx: Math.ceil(rawX / step), gy: Math.round(rawY / step) };
    if (anchor.nx < 0) return { gx: Math.floor(rawX / step), gy: Math.round(rawY / step) };
    if (anchor.ny > 0) return { gx: Math.round(rawX / step), gy: Math.ceil(rawY / step) };
    return { gx: Math.round(rawX / step), gy: Math.floor(rawY / step) };
}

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
        if (candHoriz === isSegmentHoriz(seg)) {
            if (orthogonalSegmentDistance(candidate, seg) < clearance) return true;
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

function measureFreeSpace(
    x: number,
    y: number,
    dx: number,
    dy: number,
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
): number {
    let minDist = 120;
    for (const obs of obstacles) {
        if (obs.id === ignoreA || obs.id === ignoreB) continue;
        if (dy !== 0) {
            if (x < obs.x - obs.halfWidth - 8 || x > obs.x + obs.halfWidth + 8) continue;
            const gap = dy > 0 ? (obs.y - obs.halfHeight) - y : y - (obs.y + obs.halfHeight);
            if (gap >= 0 && gap < minDist) minDist = gap;
        } else {
            if (y < obs.y - obs.halfHeight - 8 || y > obs.y + obs.halfHeight + 8) continue;
            const gap = dx > 0 ? (obs.x - obs.halfWidth) - x : x - (obs.x + obs.halfWidth);
            if (gap >= 0 && gap < minDist) minDist = gap;
        }
    }
    return minDist;
}

/**
 * Places the wire label cleanly outside the line:
 * - U shape (both vertical legs go UP): below the base.
 * - Downward U shape (both vertical legs go DOWN): above the base.
 * - H / Z / straight horizontal shape: whichever side (above or below) has more free space.
 * - Vertical segment: left or right depending on free space.
 */
export function computeLabelPlacement(
    points: GridPoint[],
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    minLabelSpan: number,
): { pos: GridPoint; align: CanvasTextAlign; baseline: CanvasTextBaseline } {
    if (points.length < 2) {
        return { pos: points[0] ?? { x: 0, y: 0 }, align: "center", baseline: "bottom" };
    }

    // Prefer the longest horizontal segment that fits the word cleanly.
    let bestHorizIdx = -1;
    let bestHorizLen = -1;
    let bestAnyIdx = 0;
    let bestAnyLen = -1;

    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i]!;
        const b = points[i + 1]!;
        const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
        if (len > bestAnyLen) {
            bestAnyLen = len;
            bestAnyIdx = i;
        }
        const isHoriz = Math.abs(a.y - b.y) < 0.01;
        if (isHoriz && len > bestHorizLen) {
            bestHorizLen = len;
            bestHorizIdx = i;
        }
    }

    const useIdx = bestHorizIdx !== -1 && (bestHorizLen >= minLabelSpan || bestHorizLen >= bestAnyLen * 0.55)
        ? bestHorizIdx
        : bestAnyIdx;

    const a = points[useIdx]!;
    const b = points[useIdx + 1]!;
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;
    const isHoriz = Math.abs(a.y - b.y) < 0.01;

    if (isHoriz) {
        const prev = points[useIdx - 1];
        const next = points[useIdx + 2];
        const prevUp = prev !== undefined && prev.y < midY - 1;
        const prevDown = prev !== undefined && prev.y > midY + 1;
        const nextUp = next !== undefined && next.y < midY - 1;
        const nextDown = next !== undefined && next.y > midY + 1;

        // U shape (legs go UP): place label BELOW the base.
        if (prevUp && nextUp) {
            return {
                pos: { x: midX, y: midY + LABEL_GAP_PX },
                align: "center",
                baseline: "top",
            };
        }
        // Downward-pointing U shape (legs go DOWN): place label ABOVE the base.
        if (prevDown && nextDown) {
            return {
                pos: { x: midX, y: midY - LABEL_GAP_PX },
                align: "center",
                baseline: "bottom",
            };
        }

        // H / Z / straight line: choose whichever side has more open space.
        const spaceAbove = measureFreeSpace(midX, midY, 0, -1, obstacles, ignoreA, ignoreB);
        const spaceBelow = measureFreeSpace(midX, midY, 0, 1, obstacles, ignoreA, ignoreB);
        if (spaceBelow > spaceAbove) {
            return {
                pos: { x: midX, y: midY + LABEL_GAP_PX },
                align: "center",
                baseline: "top",
            };
        }
        return {
            pos: { x: midX, y: midY - LABEL_GAP_PX },
            align: "center",
            baseline: "bottom",
        };
    }

    // Vertical fallback: pick left or right side with more room.
    const spaceRight = measureFreeSpace(midX, midY, 1, 0, obstacles, ignoreA, ignoreB);
    const spaceLeft = measureFreeSpace(midX, midY, -1, 0, obstacles, ignoreA, ignoreB);
    if (spaceLeft > spaceRight) {
        return {
            pos: { x: midX - LABEL_GAP_PX, y: midY },
            align: "right",
            baseline: "middle",
        };
    }
    return {
        pos: { x: midX + LABEL_GAP_PX, y: midY },
        align: "left",
        baseline: "middle",
    };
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
            if (!isGoal && violatesClearance(candidate, existingSegments, clearance)) {
                continue;
            }

            const turnCost = curr.dir !== -1 && curr.dir !== d ? 6 : 0;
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

function isSegmentBlockedByObstacles(
    s: Segment,
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    margin: number,
): boolean {
    const minX = Math.min(s.x1, s.x2);
    const maxX = Math.max(s.x1, s.x2);
    const minY = Math.min(s.y1, s.y2);
    const maxY = Math.max(s.y1, s.y2);

    for (const obs of obstacles) {
        if (obs.id === ignoreA || obs.id === ignoreB) continue;
        const oMinX = obs.x - obs.halfWidth - margin;
        const oMaxX = obs.x + obs.halfWidth + margin;
        const oMinY = obs.y - obs.halfHeight - margin;
        const oMaxY = obs.y + obs.halfHeight + margin;

        const overlapX = maxX > oMinX && minX < oMaxX;
        const overlapY = maxY > oMinY && minY < oMaxY;
        if (overlapX && overlapY) return true;
    }
    return false;
}

function isCandidatePathClean(
    raw: GridPoint[],
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    existingSegments: Segment[],
    clearance: number,
): boolean {
    const segs = toSegments(simplifyPolyline(raw));
    if (segs.length === 0) return false;
    for (let i = 0; i < segs.length; i++) {
        const seg = segs[i]!;
        const isEndStub = i === 0 || i === segs.length - 1;
        if (!isEndStub && isSegmentBlockedByObstacles(seg, obstacles, ignoreA, ignoreB, clearance * 0.5)) {
            return false;
        }
        if (isEndStub && isSegmentBlockedByObstacles(seg, obstacles, ignoreA, ignoreB, 2)) {
            return false;
        }
        if (violatesClearance(seg, existingSegments, clearance)) {
            return false;
        }
        if (crossesExisting(seg, existingSegments)) {
            return false;
        }
    }
    return true;
}

/**
 * Tries crisp, zero-jog orthogonal L / Z / U shapes aligned strictly with the exact
 * box face midpoints BEFORE falling back to A*.
 */
function tryDirectOrthogonalPath(
    from: FaceAnchor,
    to: FaceAnchor,
    obstacles: BoxBounds[],
    ignoreA: number,
    ignoreB: number,
    existingSegments: Segment[],
    clearance: number,
): GridPoint[] | null {
    const fromVert = from.ny !== 0;
    const toVert = to.ny !== 0;

    // 1. Straight line when faces align perfectly and point toward each other.
    if (fromVert && toVert && Math.abs(from.x - to.x) < 0.5) {
        const straight = [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
        if (isCandidatePathClean(straight, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
            return straight;
        }
    }
    if (!fromVert && !toVert && Math.abs(from.y - to.y) < 0.5) {
        const straight = [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
        if (isCandidatePathClean(straight, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
            return straight;
        }
    }

    // 2. Clean 1-bend L-shape when faces are perpendicular.
    if (fromVert !== toVert) {
        const elbow = fromVert ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
        const leavesRight = fromVert
            ? (elbow.y - from.y) * from.ny >= 0
            : (elbow.x - from.x) * from.nx >= 0;
        const entersRight = toVert
            ? (elbow.y - to.y) * to.ny >= 0
            : (elbow.x - to.x) * to.nx >= 0;
        if (leavesRight && entersRight) {
            const lPath = [{ x: from.x, y: from.y }, elbow, { x: to.x, y: to.y }];
            if (isCandidatePathClean(lPath, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
                return lPath;
            }
        }
    }

    // 3. Clean 2-bend Z-shape (top/bottom to top/bottom) strictly aligned to from.x and to.x (ZERO jog!).
    if (fromVert && toVert && from.ny === -to.ny) {
        const dirOk = (to.y - from.y) * from.ny > 0;
        if (dirOk) {
            const midY = (from.y + to.y) * 0.5;
            const zPath = [
                { x: from.x, y: from.y },
                { x: from.x, y: midY },
                { x: to.x, y: midY },
                { x: to.x, y: to.y },
            ];
            if (isCandidatePathClean(zPath, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
                return zPath;
            }
        }
    }

    // 4. Clean 2-bend Z-shape (left/right to left/right) strictly aligned to from.y and to.y (ZERO jog!).
    if (!fromVert && !toVert && from.nx === -to.nx) {
        const dirOk = (to.x - from.x) * from.nx > 0;
        if (dirOk) {
            const midX = (from.x + to.x) * 0.5;
            const zPath = [
                { x: from.x, y: from.y },
                { x: midX, y: from.y },
                { x: midX, y: to.y },
                { x: to.x, y: to.y },
            ];
            if (isCandidatePathClean(zPath, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
                return zPath;
            }
        }
    }

    // 5. Clean 2-bend U-shape (both top or both bottom) stepping past the outer face cleanly.
    if (fromVert && toVert && from.ny === to.ny) {
        const baseY = from.ny < 0
            ? Math.min(from.y, to.y) - 34
            : Math.max(from.y, to.y) + 34;
        const uPath = [
            { x: from.x, y: from.y },
            { x: from.x, y: baseY },
            { x: to.x, y: baseY },
            { x: to.x, y: to.y },
        ];
        if (isCandidatePathClean(uPath, obstacles, ignoreA, ignoreB, existingSegments, clearance)) {
            return uPath;
        }
    }

    return null;
}

export function routeOrthogonalArrows(
    requests: ArrowRouteRequest[],
    obstacles: BoxBounds[],
    gridSize: number = 30,
    clearance: number = WIRE_CLEARANCE_PX,
): RoutedArrow[] {
    const step = Math.max(clearance + 2, Math.round(gridSize / 2));
    const usedFaces = new Map<number, Set<BoxFace>>();
    const existingSegments: Segment[] = [];
    const routed: RoutedArrow[] = [];

    for (const req of requests) {
        const minLabelSpan = getMinLabelLength(req.label);
        const { from, to } = pickFacePair(req.from, req.to, obstacles, minLabelSpan, usedFaces);

        const direct = tryDirectOrthogonalPath(
            from,
            to,
            obstacles,
            req.from.id,
            req.to.id,
            existingSegments,
            clearance,
        );

        let points: GridPoint[];
        if (direct) {
            points = simplifyPolyline(direct);
        } else {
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
            points = simplifyPolyline(worldPoints);
        }

        existingSegments.push(...toSegments(points));

        const placement = computeLabelPlacement(points, obstacles, req.from.id, req.to.id, minLabelSpan);

        routed.push({
            id: req.id,
            fromFace: from.face,
            toFace: to.face,
            points,
            endNormal: { nx: to.nx, ny: to.ny },
            labelPos: placement.pos,
            labelAlign: placement.align,
            labelBaseline: placement.baseline,
        });
    }

    return routed;
}
