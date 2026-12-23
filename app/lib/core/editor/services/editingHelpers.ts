import type { DocumentModel } from "../model/DocumentModel";

export interface BracketMatch {
    openOffset: number;
    closeOffset: number;
}

export const AUTO_CLOSE_PAIRS: Record<string, string> = {
    "(": ")",
    "[": "]",
    "{": "}",
    "\"": "\"",
    "'": "'",
};

const OPEN_TO_CLOSE: Record<string, string> = {
    "(": ")",
    "[": "]",
    "{": "}",
};

const CLOSE_TO_OPEN: Record<string, string> = {
    ")": "(",
    "]": "[",
    "}": "{",
};

const MAX_BRACKET_SCAN_CHARS = 5000;

export function findMatchingBracket(doc: DocumentModel, caretOffset: number): BracketMatch | null {
    const maxOffset = doc.getMaxOffset();
    if (maxOffset === 0) return null;

    // Prefer checking the character immediately before the caret, then at the caret.
    const candidates = [caretOffset - 1, caretOffset];
    for (const offset of candidates) {
        if (offset < 0 || offset >= maxOffset) continue;
        const ch = doc.getTextRange(offset, offset + 1);

        if (ch in OPEN_TO_CLOSE) {
            const closeChar = OPEN_TO_CLOSE[ch]!;
            const found = scanForward(doc, offset, ch, closeChar, maxOffset);
            if (found !== -1) {
                return { openOffset: offset, closeOffset: found };
            }
        } else if (ch in CLOSE_TO_OPEN) {
            const openChar = CLOSE_TO_OPEN[ch]!;
            const found = scanBackward(doc, offset, openChar, ch);
            if (found !== -1) {
                return { openOffset: found, closeOffset: offset };
            }
        }
    }

    return null;
}

function scanForward(doc: DocumentModel, start: number, openChar: string, closeChar: string, maxOffset: number): number {
    const limit = Math.min(maxOffset, start + MAX_BRACKET_SCAN_CHARS);
    const slice = doc.getTextRange(start, limit);
    let depth = 0;
    for (let i = 0; i < slice.length; i++) {
        const ch = slice[i]!;
        if (ch === openChar) depth++;
        else if (ch === closeChar) {
            depth--;
            if (depth === 0) return start + i;
        }
    }
    return -1;
}

function scanBackward(doc: DocumentModel, start: number, openChar: string, closeChar: string): number {
    const lower = Math.max(0, start - MAX_BRACKET_SCAN_CHARS);
    const slice = doc.getTextRange(lower, start + 1);
    let depth = 0;
    for (let i = slice.length - 1; i >= 0; i--) {
        const ch = slice[i]!;
        if (ch === closeChar) depth++;
        else if (ch === openChar) {
            depth--;
            if (depth === 0) return lower + i;
        }
    }
    return -1;
}

export function getLeadingIndentation(lineText: string): string {
    let i = 0;
    while (i < lineText.length && (lineText[i] === " " || lineText[i] === "\t")) {
        i++;
    }
    return lineText.slice(0, i);
}

export function getWordRangeAt(lineText: string, column: number): { start: number; end: number } {
    const stripped = lineText.endsWith("\n") ? lineText.slice(0, -1) : lineText;
    if (stripped.length === 0) return { start: 0, end: 0 };

    const idx = Math.max(0, Math.min(column, stripped.length - 1));
    const isWordChar = (ch: string) => /\w/.test(ch);
    const targetIsWord = isWordChar(stripped[idx]!);

    let start = idx;
    let end = idx + 1;
    if (targetIsWord) {
        while (start > 0 && isWordChar(stripped[start - 1]!)) start--;
        while (end < stripped.length && isWordChar(stripped[end]!)) end++;
    } else if (/\s/.test(stripped[idx]!)) {
        while (start > 0 && /\s/.test(stripped[start - 1]!)) start--;
        while (end < stripped.length && /\s/.test(stripped[end]!)) end++;
    }
    return { start, end };
}
