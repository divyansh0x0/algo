import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import SplitPane from '../../app/components/ui/SplitPane.vue';

describe('SplitPane', () => {
    it('exposes separator aria attributes and resizes via keyboard arrows, Home, and End', async () => {
        const wrapper = mount(SplitPane, {
            props: {
                orientation: 'horizontal',
                initialPercent: 50,
                minPercent: 20,
                maxPercent: 80,
            },
            slots: {
                left: '<div>Left</div>',
                right: '<div>Right</div>',
            },
        });

        const handle = wrapper.find('[role="separator"]');
        expect(handle.attributes('aria-orientation')).toBe('vertical');
        expect(handle.attributes('aria-valuenow')).toBe('50');

        await handle.trigger('keydown', { key: 'ArrowRight' });
        expect(handle.attributes('aria-valuenow')).toBe('52');

        await handle.trigger('keydown', { key: 'ArrowLeft', shiftKey: true });
        expect(handle.attributes('aria-valuenow')).toBe('47');

        await handle.trigger('keydown', { key: 'End' });
        expect(handle.attributes('aria-valuenow')).toBe('80');

        await handle.trigger('keydown', { key: 'Home' });
        expect(handle.attributes('aria-valuenow')).toBe('20');
    });

    it('cleans up drag listeners on unmount without throwing', async () => {
        const wrapper = mount(SplitPane);
        await wrapper.find('[role="separator"]').trigger('mousedown');
        expect(() => wrapper.unmount()).not.toThrow();
    });
});
