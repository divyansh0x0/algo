<script lang="ts" setup>
import { onBeforeUnmount, ref, watch } from 'vue';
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
    <div v-if="settingsStore.drawerOpen.value" class="drawer-root" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="drawer-backdrop" @click="settingsStore.closeDrawer" />
        <aside class="drawer-panel">
            <header class="drawer-header">
                <h2 class="drawer-title">Settings</h2>
                <FlatButton
                    variant="ghost"
                    icon="close"
                    aria-label="Close settings"
                    tooltip="Close settings"
                    @click="settingsStore.closeDrawer"
                />
            </header>

            <nav class="drawer-tabs" role="tablist" aria-label="Settings sections">
                <button
                    v-for="tab in TABS"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    class="tab-button"
                    :class="{ active: activeTab === tab.id }"
                    :aria-selected="activeTab === tab.id"
                    @click="activeTab = tab.id"
                >
                    {{ tab.label }}
                </button>
            </nav>

            <div class="drawer-body">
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
        </aside>
    </div>
</template>

<style scoped>
.drawer-root {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    justify-content: flex-end;
}

.drawer-backdrop {
    position: absolute;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.35);
}

.drawer-panel {
    position: relative;
    z-index: 1;
    width: min(380px, 100vw);
    height: 100%;
    background-color: var(--color-surface);
    color: var(--color-on-surface);
    display: flex;
    flex-direction: column;
    font-family: var(--font-sans);
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease);
}

.drawer-header {
    height: 44px;
    padding: 0 var(--spacing-md);
    display: flex;
    align-items: center;
    justify-content: space-between;
    background-color: var(--color-surface-container-low);
    flex-shrink: 0;
}

.drawer-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--color-on-surface);
}

.drawer-tabs {
    display: flex;
    gap: 2px;
    padding: var(--spacing-xs) var(--spacing-md);
    background-color: var(--color-surface-container-low);
    flex-shrink: 0;
}

.tab-button {
    border: none;
    background: transparent;
    color: var(--color-on-surface-variant);
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 500;
    padding: 6px 10px;
    border-radius: 4px;
    cursor: pointer;
    transition: background-color var(--transition-speed) var(--transition-ease),
        color var(--transition-speed) var(--transition-ease);
}

.tab-button:hover {
    background-color: var(--color-surface-hover);
    color: var(--color-on-surface);
}

.tab-button.active {
    background-color: var(--accent-soft);
    color: var(--accent);
}

.drawer-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--spacing-md);
}
</style>
