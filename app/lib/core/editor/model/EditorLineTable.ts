import { findFloorIndex } from "../../utils/binarySearch";
import type { EditorPosition } from "../EditorPosition";

export interface LineEditResult {
    startLine: number;
    oldEndLine: number;
    newEndLine: number;
    lineDelta: number;
}

export class EditorLineTable {
    private lineStarts: number[] = [];
    private totalLength = 0;

    constructor(text = "") {
        this.setText(text);
    }

    private buildLineStarts(text: string): void {
        this.lineStarts = [0];
        this.totalLength = text.length;
        for (let i = 0; i < text.length; ++i) {
            if (text[i] === "\n") {
                this.lineStarts.push(i + 1);
            }
        }
    }

    /**
     * Incrementally updates line starts for a single edit at `offset`,
     * replacing `removedCount` characters with `insertedText`.
     */
    applyEdit(offset: number, removedCount: number, insertedText: string, newTotalLength: number): LineEditResult {
        const clampedOffset = Math.max(0, Math.min(offset, this.totalLength));
        const endOffset = Math.max(clampedOffset, Math.min(clampedOffset + removedCount, this.totalLength));
        const actualRemoved = endOffset - clampedOffset;

        const startLine = this.findLineNumber(clampedOffset);
        const oldEndLine = actualRemoved > 0 ? this.findLineNumber(endOffset) : startLine;

        const newLineStarts: number[] = [];
        for (let i = 0; i < insertedText.length; i++) {
            if (insertedText[i] === "\n") {
                newLineStarts.push(clampedOffset + i + 1);
            }
        }

        // Remove any existing line start whose preceding '\n' falls inside [clampedOffset, endOffset).
        let removeStartIdx = startLine + 1;
        while (removeStartIdx < this.lineStarts.length && this.lineStarts[removeStartIdx]! <= clampedOffset) {
            removeStartIdx++;
        }

        let removeEndIdx = removeStartIdx;
        while (removeEndIdx < this.lineStarts.length && this.lineStarts[removeEndIdx]! <= endOffset) {
            removeEndIdx++;
        }

        const removedLineStarts = removeEndIdx - removeStartIdx;
        const delta = insertedText.length - actualRemoved;

        if (delta !== 0) {
            for (let i = removeEndIdx; i < this.lineStarts.length; i++) {
                this.lineStarts[i]! += delta;
            }
        }

        if (removedLineStarts > 0 || newLineStarts.length > 0) {
            this.lineStarts.splice(removeStartIdx, removedLineStarts, ...newLineStarts);
        }

        this.totalLength = newTotalLength;
        const lineDelta = newLineStarts.length - removedLineStarts;
        const newEndLine = Math.max(startLine, oldEndLine + lineDelta);

        return {
            startLine,
            oldEndLine,
            newEndLine,
            lineDelta,
        };
    }

    getLineAndColumn(offset: number): EditorPosition {
        const clampedOffset = Math.max(0, Math.min(offset, this.totalLength));
        const line = this.findLineNumber(clampedOffset);
        const lineStart = this.lineStarts[line];
        if (lineStart === undefined) {
            return { line: 0, column: 0 };
        }
        return { line, column: clampedOffset - lineStart };
    }

    getCharacterOffset(line: number, column: number): number {
        const lineStart = this.getLineStart(line);
        const lineEnd = this.getLineEnd(line);
        return Math.max(lineStart, Math.min(lineStart + Math.max(0, column), lineEnd));
    }

    getLineStart(line: number): number {
        if (line < 0) {
            return 0;
        }
        if (line >= this.getLineCount()) {
            return this.totalLength + 1;
        }
        return this.lineStarts[line]!;
    }

    findLineNumber(offset: number): number {
        if (offset <= 0) return 0;
        return findFloorIndex(this.lineStarts, offset);
    }

    getLineCount(): number {
        return this.lineStarts.length;
    }

    setText(text: string): void {
        this.buildLineStarts(text);
    }

    getLineEnd(line: number): number {
        const nextLineStart = this.getLineStart(line + 1);
        return nextLineStart - 1;
    }

    getLineStartEndOffsetFromOffset(offset: number): { start: number; end: number } {
        const lineNumber = this.findLineNumber(offset);
        const start = this.getLineStart(lineNumber);
        const end = this.getLineEnd(lineNumber);
        return { start, end };
    }
}
