import { describe, expect, it } from 'vitest';
import { DocumentModel } from '../../app/lib/core/editor/model/DocumentModel';
import { EditorLineTable } from '../../app/lib/core/editor/model/EditorLineTable';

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
});

describe('DocumentModel', () => {
    it('inserts, deletes, and queries lines accurately', () => {
        const doc = new DocumentModel();
        doc.insertText(0, 'hello\nworld');
        expect(doc.getLineCount()).toBe(2);
        expect(doc.getLineText(0)).toBe('hello\n');
        expect(doc.getLineText(1)).toBe('world');
        expect(doc.getMaxOffset()).toBe(11);

        expect(doc.getLineAndColumn(7)).toEqual({ line: 1, column: 1 });
        expect(doc.getCharacterOffset(1, 2)).toBe(8);
        expect(doc.getLineByOffset(2)).toBe('hello\n');

        const deleted = doc.deleteRange(5, 6);
        expect(deleted).toBe('\nworld');
        expect(doc.getText()).toBe('hello');
        expect(doc.getLineCount()).toBe(1);

        doc.clearAll();
        expect(doc.getText()).toBe('');
        expect(doc.getMaxOffset()).toBe(0);
    });
});
