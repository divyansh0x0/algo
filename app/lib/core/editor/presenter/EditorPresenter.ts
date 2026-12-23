import {
    buildKeymapEntries,
} from "../../settings/keybindingCatalog";
import type { KeybindingPresetId } from "../../settings/types";
import { MathUtils } from "../../utils/MathUtils";
import type { EditorPosition } from "../EditorPosition";
import { DocumentModel } from "../model/DocumentModel";
import { EditorModel, type EditorSettings } from "../model/EditorModel";
import { EditorSelection } from "../model/EditorSelection";
import EOpDeleteText from "../operations/EOpDeleteText";
import { EOpIndent } from "../operations/EOpIndent";
import { EOpInsertText } from "../operations/EOpInsertText";
import { EOpOutdent } from "../operations/EOpOutdent";
import {
    AUTO_CLOSE_PAIRS,
    getLeadingIndentation,
    getWordRangeAt,
} from "../services/editingHelpers";
import {
    CaretMovementDirection,
    type EditorIntent,
    KeybindingService,
    TextUnit,
} from "../services/events/keys/KeybindingService";
import type { EditorView, SearchMatchRange } from "../view/EditorView";

const PAGE_STEP_LINES = 10;
const CLOSING_CHARS = new Set([")", "]", "}", "\"", "'"]);

export interface FindOptions {
    caseSensitive?: boolean;
}

class EditorPresenter {
    private readonly model: EditorModel;
    private mouseState = {
        isDown: false,
        startX: 0,
        startY: 0,
    };
    private readonly onMouseMoveBound = this.onMouseMove.bind(this);
    private readonly onMouseUpBound = this.onMouseUp.bind(this);
    private readonly keybindingService = new KeybindingService();
    private onCodeChangeCallback: ((code: string) => void) | null = null;
    private onFindRequestCallback: ((mode: "find" | "replace") => void) | null = null;
    private searchQuery = "";
    private searchOptions: FindOptions = {};
    private searchMatches: { start: number; end: number }[] = [];
    private activeSearchIndex = -1;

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
        toggleComment: () => this.toggleLineComment(),
        find: () => this.onFindRequestCallback?.("find"),
        replace: () => this.onFindRequestCallback?.("replace"),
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
        view.onTextInput?.((text) => this.insertRawText(text));
        view.onDoubleClick?.((event) => this.onDoubleClick(event));
        view.onTripleClick?.((event) => this.onTripleClick(event));

