import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import FlatColorPicker from '../../app/components/ui/FlatColorPicker.vue';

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

describe('FlatColorPicker', () => {
    it('renders split swatch, discards draft on outside click, and saves only on Save click', async () => {
        stubMatchMedia(false);
        const wrapper = mount(FlatColorPicker, {
            props: {
                lightColor: '#2563eb',
                darkColor: '#60a5fa',
                label: 'Accent color',
                initialSide: 'light',
            },
            attachTo: document.body,
        });

        const trigger = wrapper.find('.split-swatch-trigger');
        expect(trigger.attributes('style')).toContain('#2563eb');
        expect(trigger.attributes('style')).toContain('#60a5fa');

        await trigger.trigger('click');
        await nextTick();

        const hexInput = document.body.querySelector('.cp-hex-input') as HTMLInputElement;
        expect(hexInput).not.toBeNull();
        hexInput.value = '#dc2626';
        hexInput.dispatchEvent(new Event('input'));
        await nextTick();

        // Auto-generate opposite is ON by default so no save emitted yet.
        expect(wrapper.emitted('save')).toBeUndefined();

        // Outside click closes popup without saving.
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        window.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        await nextTick();
        expect(document.body.querySelector('.cp-floating-panel')).toBeNull();
        expect(wrapper.emitted('save')).toBeUndefined();

        // Re-open, disable auto-generate, set manual light and dark colors, then Save.
        await trigger.trigger('click');
        await nextTick();

        const autoSwitch = document.body.querySelector('[role="switch"]') as HTMLElement;
        expect(autoSwitch.getAttribute('aria-checked')).toBe('true');
        autoSwitch.click();
        await nextTick();
        expect(autoSwitch.getAttribute('aria-checked')).toBe('false');

        const lightInput = document.body.querySelector('.cp-hex-input') as HTMLInputElement;
        lightInput.value = '#14532d';
        lightInput.dispatchEvent(new Event('input'));
        await nextTick();

        const darkTab = document.body.querySelectorAll('.cp-side-btn')[1] as HTMLElement;
        darkTab.click();
        await nextTick();

        const darkInput = document.body.querySelector('.cp-hex-input') as HTMLInputElement;
        darkInput.value = '#86efac';
        darkInput.dispatchEvent(new Event('input'));
        await nextTick();

        const saveBtn = Array.from(document.body.querySelectorAll('.cp-actions button'))
            .find((b) => b.textContent?.includes('Save')) as HTMLElement;
        saveBtn.click();
        await nextTick();

        expect(wrapper.emitted('save')?.[0]).toEqual([
            { light: '#14532d', dark: '#86efac' },
        ]);
        wrapper.unmount();
    });

    it('tracks dragging outside the SV box via window mousemove and mouseup', async () => {
        stubMatchMedia(false);
        const wrapper = mount(FlatColorPicker, {
            props: {
                lightColor: '#2563eb',
                darkColor: '#60a5fa',
                label: 'Keywords color',
                initialSide: 'light',
            },
            attachTo: document.body,
        });

        await wrapper.find('.split-swatch-trigger').trigger('click');
        await nextTick();

        const svBox = document.body.querySelector('.cp-sv-box') as HTMLElement;
        vi.spyOn(svBox, 'getBoundingClientRect').mockReturnValue({
            left: 100,
            top: 100,
            width: 200,
            height: 150,
            right: 300,
            bottom: 250,
            x: 100,
            y: 100,
            toJSON: () => ({}),
        });

        svBox.dispatchEvent(new MouseEvent('mousedown', { clientX: 200, clientY: 150, bubbles: true }));
        await nextTick();

        // Drag far outside the SV box to the bottom-left corner (clamped to black #000000).
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: -500, clientY: 999 }));
        await nextTick();

        const hexInput = document.body.querySelector('.cp-hex-input') as HTMLInputElement;
        expect(hexInput.value).toBe('#000000');

        window.dispatchEvent(new MouseEvent('mouseup'));
        await nextTick();

        // Moving after mouseup should no longer change the hex value.
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 999, clientY: -500 }));
        await nextTick();
        expect(hexInput.value).toBe('#000000');

        wrapper.unmount();
    });
});
