import type { EditorModel } from "../model/EditorModel";
import type EditorOperation from "./EditorOperation";
import { EOpIndent } from "./EOpIndent";

/**
 * Removes up to `tabSize` leading spaces from each specified line.
 * Processes rows from highest index to lowest and records exact removed counts
 * so `invert()` restores the exact whitespace removed.
 */
export class EOpOutdent implements EditorOperation {
    private removedCounts = new Map<number, number>();

    constructor(
        private readonly rows: number[],
        private readonly tabSize: number,
        private readonly exactCounts?: Map<number, number>,
    ) {
    }

    apply(model: EditorModel): void {
        this.removedCounts = new Map<number, number>();
        const sortedDesc = [...this.rows].sort((a, b) => b - a);

        for (const row of sortedDesc) {
            const lineStart = model.doc.getLineTable().getLineStart(row);
            const lineText = model.doc.getLineText(row);
            const limit = this.exactCounts?.get(row) ?? this.tabSize;

            let spaces = 0;
            while (spaces < lineText.length && lineText[spaces] === " " && spaces < limit) {
                spaces++;
            }

            if (spaces > 0) {
                model.doc.deleteRange(lineStart, spaces);
                this.removedCounts.set(row, spaces);
            }
        }
    }

    invert(): EditorOperation {
        return new EOpIndent(Array.from(this.removedCounts.keys()), this.tabSize, new Map(this.removedCounts));
    }

    static canOutdent(model: EditorModel, startRow: number, endRow: number): boolean {
        for (let line = startRow; line <= endRow; line++) {
            const lineText = model.doc.getLineText(line);
            if (lineText.length > 0 && lineText[0] === " ") {
                return true;
            }
        }
        return false;
    }

    getOutdentedLines(): number[] {
        return Array.from(this.removedCounts.keys());
    }

    getRemovedCount(row: number): number {
        return this.removedCounts.get(row) ?? 0;
    }

    getTotalRemoved(): number {
        let total = 0;
        for (const count of this.removedCounts.values()) {
            total += count;
        }
        return total;
    }
}
