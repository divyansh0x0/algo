export class LineMap {
    private lineStarts: number[] = [0];

    push(pos: number): void {
        this.lineStarts.push(pos);
    }

    getLine(pos: number): number {
        const target = Math.max(0, pos);
        let low = 0;
        let high = this.lineStarts.length - 1;

        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            if (this.lineStarts[mid]! <= target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }

        return Math.max(0, high);
    }

    indexToLineCol(offset: number): [number, number] {
        const target = Math.max(0, offset);
        const line = this.getLine(target);
        const col = Math.max(0, target - (this.lineStarts[line] ?? 0));
        return [line, col];
    }
}
