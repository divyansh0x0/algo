import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorModel } from '../../app/lib/core/editor/model/EditorModel';
import EditorPresenter from '../../app/lib/core/editor/presenter/EditorPresenter';
import type { EditorView } from '../../app/lib/core/editor/view/EditorView';

type KeyHandler = (event: KeyboardEvent) => void;
type MouseHandler = (event: MouseEvent) => void;

function createMockView() {
    let keyHandler: KeyHandler | null = null;
    let mouseHandler: MouseHandler | null = null;
    let dblClickHandler: MouseHandler | null = null;
    let tripleClickHandler: MouseHandler | null = null;
    let lastModel: EditorModel | null = null;

    const view = {
        onKeyDown: (h: KeyHandler) => { keyHandler = h; },
        onMouseDown: (h: MouseHandler) => { mouseHandler = h; },
        onDoubleClick: (h: MouseHandler) => { dblClickHandler = h; },
        onTripleClick: (h: MouseHandler) => { tripleClickHandler = h; },
        setSearchMatches: vi.fn(),
        render: vi.fn((model: EditorModel) => { lastModel = model; }),
        getEditorPosition: vi.fn(() => ({ line: 0, column: 0 })),
    } as unknown as EditorView;

    function press(key: string, code: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {}) {
        const event = {
            key,
            code,
            ctrlKey: mods.ctrlKey ?? false,
            shiftKey: mods.shiftKey ?? false,
            altKey: mods.altKey ?? false,
            metaKey: mods.metaKey ?? false,
            stopImmediatePropagation: vi.fn(),
            preventDefault: vi.fn(),
        } as unknown as KeyboardEvent;
        keyHandler?.(event);
        return event;
    }

    function typeText(text: string) {
        for (const ch of text) {
            if (ch === '\n') press('Enter', 'Enter');
            else press(ch, `Key${ch.toUpperCase()}`);
        }
    }

    return {
        view,
        press,
        typeText,
        getLastModel: () => lastModel,
        getMouseHandler: () => mouseHandler,
        getDblClickHandler: () => dblClickHandler,
        getTripleClickHandler: () => tripleClickHandler,
    };
}

