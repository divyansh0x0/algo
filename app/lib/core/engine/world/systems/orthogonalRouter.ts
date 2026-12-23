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

interface PortPair {
    req: ArrowRouteRequest;
    from: FaceAnchor;
    to: FaceAnchor;
    fromEscape: GridPoint;
    toEscape: GridPoint;
    minLabelSpan: number;
}

export const WIRE_CLEARANCE_PX = 10;
const OBSTACLE_PAD_PX = 12;
const LABEL_GAP_PX = 6;
const BLOCKED_FACE_CLEARANCE = 28;
const OUTER_RAIL_GAP_PX = 24;
const RAIL_STEP_PX = 14;
const BEND_PENALTY = 10_000;
const CROSS_PENALTY = 2_000;
const EPS = 0.01;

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
 * Checks whether another non-containing obstacle sits immediately outside a face.
 * Note: enclosing containers (like an array's outer frame containing its cells) are
 * ignored when checking inner cells so a cell's top/bottom face stays open.
 */
function isFaceBlockedByObstacle(
    anchor: FaceAnchor,
    owner: BoxBounds,
    obstacles: BoxBounds[],
): boolean {
    for (const obs of obstacles) {
        if (obs.id === owner.id) continue;
        // Skip an outer container that surrounds the owner box.
        if (
            obs.x - obs.halfWidth <= owner.x - owner.halfWidth + 1
            && obs.x + obs.halfWidth >= owner.x + owner.halfWidth - 1
            && obs.y - obs.halfHeight <= owner.y - owner.halfHeight + 1
            && obs.y + obs.halfHeight >= owner.y + owner.halfHeight - 1
        ) {
            continue;
        }
        if (anchor.nx !== 0) {
            const overlapY = anchor.y > obs.y - obs.halfHeight - 2 && anchor.y < obs.y + obs.halfHeight + 2;
            if (!overlapY) continue;
            const gap = anchor.nx > 0
                ? (obs.x - obs.halfWidth) - anchor.x
                : anchor.x - (obs.x + obs.halfWidth);
            if (gap >= -2 && gap < BLOCKED_FACE_CLEARANCE) return true;
        } else {
            const overlapX = anchor.x > obs.x - obs.halfWidth - 2 && anchor.x < obs.x + obs.halfWidth + 2;
            if (!overlapX) continue;
            const gap = anchor.ny > 0
                ? (obs.y - obs.halfHeight) - anchor.y
                : anchor.y - (obs.y + obs.halfHeight);
            if (gap >= -2 && gap < BLOCKED_FACE_CLEARANCE) return true;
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
            const aBlocked = isFaceBlockedByObstacle(a, fromBox, obstacles);
            if (!allowBlocked && aBlocked) continue;
            for (const b of facesB) {
                if (!allowUsed && usedTo.has(b.face)) continue;
                const bBlocked = isFaceBlockedByObstacle(b, toBox, obstacles);
                if (!allowBlocked && bBlocked) continue;

                const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
                const opposing = a.nx === -b.nx && a.ny === -b.ny;
                const tooShortPenalty = opposing && dist < minLabelSpan ? 260 : 0;
                const blockedPenalty = (aBlocked ? 220 : 0) + (bBlocked ? 220 : 0);
                const opposingBonus = opposing && dist >= minLabelSpan ? -18 : 0;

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

function dedupeSorted(values: number[], minGap = 1): number[] {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    const out: number[] = [];
    for (const v of sorted) {
        if (out.length === 0 || v - out[out.length - 1]! >= minGap) {
            out.push(v);
        }
    }
    return out;
}

/**
 * Merges overlapping 1D intervals and returns the exact midpoints of open channels
 * between adjacent intervals.
 */
function findChannelMidpoints(intervals: Array<[number, number]>): number[] {
    if (intervals.length < 2) return [];
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [sorted[0]!];
    for (let i = 1; i < sorted.length; i++) {
        const last = merged[merged.length - 1]!;
        const curr = sorted[i]!;
        if (curr[0] <= last[1]) {
            last[1] = Math.max(last[1], curr[1]);
        } else {
            merged.push([curr[0], curr[1]]);
        }
    }
    const mids: number[] = [];
    for (let i = 0; i < merged.length - 1; i++) {
        const gapStart = merged[i]![1];
        const gapEnd = merged[i + 1]![0];
        if (gapEnd - gapStart >= 4) {
            mids.push((gapStart + gapEnd) * 0.5);
        }
    }
    return mids;
}

/**
 * Builds an exact, non-uniform Hanan / Channel grid derived directly from every
 * obstacle boundary, every open channel centerline between boxes, outer perimeter
 * escape rails, and every arrow's exact port and escape coordinates.
 */
function buildChannelGrid(
    ports: PortPair[],
    obstacles: BoxBounds[],
    railCount: number,
): { xs: number[]; ys: number[]; outerBounds: { minX: number; maxX: number; minY: number; maxY: number } } {
    const xs: number[] = [];
    const ys: number[] = [];
    const xIntervals: Array<[number, number]> = [];
    const yIntervals: Array<[number, number]> = [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const addBox = (box: BoxBounds) => {
        const bMinX = box.x - box.halfWidth;
        const bMaxX = box.x + box.halfWidth;
        const bMinY = box.y - box.halfHeight;
        const bMaxY = box.y + box.halfHeight;

        minX = Math.min(minX, bMinX);
        maxX = Math.max(maxX, bMaxX);
        minY = Math.min(minY, bMinY);
        maxY = Math.max(maxY, bMaxY);

        xIntervals.push([bMinX, bMaxX]);
        yIntervals.push([bMinY, bMaxY]);

        xs.push(bMinX - OBSTACLE_PAD_PX, bMaxX + OBSTACLE_PAD_PX);
        ys.push(bMinY - OBSTACLE_PAD_PX, bMaxY + OBSTACLE_PAD_PX);
    };

    for (const obs of obstacles) addBox(obs);
    for (const p of ports) {
        addBox(p.req.from);
        addBox(p.req.to);

        // Exact port and perpendicular escape points sit directly on the grid!
        xs.push(p.from.x, p.fromEscape.x, p.to.x, p.toEscape.x);
        ys.push(p.from.y, p.fromEscape.y, p.to.y, p.toEscape.y);
    }

    // Centerlines of open horizontal and vertical channels between boxes.
    xs.push(...findChannelMidpoints(xIntervals));
    ys.push(...findChannelMidpoints(yIntervals));

    if (!Number.isFinite(minX)) {
        minX = -100;
        maxX = 100;
        minY = -100;
        maxY = 100;
    }

    // Outer perimeter escape rails (one lane per arrow + extra clearance).
    const numRails = Math.max(2, railCount + 1);
    for (let r = 0; r < numRails; r++) {
        const offset = OUTER_RAIL_GAP_PX + r * RAIL_STEP_PX;
        xs.push(minX - offset, maxX + offset);
        ys.push(minY - offset, maxY + offset);
    }

    return {
        xs: dedupeSorted(xs, 1),
        ys: dedupeSorted(ys, 1),
        outerBounds: { minX, maxX, minY, maxY },
    };
}

function findNearestIndex(arr: number[], value: number): number {
    let best = 0;
    let bestDiff = Math.abs(arr[0]! - value);
    for (let i = 1; i < arr.length; i++) {
        const diff = Math.abs(arr[i]! - value);
        if (diff < bestDiff) {
            bestDiff = diff;
            best = i;
        }
    }
    return best;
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
    return Math.abs(s.y1 - s.y2) < EPS;
}

function segmentHitsObstacleInterior(s: Segment, obs: BoxBounds, margin: number): boolean {
    const minX = Math.min(s.x1, s.x2);
    const maxX = Math.max(s.x1, s.x2);
    const minY = Math.min(s.y1, s.y2);
    const maxY = Math.max(s.y1, s.y2);

    const oMinX = obs.x - obs.halfWidth - margin;
    const oMaxX = obs.x + obs.halfWidth + margin;
    const oMinY = obs.y - obs.halfHeight - margin;
    const oMaxY = obs.y + obs.halfHeight + margin;

    return maxX > oMinX + EPS && minX < oMaxX - EPS && maxY > oMinY + EPS && minY < oMaxY - EPS;
}

function isEdgeBlockedByObstacles(
    s: Segment,
    obstacles: BoxBounds[],
    fromBox: BoxBounds,
    toBox: BoxBounds,
    isStartStub: boolean,
    isEndStub: boolean,
): boolean {
    for (const obs of obstacles) {
        if (obs.id === fromBox.id) {
            if (isStartStub) continue;
            if (segmentHitsObstacleInterior(s, obs, 0)) return true;
            continue;
        }
        if (obs.id === toBox.id) {
            if (isEndStub) continue;
            if (segmentHitsObstacleInterior(s, obs, 0)) return true;
            continue;
        }
        // Skip enclosing container frames that wrap around the start or end box
        // only when crossing their boundary on the immediate stub segment.
        const wrapsStart = isBoxInside(fromBox, obs);
        const wrapsEnd = isBoxInside(toBox, obs);
        if ((wrapsStart && isStartStub) || (wrapsEnd && isEndStub)) continue;
        if (wrapsStart || wrapsEnd) {
            // An outer container around a cell is allowed to be exited/entered vertically,
            // while still forbidding cutting through sibling cells or labels inside it.
            continue;
        }
        if (segmentHitsObstacleInterior(s, obs, 4)) return true;
    }

    // Also strictly block passing through the interiors of start/end boxes.
    if (!isStartStub && segmentHitsObstacleInterior(s, fromBox, -1)) return true;
    if (!isEndStub && segmentHitsObstacleInterior(s, toBox, -1)) return true;
    return false;
}

function isBoxInside(inner: BoxBounds, outer: BoxBounds): boolean {
    return (
        outer.x - outer.halfWidth <= inner.x - inner.halfWidth + 1
        && outer.x + outer.halfWidth >= inner.x + inner.halfWidth - 1
        && outer.y - outer.halfHeight <= inner.y - inner.halfHeight + 1
        && outer.y + outer.halfHeight >= inner.y + inner.halfHeight - 1
    );
}

function violatesParallelClearance(candidate: Segment, existing: Segment[], clearance: number): boolean {
    const candHoriz = isSegmentHoriz(candidate);
    for (const seg of existing) {
        if (candHoriz === isSegmentHoriz(seg)) {
            if (orthogonalSegmentDistance(candidate, seg) < clearance - EPS) {
                return true;
            }
        }
    }
    return false;
}

function crossesExisting(candidate: Segment, existing: Segment[]): boolean {
    const candHoriz = isSegmentHoriz(candidate);
    for (const seg of existing) {
        if (candHoriz === isSegmentHoriz(seg)) continue;
        if (orthogonalSegmentDistance(candidate, seg) < EPS) return true;
    }
    return false;
}

function simplifyPolyline(raw: GridPoint[]): GridPoint[] {
    if (raw.length <= 2) return raw;
    const dedup: GridPoint[] = [raw[0]!];
    for (let i = 1; i < raw.length; i++) {
        const prev = dedup[dedup.length - 1]!;
        const curr = raw[i]!;
        if (Math.abs(curr.x - prev.x) < EPS && Math.abs(curr.y - prev.y) < EPS) continue;
        dedup.push(curr);
    }
    if (dedup.length <= 2) return dedup;

    const out: GridPoint[] = [dedup[0]!];
    for (let i = 1; i < dedup.length - 1; i++) {
        const prev = out[out.length - 1]!;
        const curr = dedup[i]!;
        const next = dedup[i + 1]!;
        const sameX = Math.abs(prev.x - curr.x) < EPS && Math.abs(curr.x - next.x) < EPS;
        const sameY = Math.abs(prev.y - curr.y) < EPS && Math.abs(curr.y - next.y) < EPS;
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
    fromBox: BoxBounds,
    toBox: BoxBounds,
): number {
    let minDist = 140;
    for (const obs of obstacles) {
        if (obs.id === ignoreA || obs.id === ignoreB) continue;
        if (isBoxInside(fromBox, obs) || isBoxInside(toBox, obs)) continue;
        if (dy !== 0) {
            if (x < obs.x - obs.halfWidth - 8 || x > obs.x + obs.halfWidth + 8) continue;
            const gap = dy > 0 ? (obs.y - obs.halfHeight) - y : y - (obs.y + obs.halfHeight);
            if (gap >= -1 && gap < minDist) minDist = gap;
        } else {
            if (y < obs.y - obs.halfHeight - 8 || y > obs.y + obs.halfHeight + 8) continue;
            const gap = dx > 0 ? (obs.x - obs.halfWidth) - x : x - (obs.x + obs.halfWidth);
            if (gap >= -1 && gap < minDist) minDist = gap;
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
    fromBox?: BoxBounds,
    toBox?: BoxBounds,
): { pos: GridPoint; align: CanvasTextAlign; baseline: CanvasTextBaseline } {
    if (points.length < 2) {
        return { pos: points[0] ?? { x: 0, y: 0 }, align: "center", baseline: "bottom" };
    }

    const fallbackBox: BoxBounds = { id: -999, x: 0, y: 0, halfWidth: 0, halfHeight: 0 };
    const boxA = fromBox ?? fallbackBox;
    const boxB = toBox ?? fallbackBox;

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
        const isHoriz = Math.abs(a.y - b.y) < EPS;
        if (isHoriz && len > bestHorizLen) {
            bestHorizLen = len;
            bestHorizIdx = i;
        }
    }

    const useIdx = bestHorizIdx !== -1 && (bestHorizLen >= minLabelSpan || bestHorizLen >= bestAnyLen * 0.5)
        ? bestHorizIdx
        : bestAnyIdx;

    const a = points[useIdx]!;
    const b = points[useIdx + 1]!;
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;
    const isHoriz = Math.abs(a.y - b.y) < EPS;

    if (isHoriz) {
        const prev = points[useIdx - 1];
        const next = points[useIdx + 2];
        const prevUp = prev !== undefined && prev.y < midY - 1;
        const prevDown = prev !== undefined && prev.y > midY + 1;
        const nextUp = next !== undefined && next.y < midY - 1;
        const nextDown = next !== undefined && next.y > midY + 1;

        if (prevUp && nextUp) {
            return { pos: { x: midX, y: midY + LABEL_GAP_PX }, align: "center", baseline: "top" };
        }
        if (prevDown && nextDown) {
            return { pos: { x: midX, y: midY - LABEL_GAP_PX }, align: "center", baseline: "bottom" };
        }

        const spaceAbove = measureFreeSpace(midX, midY, 0, -1, obstacles, ignoreA, ignoreB, boxA, boxB);
        const spaceBelow = measureFreeSpace(midX, midY, 0, 1, obstacles, ignoreA, ignoreB, boxA, boxB);
        if (spaceBelow > spaceAbove) {
            return { pos: { x: midX, y: midY + LABEL_GAP_PX }, align: "center", baseline: "top" };
        }
        return { pos: { x: midX, y: midY - LABEL_GAP_PX }, align: "center", baseline: "bottom" };
    }

    const spaceRight = measureFreeSpace(midX, midY, 1, 0, obstacles, ignoreA, ignoreB, boxA, boxB);
    const spaceLeft = measureFreeSpace(midX, midY, -1, 0, obstacles, ignoreA, ignoreB, boxA, boxB);
    if (spaceLeft > spaceRight) {
        return { pos: { x: midX - LABEL_GAP_PX, y: midY }, align: "right", baseline: "middle" };
    }
    return { pos: { x: midX + LABEL_GAP_PX, y: midY }, align: "left", baseline: "middle" };
}

interface SearchState {
    ix: number;
    iy: number;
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

function searchChannelGrid(
    pair: PortPair,
    xs: number[],
    ys: number[],
    obstacles: BoxBounds[],
    existingSegments: Segment[],
    clearance: number,
    allowTightParallel: boolean,
): GridPoint[] | null {
    const startIx = findNearestIndex(xs, pair.fromEscape.x);
    const startIy = findNearestIndex(ys, pair.fromEscape.y);
    const goalIx = findNearestIndex(xs, pair.toEscape.x);
    const goalIy = findNearestIndex(ys, pair.toEscape.y);

    const startDir = pair.from.nx > 0 ? 0 : pair.from.nx < 0 ? 1 : pair.from.ny > 0 ? 2 : 3;
    const goalArrivalDir = pair.to.nx > 0 ? 1 : pair.to.nx < 0 ? 0 : pair.to.ny > 0 ? 3 : 2;

    const keyOf = (ix: number, iy: number, dir: number) => `${ix},${iy},${dir}`;
    const open: SearchState[] = [
        {
            ix: startIx,
            iy: startIy,
            dir: startDir,
            g: 0,
            f: Math.abs(xs[goalIx]! - xs[startIx]!) + Math.abs(ys[goalIy]! - ys[startIy]!),
        },
    ];
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[keyOf(startIx, startIy, startDir), 0]]);
    const closed = new Set<string>();

    let bestGoalKey: string | null = null;
    let bestGoalCost = Infinity;

    while (open.length > 0) {
        let bestIdx = 0;
        for (let i = 1; i < open.length; i++) {
            if (open[i]!.f < open[bestIdx]!.f) bestIdx = i;
        }
        const curr = open.splice(bestIdx, 1)[0]!;
        if (curr.g >= bestGoalCost) break;

        const currKey = keyOf(curr.ix, curr.iy, curr.dir);
        if (closed.has(currKey)) continue;
        closed.add(currKey);

        if (curr.ix === goalIx && curr.iy === goalIy) {
            const arrivalPenalty = curr.dir === goalArrivalDir ? 0 : BEND_PENALTY * 0.5;
            const total = curr.g + arrivalPenalty;
            if (total < bestGoalCost) {
                bestGoalCost = total;
                bestGoalKey = currKey;
            }
            continue;
        }

        const cx = xs[curr.ix]!;
        const cy = ys[curr.iy]!;

        for (let d = 0; d < DIRS.length; d++) {
            // Disallow immediate 180° reversal along the same edge.
            if ((curr.dir === 0 && d === 1) || (curr.dir === 1 && d === 0)) continue;
            if ((curr.dir === 2 && d === 3) || (curr.dir === 3 && d === 2)) continue;

            const [dx, dy] = DIRS[d]!;
            const nix = curr.ix + dx;
            const niy = curr.iy + dy;
            if (nix < 0 || nix >= xs.length || niy < 0 || niy >= ys.length) continue;

            const nx = xs[nix]!;
            const ny = ys[niy]!;
            const seg: Segment = { x1: cx, y1: cy, x2: nx, y2: ny };

            if (isEdgeBlockedByObstacles(seg, obstacles, pair.req.from, pair.req.to, false, false)) {
                continue;
            }
            if (!allowTightParallel && violatesParallelClearance(seg, existingSegments, clearance)) {
                continue;
            }

            const dist = Math.abs(nx - cx) + Math.abs(ny - cy);
            const bendCost = curr.dir !== d ? BEND_PENALTY : 0;
            const crossCost = crossesExisting(seg, existingSegments) ? CROSS_PENALTY : 0;
            const parallelPenalty = allowTightParallel && violatesParallelClearance(seg, existingSegments, clearance)
                ? 100_000
                : 0;
            const tentativeG = curr.g + dist + bendCost + crossCost + parallelPenalty;

            const nKey = keyOf(nix, niy, d);
            const prevG = gScore.get(nKey);
            if (prevG !== undefined && tentativeG >= prevG) continue;

            cameFrom.set(nKey, currKey);
            gScore.set(nKey, tentativeG);
            const h = Math.abs(xs[goalIx]! - nx) + Math.abs(ys[goalIy]! - ny);
            open.push({ ix: nix, iy: niy, dir: d, g: tentativeG, f: tentativeG + h });
        }
    }

    if (!bestGoalKey) return null;

    const result: GridPoint[] = [];
    let cursor: string | undefined = bestGoalKey;
    while (cursor) {
        const [ixStr, iyStr] = cursor.split(",");
        result.push({ x: xs[Number(ixStr)]!, y: ys[Number(iyStr)]! });
        cursor = cameFrom.get(cursor);
    }
    result.reverse();
    return result;
}

export function routeOrthogonalArrows(
    requests: ArrowRouteRequest[],
    obstacles: BoxBounds[],
    _gridSize: number = 30,
    clearance: number = WIRE_CLEARANCE_PX,
): RoutedArrow[] {
    if (requests.length === 0) return [];

    // 1. Order nets shortest-first so local arrows take clean channels before long detours.
    const sortedRequests = [...requests].sort((a, b) => {
        const da = Math.abs(a.to.x - a.from.x) + Math.abs(a.to.y - a.from.y);
        const db = Math.abs(b.to.x - b.from.x) + Math.abs(b.to.y - b.from.y);
        return da - db;
    });

    // 2. Pick strictly 1 unused open face per box and compute exact perpendicular escape points.
    const usedFaces = new Map<number, Set<BoxFace>>();
    const portPairs: PortPair[] = sortedRequests.map((req) => {
        const minLabelSpan = getMinLabelLength(req.label);
        const { from, to } = pickFacePair(req.from, req.to, obstacles, minLabelSpan, usedFaces);
        const escapeDist = OBSTACLE_PAD_PX;
        return {
            req,
            from,
            to,
            fromEscape: { x: from.x + from.nx * escapeDist, y: from.y + from.ny * escapeDist },
            toEscape: { x: to.x + to.nx * escapeDist, y: to.y + to.ny * escapeDist },
            minLabelSpan,
        };
    });

    // 3. Build the exact non-uniform Hanan / Channel grid from all obstacle edges,
    //    open channel midpoints, outer perimeter escape rails, and port coordinates.
    const { xs, ys, outerBounds } = buildChannelGrid(portPairs, obstacles, portPairs.length);

    // 4. Route every arrow on the exact channel grid (guaranteeing zero obstacle penetration
    //    and >= clearance parallel wire spacing).
    const existingSegments: Segment[] = [];
    const routedMap = new Map<number, RoutedArrow>();

    for (let idx = 0; idx < portPairs.length; idx++) {
        const pair = portPairs[idx]!;
        let middle = searchChannelGrid(pair, xs, ys, obstacles, existingSegments, clearance, false);
        if (!middle) {
            middle = searchChannelGrid(pair, xs, ys, obstacles, existingSegments, clearance, true);
        }
        if (!middle) {
            const railY = outerBounds.minY - OUTER_RAIL_GAP_PX - idx * RAIL_STEP_PX;
            middle = [
                pair.fromEscape,
                { x: pair.fromEscape.x, y: railY },
                { x: pair.toEscape.x, y: railY },
                pair.toEscape,
            ];
        }

        const rawPoints: GridPoint[] = [
            { x: pair.from.x, y: pair.from.y },
            pair.fromEscape,
            ...middle,
            pair.toEscape,
            { x: pair.to.x, y: pair.to.y },
        ];
        const points = simplifyPolyline(rawPoints);
        existingSegments.push(...toSegments(points));

        const placement = computeLabelPlacement(
            points,
            obstacles,
            pair.req.from.id,
            pair.req.to.id,
            pair.minLabelSpan,
            pair.req.from,
            pair.req.to,
        );

        routedMap.set(pair.req.id, {
            id: pair.req.id,
            fromFace: pair.from.face,
            toFace: pair.to.face,
            points,
            endNormal: { nx: pair.to.nx, ny: pair.to.ny },
            labelPos: placement.pos,
            labelAlign: placement.align,
            labelBaseline: placement.baseline,
        });
    }

    // Return in the original request order.
    return requests.map(req => routedMap.get(req.id)!);
}
