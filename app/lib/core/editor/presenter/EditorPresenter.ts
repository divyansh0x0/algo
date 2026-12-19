import { MathUtils } from "../../engine/utils";
import type { EditorPosition } from "../EditorPosition";
import { DocumentModel } from "../model/DocumentModel";
import { EditorModel } from "../model/EditorModel";
import { EditorSelection } from "../model/EditorSelection";
import EOpDeleteText from "../operations/EOpDeleteText";
import { EOpIndent } from "../operations/EOpIndent";
import { EOpOutdent } from "../operations/EOpOutdent";
import {
    CaretMovementDirection,
    type EditorIntent,
    KeybindingService,
    TextUnit
} from "../services/events/keys/KeybindingService";
import type { EditorView } from "../view/EditorView";

const PAGE_STEP_LINES = 10;

class EditorPresenter {
    private readonly model: EditorModel;
    private mouseState = {
        isDown: false,
        startX: 0,
        startY: 0
    };
    private readonly onMouseMoveBound = this.onMouseMove.bind(this);
    private readonly onMouseUpBound = this.onMouseUp.bind(this);
    private readonly keybindingService = new KeybindingService();
    private readonly handlers: {
        [K in EditorIntent["type"]]?: (intent: Extract<EditorIntent, { type: K }>) => void;
    } = {
        insertChar: (intent) => this.insertChar(intent.text),
        deleteLeft: (intent) => this.handleDeleteLeft(intent.unit ?? TextUnit.CHAR),
        deleteRight: (intent) => this.handleDeleteRight(intent.unit ?? TextUnit.CHAR),
        newline: () => this.createNewLine(),
        move: (intent) => this.handleCaretMovement(intent.direction, intent.extendsSelection ?? false, intent.unit ?? TextUnit.CHAR),
        indent: () => this.indent(),
        outdent: () => this.outdent(),
        selectAll: () => this.selectAll(),
        copy: () => { void this.copySelection(); },
        cut: () => { void this.cutSelection(); },
        paste: () => { void this.pasteFromClipboard(); },
        undo: () => this.undo(),
        redo: () => this.redo(),
    };

    constructor(private view: EditorView) {
        view.onKeyDown(this.onKeyDown.bind(this));
        view.onMouseDown(this.onMouseDown.bind(this));

        this.model = new EditorModel(new DocumentModel());
        if (typeof window !== "undefined") {
            window.requestAnimationFrame(() => {
                this.view.render(this.model);
            });
        }
    }

    dispose(): void {
        if (typeof window !== "undefined") {
            window.removeEventListener("mousemove", this.onMouseMoveBound);
            window.removeEventListener("mouseup", this.onMouseUpBound);
        }
    }

    getCode(): string {
        return this.model.doc.getText();
    }

    setCode(code: string): void {
        this.model.doc.clearAll();
        this.model.doc.insertText(0, code);
        this.model.opDispatcher.clear();
        this.model.carets = [0];
        this.model.selections.length = 0;
        this.renderView();
    }

    clampEditorPosition(position: EditorPosition): void {
        const lineCount = this.model.doc.getLineCount();
        const maxLine = Math.max(0, lineCount - 1);
        position.line = MathUtils.clamp(position.line, 0, maxLine);

        const lineTable = this.model.doc.getLineTable();
        const lineStart = lineTable.getLineStart(position.line);
        const lineEnd = lineTable.getLineEnd(position.line);
        const maxCol = Math.max(0, lineEnd - lineStart);
        position.column = MathUtils.clamp(position.column, 0, maxCol);
    }

    private onKeyDown(event: KeyboardEvent): void {
        const editorIntent = this.keybindingService.resolve(
            event.ctrlKey,
            event.altKey,
            event.shiftKey,
            event.metaKey,
            event.code,
            event.key
        );
        if (!editorIntent) return;

        if (editorIntent.type === "unknown") return;
        event.stopImmediatePropagation();
        event.preventDefault();

        const handler = this.handlers[editorIntent.type] as ((intent: typeof editorIntent) => void) | undefined;
        handler?.(editorIntent);
    }

    private onMouseUp(): void {
        this.mouseState.isDown = false;
        window.removeEventListener("mousemove", this.onMouseMoveBound);
        window.removeEventListener("mouseup", this.onMouseUpBound);
        this.renderView();
    }

