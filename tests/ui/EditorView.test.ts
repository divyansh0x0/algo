import { describe, expect, it } from 'vitest';
import EditorPresenter from '../../app/lib/core/editor/presenter/EditorPresenter';
import { YaslSyntaxHighlighter } from '../../app/lib/core/editor/services/YaslSyntaxHighlighter';
import { EditorView } from '../../app/lib/core/editor/view/EditorView';

describe('EditorView security and DOM rendering', () => {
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
});
