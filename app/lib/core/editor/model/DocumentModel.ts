import type { EditorPosition } from "../EditorPosition";
import { EditorLineTable } from "./EditorLineTable";

export class DocumentModel {
    private text = "";
    private lineTable = new EditorLineTable(this.text);

    getLineTable(): EditorLineTable {
        return this.lineTable;
    }
    insertText(offset: number, insertText: string) {
        this.text = this.text.slice(0, offset) + insertText + this.text.slice(offset);
        this.lineTable.setText(this.text);
    }

    deleteRange(start: number, count: number): string {
        const deleted = this.text.slice(start, start + count);
        this.text = this.text.slice(0, start) + this.text.slice(start + count);
        this.lineTable.setText(this.text);
        return deleted;
    }

    getLineText(line: number): string {
        const start = this.lineTable.getLineStart(line);
        if(start === undefined){
            return ""
        }
        const end = this.lineTable.getLineEnd(line);
        return this.text.slice(start, end+1);
    }

    getText(): string {
        return this.text;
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
        this.text = "";
        this.lineTable.setText(this.text);
    }

    getMaxOffset(): number {
        return this.text.length;
    }

    getLineByOffset(offset:number): string {
        const {start,end} = this.lineTable.getLineStartEndOffsetFromOffset(offset);
        return this.text.slice(start, end+1);
    }
}