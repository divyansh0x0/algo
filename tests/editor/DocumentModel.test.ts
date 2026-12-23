import { describe, expect, it } from 'vitest';
import { DocumentModel } from '../../app/lib/core/editor/model/DocumentModel';
import { EditorLineTable } from '../../app/lib/core/editor/model/EditorLineTable';
import { PieceTable } from '../../app/lib/core/editor/model/PieceTable';

describe('PieceTable', () => {
    it('supports inserts, mid-document splits, slices, deletes, and reset', () => {
        const pt = new PieceTable('hello world');
        expect(pt.getText()).toBe('hello world');
        expect(pt.getLength()).toBe(11);

        pt.insert(5, ', bright');
        expect(pt.getText()).toBe('hello, bright world');

        // Coalesced consecutive typing at the tail of the add piece.
        pt.insert(13, '!');
        pt.insert(14, '?');
        expect(pt.getText()).toBe('hello, bright!? world');
        expect(pt.slice(7, 15)).toBe('bright!?');

        const removed = pt.delete(5, 10);
        expect(removed).toBe(', bright!?');
        expect(pt.getText()).toBe('hello world');

        pt.reset('new');
        expect(pt.getText()).toBe('new');
        expect(pt.getLength()).toBe(3);
    });
});

describe('EditorLineTable', () => {
    it('handles empty documents and trailing newlines cleanly', () => {
        const empty = new EditorLineTable('');
        expect(empty.getLineCount()).toBe(1);
        expect(empty.getLineAndColumn(0)).toEqual({ line: 0, column: 0 });
        expect(empty.findLineNumber(-10)).toBe(0);

        const trailing = new EditorLineTable('ab\ncd\n');
        expect(trailing.getLineCount()).toBe(3);
        expect(trailing.getLineStart(0)).toBe(0);
        expect(trailing.getLineStart(1)).toBe(3);
        expect(trailing.getLineStart(2)).toBe(6);
        expect(trailing.getCharacterOffset(1, 1)).toBe(4);
        // Column beyond line end clamps to the current line end, not the next line.
        expect(trailing.getCharacterOffset(0, 99)).toBe(2);
    });

    it('updates line starts incrementally across newline inserts and deletes', () => {
        const table = new EditorLineTable('a\nb\nc');
        const ins = table.applyEdit(1, 0, 'x\ny', 8);
        expect(ins.lineDelta).toBe(1);
        expect(table.getLineCount()).toBe(4);
        expect(table.getLineStart(0)).toBe(0);
        expect(table.getLineStart(1)).toBe(3);
        expect(table.getLineStart(2)).toBe(5);
        expect(table.getLineStart(3)).toBe(7);

        const del = table.applyEdit(1, 3, '', 5);
        expect(del.lineDelta).toBe(-1);
        expect(table.getLineCount()).toBe(3);
        expect(table.getLineStart(0)).toBe(0);
        expect(table.getLineStart(1)).toBe(2);
        expect(table.getLineStart(2)).toBe(4);
    });
});

describe('DocumentModel', () => {
    it('inserts, deletes, tracks dirty ranges, and queries lines accurately', () => {
        const doc = new DocumentModel();
        doc.insertText(0, 'hello\nworld');
        expect(doc.getLineCount()).toBe(2);
        expect(doc.getLineText(0)).toBe('hello\n');
        expect(doc.getLineText(1)).toBe('world');
        expect(doc.getMaxOffset()).toBe(11);
        expect(doc.consumeDirtyRange()).toEqual({ startLine: 0, endLine: 1, structuralChange: true });
        expect(doc.consumeDirtyRange()).toBeNull();

        doc.insertText(6, '!');
        expect(doc.consumeDirtyRange()).toEqual({ startLine: 1, endLine: 1, structuralChange: false });
        expect(doc.getLineText(1)).toBe('!world');
        expect(doc.getTextRange(0, 5)).toBe('hello');

        expect(doc.getLineAndColumn(7)).toEqual({ line: 1, column: 1 });
        expect(doc.getCharacterOffset(1, 2)).toBe(8);
        expect(doc.getLineByOffset(2)).toBe('hello\n');

        const deleted = doc.deleteRange(5, 7);
        expect(deleted).toBe('\n!world');
        expect(doc.getText()).toBe('hello');
        expect(doc.getLineCount()).toBe(1);

        doc.clearAll();
        expect(doc.getText()).toBe('');
        expect(doc.getMaxOffset()).toBe(0);
    });
});