describe('EditorPresenter', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('types, deletes selections through undo history, and supports undo and redo', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);

        mock.typeText('hello');
        expect(presenter.getCode()).toBe('hello');

        // Select all and delete, then undo and redo.
        mock.press('a', 'KeyA', { ctrlKey: true });
        mock.press('Backspace', 'Backspace');
        expect(presenter.getCode()).toBe('');

        mock.press('z', 'KeyZ', { ctrlKey: true });
        expect(presenter.getCode()).toBe('hello');

        mock.press('z', 'KeyZ', { ctrlKey: true, shiftKey: true });
        expect(presenter.getCode()).toBe('');

        presenter.dispose();
    });

    it('moves and deletes by word without nested multi-caret bugs', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('alpha beta');

        // Jump to line end, then move left one word and delete it.
        mock.press('End', 'End');
        expect(mock.getLastModel()?.carets[0]).toBe(10);

        mock.press('ArrowLeft', 'ArrowLeft', { ctrlKey: true });
        expect(mock.getLastModel()?.carets[0]).toBe(6);

        mock.press('Backspace', 'Backspace', { ctrlKey: true });
        expect(presenter.getCode()).toBe('alpha beta'.slice(0, 5) + 'beta');

        presenter.setCode('one two');
        mock.press('Delete', 'Delete', { ctrlKey: true });
        expect(presenter.getCode()).toBe(' two');

        presenter.dispose();
    });

    it('indents and outdents lines using default 4-space tab size and supports custom tab settings', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('  foo');
        mock.press('End', 'End');

        mock.press('Tab', 'Tab', { shiftKey: true });
        expect(presenter.getCode()).toBe('foo');
        expect(mock.getLastModel()?.carets[0]).toBe(3);

        mock.press('Tab', 'Tab');
        expect(presenter.getCode()).toBe('foo    ');

        presenter.updateSettings({ tabSize: 2, useSoftTabs: false });
        expect(presenter.getSettings()).toEqual({ tabSize: 2, useSoftTabs: false });
        mock.press('Tab', 'Tab');
        expect(presenter.getCode()).toBe('foo    \t');
        presenter.dispose();
    });

    it('auto-closes brackets, skips closing brackets, deletes empty pairs, and auto-indents on Enter', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);

        mock.press('{', 'BracketLeft');
        expect(presenter.getCode()).toBe('{}');
        expect(mock.getLastModel()?.carets[0]).toBe(1);

        mock.press('Enter', 'Enter');
        expect(presenter.getCode()).toBe('{\n    \n}');
        expect(mock.getLastModel()?.carets[0]).toBe(6);

        presenter.setCode('');
        mock.press('(', 'Digit9');
        expect(presenter.getCode()).toBe('()');
        mock.press(')', 'Digit0');
        expect(presenter.getCode()).toBe('()');
        expect(mock.getLastModel()?.carets[0]).toBe(2);

        presenter.setCode('');
        mock.press('[', 'BracketLeft');
        mock.press('Backspace', 'Backspace');
        expect(presenter.getCode()).toBe('');

        presenter.dispose();
    });

    it('toggles line comments with Ctrl+/', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('let a = 1\nlet b = 2');

        mock.press('a', 'KeyA', { ctrlKey: true });
        mock.press('/', 'Slash', { ctrlKey: true });
        expect(presenter.getCode()).toBe('// let a = 1\n// let b = 2');

        mock.press('/', 'Slash', { ctrlKey: true });
        expect(presenter.getCode()).toBe('let a = 1\nlet b = 2');

        presenter.dispose();
    });

    it('finds and replaces matches cleanly', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('foo bar foo baz foo');

        const status = presenter.setSearchQuery('foo');
        expect(status).toEqual({ total: 3, activeIndex: 0 });

        expect(presenter.findNext()).toEqual({ total: 3, activeIndex: 1 });
        expect(presenter.findPrevious()).toEqual({ total: 3, activeIndex: 0 });

        presenter.replaceCurrent('qux');
        expect(presenter.getCode()).toBe('qux bar foo baz foo');

        const count = presenter.replaceAll('Z');
        expect(count).toBe(2);
        expect(presenter.getCode()).toBe('qux bar Z baz Z');

        presenter.clearSearch();
        presenter.dispose();
    });

    it('selects word on double-click and full line on triple-click', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('alpha beta\ngamma');
        (mock.view.getEditorPosition as ReturnType<typeof vi.fn>).mockReturnValue({ line: 0, column: 2 });

        mock.getDblClickHandler()?.({ clientX: 0, clientY: 0 } as MouseEvent);
        expect(mock.getLastModel()?.selections[0]?.min()).toBe(0);
        expect(mock.getLastModel()?.selections[0]?.max()).toBe(5);

        mock.getTripleClickHandler()?.({ clientX: 0, clientY: 0 } as MouseEvent);
        expect(mock.getLastModel()?.selections[0]?.min()).toBe(0);
        expect(mock.getLastModel()?.selections[0]?.max()).toBe(11);

        presenter.dispose();
    });

    it('resets carets, selections, and undo history on setCode', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        mock.typeText('old');
        mock.press('a', 'KeyA', { ctrlKey: true });

        presenter.setCode('new');
        expect(presenter.getCode()).toBe('new');
        expect(mock.getLastModel()?.carets).toEqual([0]);
        expect(mock.getLastModel()?.selections).toEqual([]);

        mock.press('z', 'KeyZ', { ctrlKey: true });
        expect(presenter.getCode()).toBe('new');
        presenter.dispose();
    });

    it('clamps editor positions to valid line and column bounds', () => {
        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('ab\ncde');

        const high = { line: 99, column: 99 };
        presenter.clampEditorPosition(high);
        expect(high).toEqual({ line: 1, column: 3 });

        const low = { line: -5, column: -2 };
        presenter.clampEditorPosition(low);
        expect(low).toEqual({ line: 0, column: 0 });
        presenter.dispose();
    });

    it('copies, cuts, and pastes via navigator.clipboard', async () => {
        const clipboard = {
            writeText: vi.fn().mockResolvedValue(undefined),
            readText: vi.fn().mockResolvedValue('pasted'),
        };
        vi.stubGlobal('navigator', { clipboard });

        const mock = createMockView();
        const presenter = new EditorPresenter(mock.view);
        presenter.setCode('abc');

        mock.press('a', 'KeyA', { ctrlKey: true });
        mock.press('c', 'KeyC', { ctrlKey: true });
        await Promise.resolve();
        expect(clipboard.writeText).toHaveBeenCalledWith('abc');

        mock.press('x', 'KeyX', { ctrlKey: true });
        await Promise.resolve();
        await Promise.resolve();
        expect(presenter.getCode()).toBe('');

        mock.press('v', 'KeyV', { ctrlKey: true });
        await Promise.resolve();
        await Promise.resolve();
        expect(presenter.getCode()).toBe('pasted');
        presenter.dispose();
    });
});
