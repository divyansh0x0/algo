import type { EditorModel } from "../model/EditorModel";
import type EditorOperation from "./EditorOperation";
import { EOpOutdent } from "./EOpOutdent";

/**
 * Inserts spaces at the beginning of each line in `rows`.
 * Processes rows from highest index to lowest so earlier line offsets stay valid.
 */
export class EOpIndent implements EditorOperation {
    constructor(
        private readonly rows: number[],
        private readonly tabSize: number,
        private readonly spacesPerRow?: Map<number, number>,
    ) {
    }

    apply(model: EditorModel): void {
        const sortedDesc = [...this.rows].sort((a, b) => b - a);
        for (const row of sortedDesc) {
            const count = this.spacesPerRow?.get(row) ?? this.tabSize;
            if (count <= 0) continue;
            const offset = model.doc.getLineTable().getLineStart(row);
            model.doc.insertText(offset, " ".repeat(count));
        }
    }

    invert(): EditorOperation {
        return new EOpOutdent(this.rows, this.tabSize, this.spacesPerRow);
    }
}
