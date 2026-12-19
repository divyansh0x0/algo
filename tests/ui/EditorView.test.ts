import { describe, expect, it } from 'vitest';
import { EditorView } from '../../app/lib/core/editor/view/EditorView';

describe('EditorView security and DOM rendering', () => {
    it('renders <script> and comparison operators as safe escaped text nodes', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);

        const view = new EditorView(container);
        const payload = '<script>alert(1)</script>\nlet ok = x < y';
        view.setCode(payload);

        expect(container.querySelector('script')).toBeNull();
        expect(container.querySelector('.yl-text-layer')?.textContent).toBe(payload);
        expect(view.getCode()).toBe(payload);

        view.dispose();
        container.remove();
    });
});