    private onMouseDown(event: MouseEvent): void {
        this.mouseState.isDown = true;
        this.mouseState.startX = event.clientX;
        this.mouseState.startY = event.clientY;

        const position = this.getEditorPosition(event);
        this.clampEditorPosition(position);
        this.updateCaret(position);
        this.resetSelection();
        this.ensureSelectionAnchor();
        this.renderView();

        window.addEventListener("mousemove", this.onMouseMoveBound);
        window.addEventListener("mouseup", this.onMouseUpBound);
    }

    private onMouseMove(event: MouseEvent): void {
        if (!this.mouseState.isDown) return;

        const position = this.getEditorPosition(event);
        this.clampEditorPosition(position);
        this.updateCaret(position);
        this.updateSelection();
        this.renderView();
    }

    private getEditorPosition(event: MouseEvent): EditorPosition {
        return this.view.getEditorPosition(event.clientX, event.clientY);
    }

    private insertChar(text: string): void {
        if (this.model.hasSelections()) {
            this.deleteSelection();
        }
        this.model.insertText(text);
        this.renderView();
    }

    private deleteChars(delta: number): void {
        if (delta === 0) return;
        this.model.deleteChars(delta);
        this.renderView();
    }

    private renderView(): void {
        this.view.render(this.model);
    }

    private updateCaret(position: EditorPosition): void {
        const offset = this.model.doc.getCharacterOffset(position.line, position.column);
        this.model.carets = [offset];
    }

    private updateSelection(): void {
        for (let i = 0; i < this.model.carets.length; i++) {
            const caret = this.model.carets[i];
            const selection = this.model.selections[i];
            if (caret === undefined || !selection) continue;
            selection.head = caret;
        }
    }

    private ensureSelectionAnchor(): void {
        if (this.model.selections.length !== this.model.carets.length) {
            this.model.selections.length = this.model.carets.length;
            for (let i = 0; i < this.model.carets.length; i++) {
                const caret = this.model.carets[i];
                if (caret === undefined) continue;
                this.model.selections[i] = new EditorSelection(caret, caret);
            }
        }
    }

    private moveCaretVerticallyBy(delta: number): void {
        const doc = this.model.doc;
        for (let i = 0; i < this.model.carets.length; i++) {
            const caret = this.model.carets[i]!;
            const pos = doc.getLineAndColumn(caret);
            const targetLine = MathUtils.clamp(pos.line + delta, 0, Math.max(0, doc.getLineCount() - 1));
            this.model.carets[i] = doc.getCharacterOffset(targetLine, pos.column);
        }
    }

    private moveCaretHorizontallyBy(delta: number): void {
        const maxOffset = this.model.doc.getMaxOffset();
        for (let i = 0; i < this.model.carets.length; i++) {
            const caretOffset = this.model.carets[i]!;
            this.model.carets[i] = MathUtils.clamp(caretOffset + delta, 0, maxOffset);
        }
    }

    private moveCaretToLineEdge(end: boolean): void {
        const doc = this.model.doc;
        const lineTable = doc.getLineTable();
        for (let i = 0; i < this.model.carets.length; i++) {
            const caret = this.model.carets[i]!;
            const { line } = doc.getLineAndColumn(caret);
            this.model.carets[i] = end ? lineTable.getLineEnd(line) : lineTable.getLineStart(line);
        }
    }

    private createNewLine(): void {
        this.insertChar("\n");
    }

    private resetSelection(): void {
        this.model.selections.length = 0;
    }

    private handleDeleteLeft(unit: TextUnit): void {
        if (this.model.selections.length > 0 && this.hasNonEmptySelection()) {
            this.deleteSelection();
            return;
        }
        this.resetSelection();
        if (unit === TextUnit.CHAR) {
            this.deleteChars(-1);
            return;
        }
        this.deleteWord(-1);
    }

    private handleDeleteRight(unit: TextUnit): void {
        if (this.model.selections.length > 0 && this.hasNonEmptySelection()) {
            this.deleteSelection();
            return;
        }
        this.resetSelection();
        if (unit === TextUnit.CHAR) {
            this.deleteChars(1);
            return;
        }
        this.deleteWord(1);
    }

    private hasNonEmptySelection(): boolean {
        return this.model.selections.some(sel => sel.min() !== sel.max());
    }

