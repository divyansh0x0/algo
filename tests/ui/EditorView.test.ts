import { describe, expect, it } from 'vitest';
import EditorPresenter from '../../app/lib/core/editor/presenter/EditorPresenter';
import { YaslSyntaxHighlighter } from '../../app/lib/core/editor/services/YaslSyntaxHighlighter';
import { EditorView } from '../../app/lib/core/editor/view/EditorView';

describe('EditorView security, incremental highlighting, and DOM rendering', () => {
    it('renders <script> and comparison operators as safe escaped text nodes', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        const payload = '<script>alert(1)</script>\nlet ok = x < y';
        view.setCode(payload);

        expect(container.querySelector('script')).toBeNull();
        expect(container.querySelector('.yl-text-layer')?.textContent).toBe(payload);
        expect(view.getCode()).toBe(payload);

        view.dispose();
        container.remove();
    });

    it('highlights multiline block comments across line boundaries', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        view.setCode('/* start\nmiddle line\nend */ let x = 1');

        const rows = container.querySelectorAll('.yl-document-row');
        expect(rows.length).toBe(3);
        expect(rows[1]?.querySelector('.comment')?.textContent).toBe('middle line\n');
        expect(rows[2]?.querySelector('.comment')?.textContent).toBe('end */');
        expect(rows[2]?.querySelector('.keyword')?.textContent).toBe('let');

        view.dispose();
        container.remove();
    });

    it('renders diagnostic squiggles with hover message and uses a textarea for IME input', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        view.setCode('let a = 1\nlet b = @');
        view.setDiagnostics([{ line: 1, column: 8, endColumn: 9, message: 'Invalid token', severity: 'error' }]);

        const squiggle = container.querySelector('.yl-diagnostic-squiggle') as HTMLDivElement;
        expect(squiggle).not.toBeNull();
        expect(squiggle.title).toBe('Invalid token');
        expect(container.querySelector('textarea.yl-editor-input-detector')).not.toBeNull();

        view.dispose();
        container.remove();
    });

    it('shows and hides the trace highlight marker for the active line', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container);
        const presenter = new EditorPresenter(view);
        view.attachPresenter(presenter);
        view.setCode('let a = 1\nlet b = 2');

        const marker = container.querySelector('.yl-document-trace-row-marker') as HTMLDivElement;
        expect(marker.style.display).toBe('none');

        view.setHighlightedLine(1);
        expect(marker.style.display).toBe('block');

        view.setHighlightedLine(null);
        expect(marker.style.display).toBe('none');

        view.dispose();
        container.remove();
    });

    it('renders matching bracket highlights around the caret', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        view.setCode('(a + b)');

        const brackets = container.querySelectorAll('.yl-bracket-match');
        expect(brackets.length).toBe(2);

        view.dispose();
        container.remove();
    });

    it('keeps focus on textarea after clicking text layer and accepts keyboard input', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        view.setCode('hi');

        const textLayer = container.querySelector('.yl-text-layer') as HTMLDivElement;
        const inputEl = container.querySelector('textarea.yl-editor-input-detector') as HTMLTextAreaElement;
        expect(textLayer.getAttribute('tabindex')).toBeNull();

        const mouseDownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 1 });
        textLayer.dispatchEvent(mouseDownEvent);

        expect(mouseDownEvent.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(inputEl);

        const keyEvent = new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true, cancelable: true });
        document.activeElement?.dispatchEvent(keyEvent);
        view.flushRender();

        expect(view.getCode()).toBe('xhi');
        expect(textLayer.textContent).toBe('xhi');

        // Also accepts direct input events (IME / mobile keyboards).
        inputEl.value = '!';
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        view.flushRender();

        expect(view.getCode()).toBe('x!hi');
        expect(textLayer.textContent).toBe('x!hi');

        view.dispose();
        container.remove();
    });

    it('renders floating function callout directly below the active trace span in the IDE', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const view = new EditorView(container, {
            highlighter: new YaslSyntaxHighlighter(),
            presenterFactory: (v) => new EditorPresenter(v),
        });
        view.setCode('arr.swap(j, j + 1)');
        view.flushRender();

        view.setHighlightedSpan({ line: 0, startCol: 0, endCol: 18 });
        view.setTraceCallout({
            title: 'fn swap(arr, 2, 3)',
            lines: ['let tmp = arr[i]', 'arr[i] = arr[j]', 'arr[j] = tmp'],
            activeLineOffset: 0,
        });

        const callout = container.querySelector('.yl-trace-callout') as HTMLDivElement;
        expect(callout.style.display).toBe('block');
        expect(callout.querySelector('.yl-trace-callout-pointer')).not.toBeNull();
        expect(callout.querySelector('.yl-trace-callout-title')?.textContent).toBe('fn swap(arr, 2, 3)');
        expect(callout.querySelector('.yl-trace-callout-line.active')?.textContent).toBe('let tmp = arr[i]');
        expect(callout.querySelectorAll('.yl-trace-callout-line.done')).toHaveLength(0);

        view.setTraceCallout({
            title: 'fn swap(arr, 2, 3)',
            lines: ['let tmp = arr[i]', 'arr[i] = arr[j]', 'arr[j] = tmp'],
            activeLineOffset: 2,
        });
        expect(callout.querySelector('.yl-trace-callout-line.active')?.textContent).toBe('arr[j] = tmp');
        const doneLines = Array.from(callout.querySelectorAll('.yl-trace-callout-line.done')).map(el => el.textContent);
        expect(doneLines).toEqual(['let tmp = arr[i]', 'arr[i] = arr[j]']);

        view.setTraceCallout(null);
        expect(callout.style.display).toBe('none');

        view.dispose();
        container.remove();
    });
});
