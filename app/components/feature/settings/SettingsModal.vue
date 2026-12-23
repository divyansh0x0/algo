<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import FlatButton from '../../ui/FlatButton.vue';
import SettingsDataTab from './SettingsDataTab.vue';
import SettingsEditorTab from './SettingsEditorTab.vue';
import SettingsKeysTab from './SettingsKeysTab.vue';
import SettingsThemeTab from './SettingsThemeTab.vue';
import SettingsVisualizerTab from './SettingsVisualizerTab.vue';

type SettingsTabId = 'theme' | 'editor' | 'visualizer' | 'keys' | 'data';

const TABS: { id: SettingsTabId; label: string }[] = [
    { id: 'theme', label: 'Theme' },
    { id: 'editor', label: 'Editor' },
    { id: 'visualizer', label: 'Canvas' },
    { id: 'keys', label: 'Keys' },
    { id: 'data', label: 'Data' },
];

const settingsStore = useSettings();
const themeManager = useThemeManager();
const activeTab = ref<SettingsTabId>('theme');
const slideDirection = ref<'forward' | 'backward'>('forward');

const activeTabLabel = computed(() => TABS.find((t) => t.id === activeTab.value)?.label ?? 'Settings');
const reducedMotion = computed(() => settingsStore.settings.value.visualizer.reducedMotion);
const modalDuration = computed(() => (reducedMotion.value ? 0 : { enter: 190, leave: 120 }));
const tabTransitionName = computed(() => (slideDirection.value === 'forward' ? 'settings-tab-next' : 'settings-tab-prev'));

function selectTab(nextTab: SettingsTabId) {
    if (nextTab === activeTab.value) return;
    const prevIndex = TABS.findIndex((t) => t.id === activeTab.value);
    const nextIndex = TABS.findIndex((t) => t.id === nextTab);
    slideDirection.value = nextIndex >= prevIndex ? 'forward' : 'backward';
    activeTab.value = nextTab;
}

function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && settingsStore.drawerOpen.value) {
        event.preventDefault();
        settingsStore.closeDrawer();
    }
}

watch(() => settingsStore.drawerOpen.value, (open) => {
    if (typeof window === 'undefined') return;
    if (open) {
        window.addEventListener('keydown', handleKeydown);
    } else {
        window.removeEventListener('keydown', handleKeydown);
    }
});

onBeforeUnmount(() => {
    if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleKeydown);
    }
});
</script>

<template>
    <Transition name="settings-modal" :duration="modalDuration">
        <div v-if="settingsStore.drawerOpen.value" class="modal-root" role="dialog" aria-modal="true" aria-label="Settings">
            <div class="modal-backdrop" @click="settingsStore.closeDrawer" />
            <div class="modal-panel">
                <aside class="modal-sidebar">
                    <p class="sidebar-label">Settings</p>
                    <nav class="sidebar-nav" role="tablist" aria-label="Settings sections">
                        <button
                            v-for="tab in TABS"
                            :key="tab.id"
                            type="button"
                            role="tab"
                            class="nav-item"
                            :class="{ active: activeTab === tab.id }"
                            :aria-selected="activeTab === tab.id"
                            @click="selectTab(tab.id)"
                        >
                            {{ tab.label }}
                        </button>
                    </nav>
                </aside>

                <section class="modal-content">
                    <div class="close-anchor">
                        <FlatButton
                            variant="ghost"
                            icon="close"
                            aria-label="Close settings"
                            tooltip="Close (Esc)"
                            @click="settingsStore.closeDrawer"
                        />
                    </div>

                    <Transition :name="tabTransitionName" mode="out-in">
                        <div :key="activeTab" class="content-pane">
                            <header class="content-header">
                                <h2 class="content-title">{{ activeTabLabel }}</h2>
                            </header>

                            <div class="content-body">
                                <SettingsThemeTab
                                    v-if="activeTab === 'theme'"
                                    :mode="settingsStore.settings.value.theme.mode"
                                    :resolved-base="themeManager.themeType.value"
                                    :accent="settingsStore.settings.value.theme.accent"
                                    :active-preset-id="settingsStore.settings.value.theme.activePresetId"
                                    :effective-syntax="settingsStore.effectiveSyntax.value"
                                    :presets="settingsStore.allPresets.value"
                                    @update:mode="settingsStore.setThemeMode"
                                    @update:accent="settingsStore.setAccent"
                                    @update:syntax="settingsStore.setSyntaxColor"
                                    @reset-syntax="settingsStore.resetSyntaxColors"
                                    @apply-preset="settingsStore.applyPreset"
                                    @save-preset="settingsStore.saveCustomPreset"
                                    @rename-preset="settingsStore.renameCustomPreset"
                                    @delete-preset="settingsStore.deleteCustomPreset"
                                />

                                <SettingsEditorTab
                                    v-else-if="activeTab === 'editor'"
                                    :ui-font="settingsStore.settings.value.uiFont"
                                    :editor="settingsStore.settings.value.editor"
                                    :syntax-style="settingsStore.settings.value.syntaxStyle"
                                    :target-language="settingsStore.settings.value.targetLanguage"
                                    @update:ui-font="settingsStore.setUiFont"
                                    @update:editor="settingsStore.updateEditor"
                                    @update:syntax-style="settingsStore.setSyntaxStyle"
                                    @update:target-language="settingsStore.setTargetLanguage"
                                />

                                <SettingsVisualizerTab
                                    v-else-if="activeTab === 'visualizer'"
                                    :visualizer="settingsStore.settings.value.visualizer"
                                    @update:visualizer="settingsStore.updateVisualizer"
                                />

                                <SettingsKeysTab
                                    v-else-if="activeTab === 'keys'"
                                    :preset="settingsStore.settings.value.keybindings.preset"
                                    :overrides="settingsStore.settings.value.keybindings.overrides"
                                    @update:preset="settingsStore.setKeybindingPreset"
                                    @set-override="settingsStore.setKeybindingOverride"
                                    @clear-override="settingsStore.clearKeybindingOverride"
                                    @reset-keys="settingsStore.resetKeybindings"
                                />

                                <SettingsDataTab
                                    v-else
                                    :export-json="settingsStore.exportJson"
                                    :import-json="settingsStore.importJson"
                                    @reset-all="settingsStore.resetAll"
                                />
                            </div>
                        </div>
                    </Transition>
                </section>
            </div>
        </div>
    </Transition>