    private deleteSelection(): void {
        if (this.model.selections.length === 0) return;

        const indices = this.model.selections.map((_, i) => i)
            .sort((a, b) => (this.model.selections[b]?.min() ?? 0) - (this.model.selections[a]?.min() ?? 0));

        for (const i of indices) {
            const selection = this.model.selections[i];
            if (!selection) continue;
            const start = selection.min();
            const count = selection.max() - start;
            if (count > 0) {
                this.model.opDispatcher.execute(new EOpDeleteText(start, count));
            }
            this.model.carets[i] = start;
        }
        this.resetSelection();
        this.renderView();
    }

    private handleCaretMovement(direction: CaretMovementDirection, extendsSelection: boolean, unit: TextUnit): void {
        if (extendsSelection) {
            this.ensureSelectionAnchor();
        } else {
            this.resetSelection();
        }

        switch (direction) {
            case CaretMovementDirection.UP:
                this.moveCaretVerticallyBy(-1);
                break;
            case CaretMovementDirection.DOWN:
                this.moveCaretVerticallyBy(1);
                break;
            case CaretMovementDirection.LEFT:
                if (unit === TextUnit.CHAR) this.moveCaretHorizontallyBy(-1);
                else this.moveCaretByWord(-1);
                break;
            case CaretMovementDirection.RIGHT:
                if (unit === TextUnit.CHAR) this.moveCaretHorizontallyBy(1);
                else this.moveCaretByWord(1);
                break;
            case CaretMovementDirection.LINE_START:
                this.moveCaretToLineEdge(false);
                break;
            case CaretMovementDirection.LINE_END:
                this.moveCaretToLineEdge(true);
                break;
            case CaretMovementDirection.PAGE_UP:
                this.moveCaretVerticallyBy(-PAGE_STEP_LINES);
                break;
            case CaretMovementDirection.PAGE_DOWN:
                this.moveCaretVerticallyBy(PAGE_STEP_LINES);
                break;
        }

        if (extendsSelection) {
            this.updateSelection();
        }
        this.renderView();
    }

    private getAdjacentWordLength(caret: number, direction: -1 | 1): number {
        const wordRegex = /\w/;
        const { line, column } = this.model.doc.getLineAndColumn(caret);
        const text = this.model.doc.getLineText(line);

        let k = column;
        if (direction < 0) {
            while (k > 0 && wordRegex.test(text[k - 1]!)) k--;
        } else {
            while (k < text.length && wordRegex.test(text[k]!)) k++;
        }
        if (k === column) {
            k += direction;
        }
        return k - column;
    }

    private deleteWord(direction: -1 | 1): void {
        const indices = this.model.carets.map((_, i) => i).sort((a, b) => this.model.carets[b]! - this.model.carets[a]!);
        for (const i of indices) {
            const caret = this.model.carets[i]!;
            const delta = this.getAdjacentWordLength(caret, direction);
            if (delta === 0) continue;

            const maxOffset = this.model.doc.getMaxOffset();
            const start = delta > 0 ? caret : Math.max(0, caret + delta);
            const count = delta > 0 ? Math.min(delta, maxOffset - caret) : caret - start;
            if (count <= 0) continue;

            this.model.opDispatcher.execute(new EOpDeleteText(start, count));
            this.model.carets[i] = start;
        }
        this.renderView();
    }

    private moveCaretByWord(direction: -1 | 1): void {
        const maxOffset = this.model.doc.getMaxOffset();
        for (let i = 0; i < this.model.carets.length; i++) {
            const caret = this.model.carets[i]!;
            const delta = this.getAdjacentWordLength(caret, direction);
            this.model.carets[i] = MathUtils.clamp(caret + delta, 0, maxOffset);
        }
    }

    private selectAll(): void {
        const maxOffset = this.model.doc.getMaxOffset();
        this.model.carets = [maxOffset];
        this.model.selections.length = 0;
        this.model.selections.push(new EditorSelection(0, maxOffset));
        this.renderView();
    }

    private getSelectedText(): string {
        const selection = this.model.selections[0];
        if (!selection) return "";
        return this.model.doc.getText().slice(selection.min(), selection.max());
    }

    private async copySelection(): Promise<void> {
        const text = this.getSelectedText();
        if (!text || typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            // Clipboard permission may be denied outside user gesture contexts.
        }
    }

    private async cutSelection(): Promise<void> {
        const text = this.getSelectedText();
        if (!text) return;
        await this.copySelection();
        this.deleteSelection();
    }

