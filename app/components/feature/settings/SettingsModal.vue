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

const activeTabLabel = computed(() => TABS.find((t) => t.id === activeTab.value)?.label ?? 'Settings');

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
                        @click="activeTab = tab.id"
                    >
                        {{ tab.label }}
                    </button>
                </nav>
            </aside>

            <section class="modal-content">
                <header class="content-header">
                    <h2 class="content-title">{{ activeTabLabel }}</h2>
                    <div class="close-group">
                        <FlatButton
                            variant="ghost"
                            icon="close"
                            aria-label="Close settings"
                            tooltip="Close (Esc)"
                            @click="settingsStore.closeDrawer"
                        />
                    </div>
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
            </section>
        </div>
    </div>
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
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background-color: var(--color-surface);
}

.content-header {
    padding: var(--spacing-md) var(--spacing-lg) var(--spacing-sm);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
}

.content-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--color-on-surface);
}

.close-group {
    display: flex;
    align-items: center;
}

.content-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--spacing-sm) var(--spacing-lg) var(--spacing-lg);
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

    .content-header {
        padding: var(--spacing-sm) var(--spacing-md);
    }

    .content-body {
        padding: var(--spacing-sm) var(--spacing-md) var(--spacing-md);
    }
}
</style>
