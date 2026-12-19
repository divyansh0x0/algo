import EOpDeleteText from "../operations/EOpDeleteText";
import { EOpInsertText } from "../operations/EOpInsertText";
import { OperationDispatcher } from "../operations/OperationDispatcher";
import type { DocumentModel } from "./DocumentModel";
import type { EditorSelection } from "./EditorSelection";

const SETTINGS = {
    tabSize: 6,
};

export class EditorModel {
    carets: number[] = [0];
    readonly selections: EditorSelection[] = [];
    readonly opDispatcher = new OperationDispatcher(this);

    get settings() {
        return SETTINGS;
    }

    constructor(readonly doc: DocumentModel) {
    }

    deleteChars(delta: number): void {
        if (delta === 0) return;

        // Sort descending by offset so earlier edits do not shift pending caret indices.
        const indices = this.carets.map((_, i) => i).sort((a, b) => this.carets[b]! - this.carets[a]!);

        for (const i of indices) {
            const caret = this.carets[i]!;
            const maxOffset = this.doc.getMaxOffset();
            let start = caret;
            let count = delta;

            if (delta > 0) {
                count = Math.min(delta, maxOffset - caret);
                start = caret;
            } else {
                count = Math.min(-delta, caret);
                start = caret - count;
            }

            if (count <= 0) continue;

            this.opDispatcher.execute(new EOpDeleteText(start, count));
            for (let j = 0; j < this.carets.length; j++) {
                if (j === i && delta < 0) {
                    this.carets[j] = start;
                } else if (this.carets[j]! > start) {
                    this.carets[j] = Math.max(start, this.carets[j]! - count);
                }
            }
        }
    }

    insertText(text: string): void {
        if (text.length === 0) return;

        const indices = this.carets.map((_, i) => i).sort((a, b) => this.carets[b]! - this.carets[a]!);
        for (const i of indices) {
            const caret = this.carets[i]!;
            this.opDispatcher.execute(new EOpInsertText(caret, text));
            for (let j = 0; j < this.carets.length; j++) {
                if (this.carets[j]! >= caret) {
                    this.carets[j]! += text.length;
                }
            }
        }
    }

    hasSelections(): boolean {
        return this.selections.length > 0;
    }

    insertAt(offset: number, text: string): void {
        this.opDispatcher.execute(new EOpInsertText(offset, text));
    }
}
