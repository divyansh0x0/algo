import { describe, expect, it } from 'vitest';
import { DocumentModel } from '../../app/lib/core/editor/model/DocumentModel';
import { EditorModel } from '../../app/lib/core/editor/model/EditorModel';
import { EditorSelection } from '../../app/lib/core/editor/model/EditorSelection';
import EOpDeleteText from '../../app/lib/core/editor/operations/EOpDeleteText';
import { EOpIndent } from '../../app/lib/core/editor/operations/EOpIndent';
import { EOpInsertText } from '../../app/lib/core/editor/operations/EOpInsertText';
import { EOpOutdent } from '../../app/lib/core/editor/operations/EOpOutdent';
import { OperationDispatcher } from '../../app/lib/core/editor/operations/OperationDispatcher';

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

    it('groups continuous typing by word and pauses and restores caret snapshots', () => {
        let now = 1000;
        const model = new EditorModel(new DocumentModel());
        const dispatcher = new OperationDispatcher(model, {
            maxHistory: 5,
            groupWindowMs: 500,
            clock: () => now,
        });

        const typeOne = (offset: number, ch: string) => {
            dispatcher.execute(new EOpInsertText(offset, ch));
            model.carets = [offset + 1];
            dispatcher.updateLastAfterSnapshot();
        };

        typeOne(0, 'h');
        now += 50;
        typeOne(1, 'i');
        now += 50;
        typeOne(2, ' ');
        now += 50;
        typeOne(3, 'a');
        now += 50;
        typeOne(4, 'b');

        expect(model.doc.getText()).toBe('hi ab');
        expect(dispatcher.getUndoCount()).toBe(2);

        dispatcher.undo();
        expect(model.doc.getText()).toBe('hi ');
        expect(model.carets).toEqual([3]);

        dispatcher.redo();
        expect(model.doc.getText()).toBe('hi ab');
        expect(model.carets).toEqual([5]);

        // Selection snapshot restores on undo and redo.
        model.selections.push(new EditorSelection(0, 2));
        dispatcher.runGrouped(() => {
            dispatcher.execute(new EOpDeleteText(0, 2));
            model.carets = [0];
            model.selections.length = 0;
        });
        expect(model.doc.getText()).toBe(' ab');
        dispatcher.undo();
        expect(model.doc.getText()).toBe('hi ab');
        expect(model.selections[0]?.min()).toBe(0);
        expect(model.selections[0]?.max()).toBe(2);

        // Enforce maxHistory cap.
        for (let i = 0; i < 10; i++) {
            now += 1000;
            dispatcher.execute(new EOpInsertText(0, 'x'));
        }
        expect(dispatcher.getUndoCount()).toBe(5);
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