    private async pasteFromClipboard(): Promise<void> {
        if (typeof navigator === "undefined" || !navigator.clipboard?.readText) return;
        try {
            const text = await navigator.clipboard.readText();
            if (text.length > 0) {
                this.insertChar(text);
            }
        } catch {
            // Clipboard read may be denied by browser permissions.
        }
    }

    private undo(): void {
        this.model.opDispatcher.undo();
        this.clampCaretsAndSelections();
        this.renderView();
    }

    private redo(): void {
        this.model.opDispatcher.redo();
        this.clampCaretsAndSelections();
        this.renderView();
    }

    private clampCaretsAndSelections(): void {
        const maxOffset = this.model.doc.getMaxOffset();
        for (let i = 0; i < this.model.carets.length; i++) {
            this.model.carets[i] = MathUtils.clamp(this.model.carets[i]!, 0, maxOffset);
        }
        for (const selection of this.model.selections) {
            selection.anchor = MathUtils.clamp(selection.anchor, 0, maxOffset);
            selection.head = MathUtils.clamp(selection.head, 0, maxOffset);
        }
    }

    private indentLines(lineStart: number, lineEnd: number, tabSize: number): void {
        const rows: number[] = [];
        for (let i = lineStart; i <= lineEnd; i++) {
            rows.push(i);
        }
        this.model.opDispatcher.execute(new EOpIndent(rows, tabSize));
    }

    private indent(): void {
        const tabSize = this.model.settings.tabSize;
        const tab = " ".repeat(tabSize);
        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            const lineTable = this.model.doc.getLineTable();
            for (let i = 0; i < this.model.selections.length; i++) {
                const selection = this.model.selections[i];
                if (!selection) continue;
                const lineStart = lineTable.findLineNumber(selection.min());
                const lineEnd = lineTable.findLineNumber(selection.max());
                const lineCount = lineEnd - lineStart + 1;
                this.indentLines(lineStart, lineEnd, tabSize);
                if (!selection.isReversed()) {
                    selection.anchor += tabSize;
                    selection.head += tabSize * lineCount;
                } else {
                    selection.head += tabSize;
                    selection.anchor += tabSize * lineCount;
                }
                this.model.carets[i] = selection.head;
            }
            this.renderView();
            return;
        }
        this.insertChar(tab);
    }

    private outdentLines(startRow: number, endRow: number, tabSize: number): EOpOutdent {
        const rows: number[] = [];
        for (let line = startRow; line <= endRow; line++) {
            rows.push(line);
        }
        const op = new EOpOutdent(rows, tabSize);
        this.model.opDispatcher.execute(op);
        return op;
    }

    private outdent(): void {
        const tabSize = this.model.settings.tabSize;
        const lineTable = this.model.doc.getLineTable();

        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            for (let i = 0; i < this.model.selections.length; i++) {
                const selection = this.model.selections[i];
                if (!selection) continue;
                const startRow = lineTable.findLineNumber(selection.min());
                const endRow = lineTable.findLineNumber(selection.max());
                if (!EOpOutdent.canOutdent(this.model, startRow, endRow)) continue;

                const anchorRow = lineTable.findLineNumber(selection.anchor);
                const headRow = lineTable.findLineNumber(selection.head);
                const op = this.outdentLines(startRow, endRow, tabSize);
                const totalRemoved = op.getTotalRemoved();
                const anchorRemoved = op.getRemovedCount(anchorRow);
                const headRemoved = op.getRemovedCount(headRow);

                if (!selection.isReversed()) {
                    selection.anchor = Math.max(0, selection.anchor - anchorRemoved);
                    selection.head = Math.max(0, selection.head - totalRemoved);
                } else {
                    selection.head = Math.max(0, selection.head - headRemoved);
                    selection.anchor = Math.max(0, selection.anchor - totalRemoved);
                }
                this.model.carets[i] = selection.head;
            }
            this.renderView();
            return;
        }

        const caret = this.model.carets[0];
        if (caret === undefined) return;
        const caretLine = lineTable.findLineNumber(caret);
        if (!EOpOutdent.canOutdent(this.model, caretLine, caretLine)) return;

        const op = this.outdentLines(caretLine, caretLine, tabSize);
        const removed = op.getRemovedCount(caretLine);
        if (removed > 0) {
            this.model.carets[0] = Math.max(0, caret - removed);
        }
        this.renderView();
    }
}

export default EditorPresenter;
