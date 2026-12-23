interface Piece {
    buffer: "original" | "add";
    start: number;
    length: number;
}

/**
 * Piece Table text buffer storing immutable original text and an append-only add buffer.
 * Supports fast mid-document inserts and deletes without copying the whole file.
 */
export class PieceTable {
    private originalBuffer: string;
    private addBuffer = "";
    private pieces: Piece[] = [];
    private totalLength = 0;
    private cachedText: string | null = null;

    constructor(initialText = "") {
        this.originalBuffer = initialText;
        if (initialText.length > 0) {
            this.pieces.push({
                buffer: "original",
                start: 0,
                length: initialText.length,
            });
            this.totalLength = initialText.length;
        }
    }

    reset(text = ""): void {
        this.originalBuffer = text;
        this.addBuffer = "";
        this.pieces = [];
        this.totalLength = text.length;
        this.cachedText = text;
        if (text.length > 0) {
            this.pieces.push({
                buffer: "original",
                start: 0,
                length: text.length,
            });
        }
    }

    getLength(): number {
        return this.totalLength;
    }

    getText(): string {
        if (this.cachedText !== null) {
            return this.cachedText;
        }
        if (this.pieces.length === 0) {
            this.cachedText = "";
            return "";
        }
        const parts: string[] = new Array(this.pieces.length);
        for (let i = 0; i < this.pieces.length; i++) {
            const p = this.pieces[i]!;
            const buf = p.buffer === "original" ? this.originalBuffer : this.addBuffer;
            parts[i] = buf.slice(p.start, p.start + p.length);
        }
        this.cachedText = parts.join("");
        return this.cachedText;
    }

    slice(start: number, end: number = this.totalLength): string {
        const clampedStart = Math.max(0, Math.min(start, this.totalLength));
        const clampedEnd = Math.max(clampedStart, Math.min(end, this.totalLength));
        if (clampedStart === clampedEnd) return "";

        if (this.cachedText !== null) {
            return this.cachedText.slice(clampedStart, clampedEnd);
        }

        const parts: string[] = [];
        let cursor = 0;
        for (let i = 0; i < this.pieces.length; i++) {
            const p = this.pieces[i]!;
            const pieceEnd = cursor + p.length;
            if (pieceEnd <= clampedStart) {
                cursor = pieceEnd;
                continue;
            }
            if (cursor >= clampedEnd) break;

            const localStart = Math.max(0, clampedStart - cursor);
            const localEnd = Math.min(p.length, clampedEnd - cursor);
            const buf = p.buffer === "original" ? this.originalBuffer : this.addBuffer;
            parts.push(buf.slice(p.start + localStart, p.start + localEnd));
            cursor = pieceEnd;
        }

        return parts.length === 1 ? parts[0]! : parts.join("");
    }

    insert(offset: number, text: string): void {
        if (text.length === 0) return;

        const clampedOffset = Math.max(0, Math.min(offset, this.totalLength));
        const addStart = this.addBuffer.length;
        this.addBuffer += text;
        this.totalLength += text.length;
        this.cachedText = null;

        if (this.pieces.length === 0) {
            this.pieces.push({
                buffer: "add",
                start: addStart,
                length: text.length,
            });
            return;
        }

        const newPiece: Piece = {
            buffer: "add",
            start: addStart,
            length: text.length,
        };

        let cursor = 0;
        for (let i = 0; i < this.pieces.length; i++) {
            const p = this.pieces[i]!;
            const pieceEnd = cursor + p.length;

            if (clampedOffset === cursor) {
                const prev = i > 0 ? this.pieces[i - 1] : undefined;
                if (prev && prev.buffer === "add" && prev.start + prev.length === addStart) {
                    prev.length += text.length;
                } else {
                    this.pieces.splice(i, 0, newPiece);
                }
                return;
            }

            if (clampedOffset === pieceEnd) {
                if (p.buffer === "add" && p.start + p.length === addStart) {
                    p.length += text.length;
                } else {
                    this.pieces.splice(i + 1, 0, newPiece);
                }
                return;
            }

            if (clampedOffset < pieceEnd) {
                const splitOffset = clampedOffset - cursor;
                const leftPiece: Piece = {
                    buffer: p.buffer,
                    start: p.start,
                    length: splitOffset,
                };
                const rightPiece: Piece = {
                    buffer: p.buffer,
                    start: p.start + splitOffset,
                    length: p.length - splitOffset,
                };
                this.pieces.splice(i, 1, leftPiece, newPiece, rightPiece);
                return;
            }

            cursor = pieceEnd;
        }

        this.pieces.push(newPiece);
    }

    delete(start: number, count: number): string {
        if (count <= 0) return "";
        const clampedStart = Math.max(0, Math.min(start, this.totalLength));
        const clampedEnd = Math.max(clampedStart, Math.min(clampedStart + count, this.totalLength));
        const actualCount = clampedEnd - clampedStart;
        if (actualCount <= 0) return "";

        const deleted = this.slice(clampedStart, clampedEnd);
        this.totalLength -= actualCount;
        this.cachedText = null;

        let cursor = 0;
        let removeStartIdx = -1;
        let removeEndIdx = -1;
        const replacements: Piece[] = [];

        for (let i = 0; i < this.pieces.length; i++) {
            const p = this.pieces[i]!;
            const pieceEnd = cursor + p.length;

            if (pieceEnd <= clampedStart) {
                cursor = pieceEnd;
                continue;
            }
            if (cursor >= clampedEnd) {
                break;
            }

            if (removeStartIdx === -1) {
                removeStartIdx = i;
            }
            removeEndIdx = i;

            if (cursor < clampedStart) {
                replacements.push({
                    buffer: p.buffer,
                    start: p.start,
                    length: clampedStart - cursor,
                });
            }
            if (pieceEnd > clampedEnd) {
                const cutEnd = clampedEnd - cursor;
                replacements.push({
                    buffer: p.buffer,
                    start: p.start + cutEnd,
                    length: p.length - cutEnd,
                });
            }

            cursor = pieceEnd;
        }

        if (removeStartIdx !== -1) {
            this.pieces.splice(removeStartIdx, removeEndIdx - removeStartIdx + 1, ...replacements);
        }

        return deleted;
    }
}