        this.model = new EditorModel(new DocumentModel());
        if (typeof window !== "undefined") {
            window.requestAnimationFrame(() => {
                this.view.render(this.model);
            });
        }
    }

    onCodeChange(callback: (code: string) => void): void {
        this.onCodeChangeCallback = callback;
    }

    onFindRequest(callback: (mode: "find" | "replace") => void): void {
        this.onFindRequestCallback = callback;
    }

    updateSettings(settings: Partial<EditorSettings>): void {
        this.model.updateSettings(settings);
    }

    updateKeybindings(preset: KeybindingPresetId, overrides: Record<string, string>): void {
        this.keybindingService.setBindings(buildKeymapEntries(preset, overrides));
    }

    getSettings(): EditorSettings {
        return { ...this.model.settings };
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
        this.model.doc.setText(code);
        this.model.opDispatcher.clear();
        this.model.carets = [0];
        this.model.selections.length = 0;
        if (this.searchQuery) {
            this.updateSearchMatches(false);
        }
        this.renderViewImmediate();
    }

    clampEditorPosition(position: EditorPosition): void {
        const lineCount = this.model.doc.getLineCount();
        const maxLine = Math.max(0, lineCount - 1);
        position.line = MathUtils.clamp(position.line, 0, maxLine);

        const { start: lineStart, end: lineEnd } = this.model.doc.getLineRange(position.line);
        const maxCol = Math.max(0, lineEnd - lineStart);
        position.column = MathUtils.clamp(position.column, 0, maxCol);
    }

    // --- Find and Replace ---

    setSearchQuery(query: string, options: FindOptions = {}): { total: number; activeIndex: number } {
        this.searchQuery = query;
        this.searchOptions = options;
        return this.updateSearchMatches(true);
    }

    clearSearch(): void {
        this.searchQuery = "";
        this.searchMatches = [];
        this.activeSearchIndex = -1;
        this.view.setSearchMatches?.([]);
    }

    findNext(): { total: number; activeIndex: number } {
        if (this.searchMatches.length === 0) return { total: 0, activeIndex: -1 };
        this.activeSearchIndex = (this.activeSearchIndex + 1) % this.searchMatches.length;
        this.focusActiveSearchMatch();
        return { total: this.searchMatches.length, activeIndex: this.activeSearchIndex };
    }

    findPrevious(): { total: number; activeIndex: number } {
        if (this.searchMatches.length === 0) return { total: 0, activeIndex: -1 };
        this.activeSearchIndex = (this.activeSearchIndex - 1 + this.searchMatches.length) % this.searchMatches.length;
        this.focusActiveSearchMatch();
        return { total: this.searchMatches.length, activeIndex: this.activeSearchIndex };
    }

    replaceCurrent(replacement: string): { total: number; activeIndex: number } {
        if (this.activeSearchIndex < 0 || this.activeSearchIndex >= this.searchMatches.length) {
            return { total: this.searchMatches.length, activeIndex: this.activeSearchIndex };
        }
        const match = this.searchMatches[this.activeSearchIndex]!;
        this.model.opDispatcher.runGrouped(() => {
            this.model.opDispatcher.execute(new EOpDeleteText(match.start, match.end - match.start));
            if (replacement.length > 0) {
                this.model.opDispatcher.execute(new EOpInsertText(match.start, replacement));
            }
            this.model.carets = [match.start + replacement.length];
            this.model.selections.length = 0;
        });
        this.notifyCodeChanged();
        const status = this.updateSearchMatches(false);
        if (this.searchMatches.length > 0) {
            this.activeSearchIndex = Math.min(this.activeSearchIndex, this.searchMatches.length - 1);
            this.focusActiveSearchMatch();
        } else {
            this.scheduleRender();
        }
        return { total: status.total, activeIndex: this.activeSearchIndex };
    }

    replaceAll(replacement: string): number {
        if (this.searchMatches.length === 0) return 0;
        const count = this.searchMatches.length;
        const matchesDesc = [...this.searchMatches].sort((a, b) => b.start - a.start);
        this.model.opDispatcher.runGrouped(() => {
            for (const match of matchesDesc) {
                this.model.opDispatcher.execute(new EOpDeleteText(match.start, match.end - match.start));
                if (replacement.length > 0) {
                    this.model.opDispatcher.execute(new EOpInsertText(match.start, replacement));
                }
            }
            this.model.selections.length = 0;
            this.clampCaretsAndSelections();
        });
        this.notifyCodeChanged();
        this.updateSearchMatches(false);
        this.scheduleRender();
        return count;
    }

    private updateSearchMatches(jumpToFirst: boolean): { total: number; activeIndex: number } {
        if (!this.searchQuery) {
            this.searchMatches = [];
            this.activeSearchIndex = -1;
            this.view.setSearchMatches?.([]);
            return { total: 0, activeIndex: -1 };
        }
        const text = this.model.doc.getText();
        const haystack = this.searchOptions.caseSensitive ? text : text.toLowerCase();
        const needle = this.searchOptions.caseSensitive ? this.searchQuery : this.searchQuery.toLowerCase();

        const matches: { start: number; end: number }[] = [];
        let cursor = 0;
        while (cursor <= haystack.length - needle.length) {
            const idx = haystack.indexOf(needle, cursor);
            if (idx === -1) break;
            matches.push({ start: idx, end: idx + needle.length });
            cursor = idx + Math.max(1, needle.length);
        }

        this.searchMatches = matches;
        if (matches.length === 0) {
            this.activeSearchIndex = -1;
        } else if (jumpToFirst) {
            const caret = this.model.carets[0] ?? 0;
            const afterIdx = matches.findIndex(m => m.start >= caret);
            this.activeSearchIndex = afterIdx >= 0 ? afterIdx : 0;
        } else {
            this.activeSearchIndex = Math.min(Math.max(0, this.activeSearchIndex), matches.length - 1);
        }

        this.pushSearchHighlights();
        if (jumpToFirst && this.activeSearchIndex >= 0) {
            this.focusActiveSearchMatch();
        }
        return { total: matches.length, activeIndex: this.activeSearchIndex };
    }

    private focusActiveSearchMatch(): void {
        const match = this.searchMatches[this.activeSearchIndex];
        if (!match) return;
        this.model.selections.length = 0;
        this.model.selections.push(new EditorSelection(match.start, match.end));
        this.model.carets = [match.end];
        this.pushSearchHighlights();
        this.scheduleRender();
    }

    private pushSearchHighlights(): void {
        const ranges: SearchMatchRange[] = this.searchMatches.map((m, idx) => ({
            start: m.start,
            end: m.end,
            active: idx === this.activeSearchIndex,
        }));
        this.view.setSearchMatches?.(ranges);
    }

    // --- Event Handling ---

    private onKeyDown(event: KeyboardEvent): void {
        const editorIntent = this.keybindingService.resolve(
            event.ctrlKey,
            event.altKey,
            event.shiftKey,
            event.metaKey,
            event.code,
            event.key,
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
        this.scheduleRender();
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
        this.model.opDispatcher.breakGroup();
        this.scheduleRender();

        window.addEventListener("mousemove", this.onMouseMoveBound);
        window.addEventListener("mouseup", this.onMouseUpBound);
    }

    private onDoubleClick(event: MouseEvent): void {
        const position = this.getEditorPosition(event);
        this.clampEditorPosition(position);
        const lineText = this.model.doc.getLineText(position.line);
        const { start, end } = getWordRangeAt(lineText, position.column);
        const lineStart = this.model.doc.getLineStart(position.line);
        this.model.selections.length = 0;
        this.model.selections.push(new EditorSelection(lineStart + start, lineStart + end));
        this.model.carets = [lineStart + end];
        this.model.opDispatcher.breakGroup();
        this.scheduleRender();
    }

    private onTripleClick(event: MouseEvent): void {
        const position = this.getEditorPosition(event);
        this.clampEditorPosition(position);
        const lineStart = this.model.doc.getLineStart(position.line);
        const lineEnd = Math.min(this.model.doc.getMaxOffset(), this.model.doc.getLineEnd(position.line) + 1);
        this.model.selections.length = 0;
        this.model.selections.push(new EditorSelection(lineStart, lineEnd));
        this.model.carets = [lineEnd];
        this.model.opDispatcher.breakGroup();
        this.scheduleRender();
    }

    private onMouseMove(event: MouseEvent): void {
        if (!this.mouseState.isDown) return;

        this.view.autoScrollForPointer?.(event.clientY);
        const position = this.getEditorPosition(event);
        this.clampEditorPosition(position);
        this.updateCaret(position);
        this.updateSelection();
        this.scheduleRender();
    }

    private getEditorPosition(event: MouseEvent): EditorPosition {
        return this.view.getEditorPosition(event.clientX, event.clientY);
    }

    // --- Text Editing ---

    private insertRawText(text: string): void {
        if (text.length === 0) return;
        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            this.model.opDispatcher.runGrouped(() => {
                this.deleteSelectionWithoutRender();
                this.model.insertText(text);
            });
        } else {
            this.model.insertText(text);
        }
        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private insertChar(text: string): void {
        if (text.length === 1 && !this.hasNonEmptySelection()) {
            const caret = this.model.carets[0] ?? 0;
            const nextChar = this.model.doc.getTextRange(caret, caret + 1);

            // Step over a matching closing bracket or quote already under the caret.
            if (CLOSING_CHARS.has(text) && nextChar === text) {
                this.model.carets[0] = caret + 1;
                this.model.opDispatcher.breakGroup();
                this.scheduleRender();
                return;
            }

            // Auto-close matching opening pairs.
            const closing = AUTO_CLOSE_PAIRS[text];
            if (closing && (text !== "\"" && text !== "'" || nextChar !== text)) {
                this.model.opDispatcher.runGrouped(() => {
                    this.model.opDispatcher.execute(new EOpInsertText(caret, text + closing));
                    this.model.carets[0] = caret + 1;
                });
                this.notifyCodeChanged();
                this.scheduleRender();
                return;
            }
        }

        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            this.model.opDispatcher.runGrouped(() => {
                this.deleteSelectionWithoutRender();
                this.model.insertText(text);
            });
        } else {
            this.model.insertText(text);
        }
        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private deleteChars(delta: number): void {
        if (delta === 0) return;

        // Deleting an empty auto-closed pair removes both characters together.
        if (delta === -1 && this.model.carets.length === 1 && !this.hasNonEmptySelection()) {
            const caret = this.model.carets[0]!;
            if (caret > 0 && caret < this.model.doc.getMaxOffset()) {
                const prev = this.model.doc.getTextRange(caret - 1, caret);
                const next = this.model.doc.getTextRange(caret, caret + 1);
                if (AUTO_CLOSE_PAIRS[prev] === next) {
                    this.model.opDispatcher.runGrouped(() => {
                        this.model.opDispatcher.execute(new EOpDeleteText(caret - 1, 2));
                        this.model.carets[0] = caret - 1;
                    });
                    this.notifyCodeChanged();
                    this.scheduleRender();
                    return;
                }
            }
        }

        this.model.deleteChars(delta);
        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private createNewLine(): void {
        const caret = this.model.carets[0] ?? 0;
        const { line } = this.model.doc.getLineAndColumn(caret);
        const lineText = this.model.doc.getLineText(line);
        const baseIndent = getLeadingIndentation(lineText);
        const prevChar = caret > 0 ? this.model.doc.getTextRange(caret - 1, caret) : "";
        const nextChar = this.model.doc.getTextRange(caret, caret + 1);
        const indentUnit = this.model.getIndentUnit();

        if (prevChar === "{" && nextChar === "}") {
            const insertText = `\n${baseIndent}${indentUnit}\n${baseIndent}`;
            this.model.opDispatcher.runGrouped(() => {
                if (this.hasNonEmptySelection()) {
                    this.deleteSelectionWithoutRender();
                }
                const target = this.model.carets[0] ?? 0;
                this.model.opDispatcher.execute(new EOpInsertText(target, insertText));
                this.model.carets[0] = target + 1 + baseIndent.length + indentUnit.length;
            });
            this.notifyCodeChanged();
            this.scheduleRender();
            return;
        }

        const extraIndent = prevChar === "{" ? indentUnit : "";
        this.insertRawText(`\n${baseIndent}${extraIndent}`);
    }

    private toggleLineComment(): void {
        const doc = this.model.doc;
        let startLine = 0;
        let endLine = 0;

        if (this.hasNonEmptySelection()) {
            const sel = this.model.selections[0]!;
            startLine = doc.findLineNumber(sel.min());
            endLine = doc.findLineNumber(sel.max());
        } else {
            const caret = this.model.carets[0] ?? 0;
            startLine = doc.findLineNumber(caret);
            endLine = startLine;
        }

        let allCommented = true;
        for (let line = startLine; line <= endLine; line++) {
            const text = doc.getLineText(line).replace(/\n$/, "");
            if (text.trim().length > 0 && !text.trimStart().startsWith("//")) {
                allCommented = false;
                break;
            }
        }

        this.model.opDispatcher.runGrouped(() => {
            for (let line = endLine; line >= startLine; line--) {
                const lineStart = doc.getLineStart(line);
                const text = doc.getLineText(line);
                const leading = getLeadingIndentation(text);
                const contentStart = lineStart + leading.length;
                const rest = text.slice(leading.length);

                if (allCommented) {
                    if (rest.startsWith("// ")) {
                        this.model.opDispatcher.execute(new EOpDeleteText(contentStart, 3));
                    } else if (rest.startsWith("//")) {
                        this.model.opDispatcher.execute(new EOpDeleteText(contentStart, 2));
                    }
                } else {
                    this.model.opDispatcher.execute(new EOpInsertText(contentStart, "// "));
                }
            }
            this.clampCaretsAndSelections();
        });

        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private renderViewImmediate(): void {
        this.view.render(this.model);
    }

    private scheduleRender(): void {
        if (typeof this.view.requestRender === "function") {
            this.view.requestRender(this.model);
        } else {
            this.view.render(this.model);
        }
    }

    private notifyCodeChanged(): void {
        if (this.searchQuery) {
            this.updateSearchMatches(false);
        }
        this.onCodeChangeCallback?.(this.model.doc.getText());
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
        for (let i = 0; i < this.model.carets.length; i++) {
            const caret = this.model.carets[i]!;
            const { line } = doc.getLineAndColumn(caret);
            this.model.carets[i] = end ? doc.getLineEnd(line) : doc.getLineStart(line);
        }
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

    private deleteSelectionWithoutRender(): void {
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
        this.model.opDispatcher.updateLastAfterSnapshot();
    }

    private deleteSelection(): void {
        if (this.model.selections.length === 0) return;
        this.model.opDispatcher.runGrouped(() => {
            this.deleteSelectionWithoutRender();
        });
        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private handleCaretMovement(direction: CaretMovementDirection, extendsSelection: boolean, unit: TextUnit): void {
        this.model.opDispatcher.breakGroup();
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
        this.scheduleRender();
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
        this.model.opDispatcher.runGrouped(() => {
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
        });
        this.notifyCodeChanged();
        this.scheduleRender();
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
        this.model.opDispatcher.breakGroup();
        this.scheduleRender();
    }

    private getSelectedText(): string {
        const selection = this.model.selections[0];
        if (!selection) return "";
        return this.model.doc.getTextRange(selection.min(), selection.max());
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
                this.insertRawText(text);
            }
        } catch {
            // Clipboard read may be denied by browser permissions.
        }
    }

    private undo(): void {
        this.model.opDispatcher.undo();
        this.clampCaretsAndSelections();
        this.notifyCodeChanged();
        this.scheduleRender();
    }

    private redo(): void {
        this.model.opDispatcher.redo();
        this.clampCaretsAndSelections();
        this.notifyCodeChanged();
        this.scheduleRender();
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
        const tab = this.model.getIndentUnit();
        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            const doc = this.model.doc;
            this.model.opDispatcher.runGrouped(() => {
                for (let i = 0; i < this.model.selections.length; i++) {
                    const selection = this.model.selections[i];
                    if (!selection) continue;
                    const lineStart = doc.findLineNumber(selection.min());
                    const lineEnd = doc.findLineNumber(selection.max());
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
            });
            this.notifyCodeChanged();
            this.scheduleRender();
            return;
        }
        this.insertRawText(tab);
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
        const doc = this.model.doc;

        if (this.model.hasSelections() && this.hasNonEmptySelection()) {
            this.model.opDispatcher.runGrouped(() => {
                for (let i = 0; i < this.model.selections.length; i++) {
                    const selection = this.model.selections[i];
                    if (!selection) continue;
                    const startRow = doc.findLineNumber(selection.min());
                    const endRow = doc.findLineNumber(selection.max());
                    if (!EOpOutdent.canOutdent(this.model, startRow, endRow)) continue;

                    const anchorRow = doc.findLineNumber(selection.anchor);
                    const headRow = doc.findLineNumber(selection.head);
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
            });
            this.notifyCodeChanged();
            this.scheduleRender();
            return;
        }

        const caret = this.model.carets[0];
        if (caret === undefined) return;
        const caretLine = doc.findLineNumber(caret);
        if (!EOpOutdent.canOutdent(this.model, caretLine, caretLine)) return;

        this.model.opDispatcher.runGrouped(() => {
            const op = this.outdentLines(caretLine, caretLine, tabSize);
            const removed = op.getRemovedCount(caretLine);
            if (removed > 0) {
                this.model.carets[0] = Math.max(0, caret - removed);
            }
        });
        this.notifyCodeChanged();
        this.scheduleRender();
    }
}

export default EditorPresenter;
