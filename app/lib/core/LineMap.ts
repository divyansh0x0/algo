import { findFloorIndex } from "./utils/binarySearch";

export class LineMap {
    private lineStarts: number[] = [0];

    push(pos: number): void {
        this.lineStarts.push(pos);
    }

    getLine(pos: number): number {
        const target = Math.max(0, pos);
        return findFloorIndex(this.lineStarts, target);
    }

    indexToLineCol(offset: number): [number, number] {
        const target = Math.max(0, offset);
        const line = this.getLine(target);
        const col = Math.max(0, target - (this.lineStarts[line] ?? 0));
        return [line, col];
    }
}
