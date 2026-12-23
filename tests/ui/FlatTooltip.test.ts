import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import FlatButton from '../../app/components/ui/FlatButton.vue';
import FlatTooltip from '../../app/components/ui/FlatTooltip.vue';

describe('FlatTooltip and FlatButton optional tooltip', () => {
    it('shows tooltip on hover and hides on mouseleave and Escape', async () => {
        const wrapper = mount(FlatTooltip, {
            props: { text: 'Step back' },
            slots: { default: '<button>Back</button>' },
        });

        expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);

        await wrapper.trigger('mouseenter');
        const bubble = wrapper.find('[role="tooltip"]');
        expect(bubble.exists()).toBe(true);
        expect(bubble.text()).toBe('Step back');

        await wrapper.trigger('keydown', { key: 'Escape' });
        expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);

        await wrapper.trigger('mouseenter');
        expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
        await wrapper.trigger('mouseleave');
        expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
    });

    it('renders no tooltip wrapper when FlatButton tooltip prop is omitted', async () => {
        const plain = mount(FlatButton, {
            slots: { default: 'Plain' },
        });
        expect(plain.find('.flat-tooltip-anchor').exists()).toBe(false);

        const withTip = mount(FlatButton, {
            props: { tooltip: 'Run code', disabled: true },
            slots: { default: 'Run' },
        });
        expect(withTip.find('.flat-tooltip-anchor').exists()).toBe(true);
        expect(withTip.find('button').attributes('disabled')).toBeDefined();

        // Tooltip still works even when the button itself is disabled.
        await withTip.trigger('mouseenter');
        expect(withTip.find('[role="tooltip"]').text()).toBe('Run code');
    });
});
