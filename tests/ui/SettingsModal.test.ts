import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { computed, nextTick, ref } from 'vue';
import SettingsModal from '../../app/components/feature/settings/SettingsModal.vue';
import { BUILT_IN_THEME_PRESETS, createDefaultSettings, DEFAULT_DARK_SYNTAX, DEFAULT_LIGHT_SYNTAX } from '../../app/lib/core/settings';

function stubComposables(open = true, reducedMotion = false) {
    const settings = ref(createDefaultSettings());
    settings.value.visualizer.reducedMotion = reducedMotion;
    const drawerOpen = ref(open);
    const closeDrawer = vi.fn(() => {
        drawerOpen.value = false;
    });

    vi.stubGlobal('useSettings', () => ({
        settings,
        drawerOpen,
        allPresets: computed(() => BUILT_IN_THEME_PRESETS),
        effectiveSyntax: computed(() => DEFAULT_LIGHT_SYNTAX),
        effectiveSyntaxLight: computed(() => DEFAULT_LIGHT_SYNTAX),
        effectiveSyntaxDark: computed(() => DEFAULT_DARK_SYNTAX),
        closeDrawer,
        setThemeMode: vi.fn(),
        setAccent: vi.fn(),
        setAccentPair: vi.fn(),
        setSyntaxColor: vi.fn(),
        setSyntaxColorPair: vi.fn(),
        resetSyntaxColors: vi.fn(),
        applyPreset: vi.fn(),
        saveCustomPreset: vi.fn(),
        renameCustomPreset: vi.fn(),
        deleteCustomPreset: vi.fn(),
        setUiFont: vi.fn(),
        setUiScale: vi.fn(),
        updateEditor: vi.fn(),
        setSyntaxStyle: vi.fn(),
        setTargetLanguage: vi.fn(),
        updateVisualizer: vi.fn(),
        setKeybindingPreset: vi.fn(),
        setKeybindingOverride: vi.fn(),
        clearKeybindingOverride: vi.fn(),
        resetKeybindings: vi.fn(),
        exportJson: () => '{}',
        importJson: () => ({ ok: true as const, warnings: [] }),
        resetAll: vi.fn(),
    }));

    vi.stubGlobal('useThemeManager', () => ({
        themeType: ref<'light' | 'dark'>('light'),
        themeMode: ref('auto'),
    }));

    return { drawerOpen, closeDrawer, settings };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('SettingsModal', () => {
    it('stays hidden when closed and renders modal when open', () => {
        stubComposables(false);
        const closed = mount(SettingsModal, {
            global: {
                stubs: { Transition: false },
            },
        });
        expect(closed.find('[role="dialog"]').exists()).toBe(false);

        stubComposables(true);
        const opened = mount(SettingsModal, {
            global: {
                stubs: { Transition: false },
            },
        });
        expect(opened.find('[role="dialog"]').exists()).toBe(true);
        expect(opened.find('.content-pane .content-title').text()).toBe('Theme');
    });

    it('switches tab transition direction based on tab order', async () => {
        stubComposables(true);
        const wrapper = mount(SettingsModal, {
            global: {
                stubs: {
                    transition: {
                        props: ['name', 'mode', 'duration'],
                        template: '<div class="stub-transition" :data-name="name" :data-duration="JSON.stringify(duration)"><slot /></div>',
                    },
                },
            },
        });

        const tabs = wrapper.findAll('[role="tab"]');
        expect(wrapper.findAll('.stub-transition')[1]?.attributes('data-name')).toBe('settings-tab-next');

        await tabs[2]!.trigger('click');
        await nextTick();
        expect(wrapper.findAll('.stub-transition')[1]?.attributes('data-name')).toBe('settings-tab-next');
        expect(wrapper.find('.content-pane .content-title').text()).toBe('Canvas');

        await tabs[0]!.trigger('click');
        await nextTick();
        expect(wrapper.findAll('.stub-transition')[1]?.attributes('data-name')).toBe('settings-tab-prev');
        expect(wrapper.find('.content-pane .content-title').text()).toBe('Theme');
    });

    it('closes on backdrop click and Escape key', async () => {
        const { closeDrawer } = stubComposables(true);
        const wrapper = mount(SettingsModal, {
            attachTo: document.body,
        });

        await wrapper.find('.modal-backdrop').trigger('click');
        expect(closeDrawer).toHaveBeenCalledTimes(1);

        wrapper.unmount();

        const second = stubComposables(true);
        const mounted = mount(SettingsModal, {
            attachTo: document.body,
        });
        mounted.vm.$nextTick();
        // Trigger watcher by toggling drawerOpen false -> true.
        second.drawerOpen.value = false;
        await nextTick();
        second.drawerOpen.value = true;
        await nextTick();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(second.closeDrawer).toHaveBeenCalledTimes(1);
        mounted.unmount();
    });

    it('uses zero modal duration when reduced motion is enabled', () => {
        stubComposables(true, true);
        const wrapper = mount(SettingsModal, {
            global: {
                stubs: {
                    transition: {
                        props: ['name', 'duration'],
                        template: '<div class="stub-transition" :data-name="name" :data-duration="JSON.stringify(duration)"><slot /></div>',
                    },
                },
            },
        });

        expect(wrapper.find('.stub-transition').attributes('data-name')).toBe('settings-modal');
        expect(wrapper.find('.stub-transition').attributes('data-duration')).toBe('0');
    });
});
