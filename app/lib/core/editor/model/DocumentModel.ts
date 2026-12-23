import type { EditorPosition } from "../EditorPosition";
import { EditorLineTable, type LineEditResult } from "./EditorLineTable";
import { PieceTable } from "./PieceTable";

export interface DirtyLineRange {
    startLine: number;
    endLine: number;
    structuralChange: boolean;
}

export class DocumentModel {
    private pieceTable = new PieceTable("");
    private lineTable = new EditorLineTable("");
    private dirtyRange: DirtyLineRange | null = null;
    private version = 0;

    getLineTable(): EditorLineTable {
        return this.lineTable;
    }

    getVersion(): number {
        return this.version;
    }

    setText(text: string): void {
        this.pieceTable.reset(text);
        this.lineTable.setText(text);
        this.version++;
        this.dirtyRange = {
            startLine: 0,
            endLine: Math.max(0, this.lineTable.getLineCount() - 1),
            structuralChange: true,
        };
    }

    insertText(offset: number, insertText: string): LineEditResult {
        const clampedOffset = Math.max(0, Math.min(offset, this.pieceTable.getLength()));
        if (insertText.length === 0) {
            const line = this.lineTable.findLineNumber(clampedOffset);
            return { startLine: line, oldEndLine: line, newEndLine: line, lineDelta: 0 };
        }
        this.pieceTable.insert(clampedOffset, insertText);
        const result = this.lineTable.applyEdit(clampedOffset, 0, insertText, this.pieceTable.getLength());
        this.version++;
        this.markDirty(result);
        return result;
    }

    deleteRange(start: number, count: number): string {
        if (count <= 0) return "";
        const clampedStart = Math.max(0, Math.min(start, this.pieceTable.getLength()));
        const actualCount = Math.min(count, this.pieceTable.getLength() - clampedStart);
        if (actualCount <= 0) return "";

        const deleted = this.pieceTable.delete(clampedStart, actualCount);
        const result = this.lineTable.applyEdit(clampedStart, actualCount, "", this.pieceTable.getLength());
        this.version++;
        this.markDirty(result);
        return deleted;
    }

    getTextRange(start: number, end: number): string {
        return this.pieceTable.slice(start, end);
    }

    consumeDirtyRange(): DirtyLineRange | null {
        const range = this.dirtyRange;
        this.dirtyRange = null;
        return range;
    }

    private markDirty(edit: LineEditResult): void {
        const structural = edit.lineDelta !== 0;
        const maxLine = Math.max(0, this.lineTable.getLineCount() - 1);
        const startLine = Math.max(0, Math.min(edit.startLine, maxLine));
        const endLine = Math.max(startLine, Math.min(Math.max(edit.oldEndLine, edit.newEndLine), maxLine));

        if (!this.dirtyRange) {
            this.dirtyRange = { startLine, endLine, structuralChange: structural };
            return;
        }
        this.dirtyRange.startLine = Math.min(this.dirtyRange.startLine, startLine);
        this.dirtyRange.endLine = Math.max(this.dirtyRange.endLine, endLine);
        this.dirtyRange.structuralChange = this.dirtyRange.structuralChange || structural;
    }

    getLineText(line: number): string {
        if (line < 0 || line >= this.lineTable.getLineCount()) {
            return "";
        }
        const start = this.lineTable.getLineStart(line);
        const end = this.lineTable.getLineEnd(line);
        return this.pieceTable.slice(start, Math.min(end + 1, this.pieceTable.getLength()));
    }

    getText(): string {
        return this.pieceTable.getText();
    }

    getLineCount(): number {
        return this.lineTable.getLineCount();
    }

    getLineStart(line: number): number {
        return this.lineTable.getLineStart(line);
    }

    getLineEnd(line: number): number {
        return this.lineTable.getLineEnd(line);
    }

    getLineRange(line: number): { start: number; end: number } {
        return {
            start: this.lineTable.getLineStart(line),
            end: this.lineTable.getLineEnd(line),
        };
    }

    findLineNumber(offset: number): number {
        return this.lineTable.findLineNumber(offset);
    }

    getLineAndColumn(offset: number): EditorPosition {
        return this.lineTable.getLineAndColumn(offset);
    }

    getCharacterOffset(line: number, column: number): number {
        return this.lineTable.getCharacterOffset(line, column);
    }

    clearAll(): void {
        this.setText("");
    }

    getMaxOffset(): number {
        return this.pieceTable.getLength();
    }

    getLineByOffset(offset: number): string {
        const { start, end } = this.lineTable.getLineStartEndOffsetFromOffset(offset);
        return this.pieceTable.slice(start, Math.min(end + 1, this.pieceTable.getLength()));
    }
}
