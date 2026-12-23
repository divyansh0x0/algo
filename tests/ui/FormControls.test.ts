import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import FlatSelect from '../../app/components/ui/FlatSelect.vue';
import FlatSlider from '../../app/components/ui/FlatSlider.vue';
import FlatToggle from '../../app/components/ui/FlatToggle.vue';

function stubMatchMedia(matches: boolean) {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    })));
}

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('FlatToggle', () => {
    it('toggles boolean state on click and ignores clicks when disabled', async () => {
        const wrapper = mount(FlatToggle, {
            props: { modelValue: false, ariaLabel: 'Word wrap' },
        });

        const sw = wrapper.find('[role="switch"]');
        expect(sw.attributes('aria-checked')).toBe('false');
        await sw.trigger('click');
        expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([true]);

        await wrapper.setProps({ disabled: true, modelValue: true });
        await sw.trigger('click');
        expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
    });
});

describe('FlatSlider', () => {
    it('updates snapped values via keyboard controls and ignores input when disabled', async () => {
        const wrapper = mount(FlatSlider, {
            props: { modelValue: 1, min: 0.85, max: 1.3, step: 0.05, ariaLabel: 'UI scale' },
        });

        const slider = wrapper.find('[role="slider"]');
        await slider.trigger('keydown', { key: 'ArrowRight' });
        expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([1.05]);

        await slider.trigger('keydown', { key: 'End' });
        expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([1.3]);

        await slider.trigger('keydown', { key: 'Home' });
        expect(wrapper.emitted('update:modelValue')?.[2]).toEqual([0.85]);

        await wrapper.setProps({ disabled: true });
        await slider.trigger('keydown', { key: 'ArrowRight' });
        expect(wrapper.emitted('update:modelValue')).toHaveLength(3);
    });
});

describe('FlatSelect', () => {
    const options = [
        { value: 2, label: '2 spaces' },
        { value: 4, label: '4 spaces' },
        { value: 8, label: '8 spaces' },
    ];

    it('opens floating desktop menu and selects with keyboard', async () => {
        stubMatchMedia(false);
        const wrapper = mount(FlatSelect, {
            props: { modelValue: 4, options, label: 'Tab size' },
            attachTo: document.body,
        });

        const trigger = wrapper.find('[role="combobox"]');
        await trigger.trigger('click');
        await nextTick();

        expect(document.body.querySelector('.menu-panel')).not.toBeNull();
        expect(document.body.querySelector('.sheet-panel')).toBeNull();

        await trigger.trigger('keydown', { key: 'ArrowDown' });
        await trigger.trigger('keydown', { key: 'Enter' });
        expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([8]);
        wrapper.unmount();
    });

    it('opens Android-style bottom sheet on compact screens', async () => {
        stubMatchMedia(true);
        const wrapper = mount(FlatSelect, {
            props: { modelValue: 4, options, label: 'Tab size' },
            attachTo: document.body,
        });

        await wrapper.find('[role="combobox"]').trigger('click');
        await nextTick();

        const sheet = document.body.querySelector('.sheet-panel');
        expect(sheet).not.toBeNull();
        expect(sheet?.textContent).toContain('Tab size');
        expect(document.body.querySelectorAll('.sheet-option')).toHaveLength(3);

        (document.body.querySelectorAll('.sheet-option')[0] as HTMLElement).click();
        await nextTick();
        expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([2]);
        wrapper.unmount();
    });
});