</template>

<style scoped>
.modal-root {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--spacing-md);
}

.modal-backdrop {
    position: absolute;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.45);
}

.modal-panel {
    position: relative;
    z-index: 1;
    width: min(860px, 94vw);
    height: min(620px, 86vh);
    display: flex;
    flex-direction: row;
    border-radius: 8px;
    overflow: hidden;
    background-color: var(--color-surface);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease);
}

.modal-sidebar {
    width: 200px;
    flex-shrink: 0;
    background-color: var(--color-surface-container-low);
    padding: var(--spacing-md) var(--spacing-sm);
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
}

.sidebar-label {
    margin: 0;
    padding: 0 var(--spacing-sm);
    font-size: 12px;
    font-weight: 600;
    color: var(--color-on-surface-variant);
}

.sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.nav-item {
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
    color: var(--color-on-surface-variant);
    font-family: var(--font-sans);
    font-size: 13px;
    font-weight: 500;
    padding: 8px 10px;
    border-radius: 4px;
    cursor: pointer;
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease);
}

.nav-item:hover {
    background-color: var(--color-surface-hover);
    color: var(--color-on-surface);
}

.nav-item.active {
    background-color: var(--accent-soft);
    color: var(--accent);
}

.modal-content {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background-color: var(--color-surface);
    overflow: hidden;
}

.close-anchor {
    position: absolute;
    top: var(--spacing-md);
    right: var(--spacing-lg);
    z-index: 2;
}

.content-pane {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    will-change: transform, opacity;
}

.content-header {
    padding: var(--spacing-md) calc(var(--spacing-lg) + 40px) var(--spacing-sm) var(--spacing-lg);
    display: flex;
    align-items: center;
    flex-shrink: 0;
}

.content-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--color-on-surface);
}

.content-body {
    flex: 1;
    padding: var(--spacing-sm) var(--spacing-lg) var(--spacing-lg);
}

/* Modal backdrop fade + springy scale */
.settings-modal-enter-active .modal-backdrop,
.settings-modal-leave-active .modal-backdrop {
    transition: opacity var(--spring-exit-duration) ease;
}

.settings-modal-enter-from .modal-backdrop,
.settings-modal-leave-to .modal-backdrop {
    opacity: 0;
}

.settings-modal-enter-active .modal-panel {
    transition: transform var(--spring-duration) var(--spring-ease),
        opacity var(--spring-exit-duration) ease;
    will-change: transform, opacity;
}

.settings-modal-leave-active .modal-panel {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease),
        opacity var(--spring-exit-duration) ease;
    will-change: transform, opacity;
}

.settings-modal-enter-from .modal-panel,
.settings-modal-leave-to .modal-panel {
    opacity: 0;
    transform: scale(0.92);
}

/* Right-side section scroll slide matching tab order */
.settings-tab-next-enter-active,
.settings-tab-prev-enter-active {
    transition: transform var(--spring-duration) var(--spring-ease),
        opacity var(--spring-exit-duration) ease;
}

.settings-tab-next-leave-active,
.settings-tab-prev-leave-active {
    transition: transform var(--spring-exit-duration) var(--spring-exit-ease),
        opacity var(--spring-exit-duration) ease;
}

.settings-tab-next-enter-from,
.settings-tab-prev-leave-to {
    opacity: 0;
    transform: translateY(28px);
}

.settings-tab-next-leave-to,
.settings-tab-prev-enter-from {
    opacity: 0;
    transform: translateY(-28px);
}

@media (max-width: 640px) {
    .modal-root {
        padding: var(--spacing-sm);
    }

    .modal-panel {
        width: 100%;
        height: 92vh;
        flex-direction: column;
    }

    .modal-sidebar {
        width: 100%;
        padding: var(--spacing-sm);
    }

    .sidebar-label {
        display: none;
    }

    .sidebar-nav {
        flex-direction: row;
        overflow-x: auto;
        gap: 4px;
    }

    .nav-item {
        width: auto;
        white-space: nowrap;
        padding: 6px 10px;
    }

    .close-anchor {
        top: var(--spacing-sm);
        right: var(--spacing-md);
    }

    .content-header {
        padding: var(--spacing-sm) calc(var(--spacing-md) + 40px) var(--spacing-sm) var(--spacing-md);
    }

    .content-body {
        padding: var(--spacing-sm) var(--spacing-md) var(--spacing-md);
    }

    .settings-tab-next-enter-from,
    .settings-tab-prev-leave-to {
        transform: translateX(28px);
    }

    .settings-tab-next-leave-to,
    .settings-tab-prev-enter-from {
        transform: translateX(-28px);
    }
}
</style>
