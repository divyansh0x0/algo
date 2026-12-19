import type { EditorPosition } from "../EditorPosition";

export class EditorLineTable {
    private lineStarts: number[] = [];

    constructor(private text: string= "") {
        this.buildLineStarts();
    }
    private buildLineStarts() {
        this.lineStarts = [0];
        for (let i = 0; i < this.text.length; ++i ) {
            if (this.text[i] === '\n') {
                this.lineStarts.push(i + 1);
            }
        }
    }
    getLineAndColumn(offset: number): EditorPosition {
        const line = this.findLineNumber(offset);
        if(this.lineStarts[line] == undefined) {
            return {line:0, column:0};
        }
        return { line, column: offset - this.lineStarts[line] };
    }
    getCharacterOffset(line: number, column: number): number {
        const lineStart = this.getLineStart(line);
        if (lineStart === undefined) {
            return 0;
        }
        const lineEnd = this.getLineEnd(line);
        return Math.max(lineStart, Math.min(lineStart + Math.max(0, column), lineEnd));
    }
    getLineStart(line: number): number {
        if(line < 0){
            return 0;
        }
        if(line >= this.getLineCount()){
            return this.text.length+1;
        }
        return this.lineStarts[line]!;
    }
    // Binary search
    findLineNumber(offset: number): number {
        if (offset <= 0) return 0;
        let low = 0, high = this.lineStarts.length - 1;
        while (low <= high) {
            const mid = (low + high) >> 1;
            if (this.lineStarts[mid]! > offset) {
                high = mid - 1;
            } else {
                low = mid + 1;
            }
        }
        return Math.max(0, low - 1);
    }
    getLineCount(): number {
        return this.lineStarts.length;
    }

    setText(text: string) {
        this.text = text;
        this.buildLineStarts();
    }

    getLineEnd(line: number): number {
        const nextLineStart = this.getLineStart(line + 1);
        return nextLineStart - 1;
    }

    getLineStartEndOffsetFromOffset(offset: number): { start: number, end: number } {
        const lineNumber = this.findLineNumber(offset);
        const start = this.getLineStart(lineNumber);
        const end = this.getLineEnd(lineNumber);
        return { start, end };
    }
}