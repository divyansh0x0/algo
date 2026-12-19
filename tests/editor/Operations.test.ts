import { describe, expect, it } from 'vitest';
import { DocumentModel } from '../../app/lib/core/editor/model/DocumentModel';
import { EditorModel } from '../../app/lib/core/editor/model/EditorModel';
import EOpDeleteText from '../../app/lib/core/editor/operations/EOpDeleteText';
import { EOpIndent } from '../../app/lib/core/editor/operations/EOpIndent';
import { EOpInsertText } from '../../app/lib/core/editor/operations/EOpInsertText';
import { EOpOutdent } from '../../app/lib/core/editor/operations/EOpOutdent';

describe('Editor operations and OperationDispatcher', () => {
    it('undoes and redoes insert and delete operations losslessly', () => {
        const model = new EditorModel(new DocumentModel());
        model.opDispatcher.execute(new EOpInsertText(0, 'let a = 1'));
        expect(model.doc.getText()).toBe('let a = 1');

        model.opDispatcher.execute(new EOpDeleteText(4, 2));
        expect(model.doc.getText()).toBe('let = 1');

        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe('let a = 1');

        model.opDispatcher.redo();
        expect(model.doc.getText()).toBe('let = 1');

        model.opDispatcher.undo();
        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe('');
    });

    it('indents and outdents multi-line mixed-indent text losslessly across undo and redo', () => {
        const original = '  one\n    two\nthree\n      four';
        const model = new EditorModel(new DocumentModel());
        model.doc.insertText(0, original);

        model.opDispatcher.execute(new EOpIndent([0, 1, 2, 3], 4));
        expect(model.doc.getText()).toBe('      one\n        two\n    three\n          four');

        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe(original);

        model.opDispatcher.redo();
        expect(model.doc.getText()).toBe('      one\n        two\n    three\n          four');

        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe(original);

        // Outdent removes exact leading spaces up to tabSize (4) per row.
        const outdentOp = new EOpOutdent([0, 1, 2, 3], 4);
        model.opDispatcher.execute(outdentOp);
        expect(model.doc.getText()).toBe('one\ntwo\nthree\n  four');
        expect(outdentOp.getRemovedCount(0)).toBe(2);
        expect(outdentOp.getRemovedCount(1)).toBe(4);
        expect(outdentOp.getRemovedCount(2)).toBe(0);
        expect(outdentOp.getRemovedCount(3)).toBe(4);

        // Undo restores the exact original space count per row.
        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe(original);

        model.opDispatcher.redo();
        expect(model.doc.getText()).toBe('one\ntwo\nthree\n  four');
    });

    it('clears undo and redo stacks with clear()', () => {
        const model = new EditorModel(new DocumentModel());
        model.opDispatcher.execute(new EOpInsertText(0, 'abc'));
        model.opDispatcher.clear();
        model.opDispatcher.undo();
        expect(model.doc.getText()).toBe('abc');
    });
});
