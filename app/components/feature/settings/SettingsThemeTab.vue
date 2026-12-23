<script lang="ts" setup>
import { computed, ref } from 'vue';
import {
    ACCENT_PRESETS,
    getContrastRatio,
    isValidHexColor,
    type SyntaxTokenColors,
    type ThemeModeValue,
    type ThemePreset,
} from '../../../lib/core/settings';
import FlatButton from '../../ui/FlatButton.vue';
import FlatColorPicker from '../../ui/FlatColorPicker.vue';

const props = defineProps<{
    mode: ThemeModeValue;
    resolvedBase: 'light' | 'dark';
    accentLight: string;
    accentDark: string;
    activePresetId: string | null;
    effectiveSyntaxLight: SyntaxTokenColors;
    effectiveSyntaxDark: SyntaxTokenColors;
    presets: ThemePreset[];
}>();

const emit = defineEmits<{
    (e: 'update:mode', mode: ThemeModeValue): void;
    (e: 'update:accent-pair' | 'rename-preset', first: string, second: string): void;
    (e: 'update:syntax-pair', token: keyof SyntaxTokenColors, light: string, dark: string): void;
    (e: 'reset-syntax'): void;
    (e: 'apply-preset', preset: ThemePreset): void;
    (e: 'save-preset' | 'delete-preset', value: string): void;
}>();

const newPresetName = ref('');
const editingPresetId = ref<string | null>(null);
const editingPresetName = ref('');

const activeAccent = computed(() => (props.resolvedBase === 'dark' ? props.accentDark : props.accentLight));
const surfaceBg = computed(() => (props.resolvedBase === 'dark' ? '#0a0a0a' : '#ffffff'));
const contrastRatio = computed(() => {
    if (!isValidHexColor(activeAccent.value)) return 0;
    return getContrastRatio(activeAccent.value, surfaceBg.value);
});
const hasLowContrast = computed(() => contrastRatio.value > 0 && contrastRatio.value < 4.5);

const SYNTAX_FIELDS: { key: keyof SyntaxTokenColors; label: string }[] = [
    { key: 'keyword', label: 'Keywords' },
    { key: 'string', label: 'Strings' },
    { key: 'number', label: 'Numbers' },
    { key: 'comment', label: 'Comments' },
    { key: 'identifier', label: 'Identifiers' },
    { key: 'error', label: 'Errors' },
];

const MODE_OPTIONS: { id: ThemeModeValue; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'auto', label: 'System' },
];

function isPresetAccentActive(light: string, dark: string): boolean {
    return props.accentLight.toLowerCase() === light.toLowerCase()
        && props.accentDark.toLowerCase() === dark.toLowerCase();
}

function onSavePreset() {
    const trimmed = newPresetName.value.trim();
    if (!trimmed) return;
    emit('save-preset', trimmed);
    newPresetName.value = '';
}

function startRename(preset: ThemePreset) {
    editingPresetId.value = preset.id;
    editingPresetName.value = preset.name;
}

function commitRename() {
    if (editingPresetId.value && editingPresetName.value.trim()) {
        emit('rename-preset', editingPresetId.value, editingPresetName.value.trim());
    }
    editingPresetId.value = null;
    editingPresetName.value = '';
}
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Appearance</h3>
            <div class="segmented-row">
                <FlatButton
                    v-for="item in MODE_OPTIONS"
                    :key="item.id"
                    :variant="mode === item.id ? 'primary' : 'secondary'"
                    @click="emit('update:mode', item.id)"
                >
                    {{ item.label }}
                </FlatButton>
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Accent Color</h3>
            <div class="swatch-row">
                <button
                    v-for="preset in ACCENT_PRESETS"
                    :key="preset.id"
                    type="button"
                    class="split-swatch"
                    :class="{ active: isPresetAccentActive(preset.light, preset.dark) }"
                    :style="{ background: `linear-gradient(135deg, ${preset.light} 50%, ${preset.dark} 50%)` }"
                    :aria-label="preset.label"
                    :title="`${preset.label} (Light ${preset.light}, Dark ${preset.dark})`"
                    @click="emit('update:accent-pair', preset.light, preset.dark)"
                />
            </div>

            <div class="inline-field">
                <div class="field-meta">
                    <span class="field-label">Custom accent</span>
                    <span class="pair-codes">{{ accentLight }} / {{ accentDark }}</span>
                </div>
                <FlatColorPicker
                    label="Accent color"
                    :light-color="accentLight"
                    :dark-color="accentDark"
                    :initial-side="resolvedBase"
                    @save="emit('update:accent-pair', $event.light, $event.dark)"
                />
            </div>

            <p v-if="hasLowContrast" class="note warning">
                Low contrast ratio ({{ contrastRatio.toFixed(2) }}:1). Aim for at least 4.5:1.
            </p>
            <p v-else class="note muted">
                Active contrast ratio: {{ contrastRatio.toFixed(2) }}:1
            </p>
        </section>

        <section class="group">
            <div class="group-header">
                <h3 class="group-title">Syntax Colors</h3>
                <FlatButton variant="secondary" @click="emit('reset-syntax')">Reset</FlatButton>
            </div>
            <p class="note muted">Each square shows light color (top left) and dark color (bottom right).</p>
            <div class="syntax-grid">
                <div v-for="field in SYNTAX_FIELDS" :key="field.key" class="syntax-item">
                    <span class="field-label">{{ field.label }}</span>
                    <FlatColorPicker
                        size="sm"
                        :label="`${field.label} color`"
                        :light-color="effectiveSyntaxLight[field.key]"
                        :dark-color="effectiveSyntaxDark[field.key]"
                        :initial-side="resolvedBase"
                        @save="emit('update:syntax-pair', field.key, $event.light, $event.dark)"
                    />
                </div>
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Theme Presets</h3>
            <div class="preset-list">
                <div v-for="preset in presets" :key="preset.id" class="preset-row" :class="{ active: activePresetId === preset.id }">
                    <template v-if="editingPresetId === preset.id">
                        <input
                            v-model="editingPresetName"
                            class="text-input"
                            type="text"
                            aria-label="Preset name"
                            @keydown.enter="commitRename"
                            @keydown.escape="editingPresetId = null"
                        >
                        <FlatButton variant="primary" @click="commitRename">Save</FlatButton>
                    </template>
                    <template v-else>
                        <button type="button" class="preset-apply" @click="emit('apply-preset', preset)">
                            <span class="preset-dot" :style="{ backgroundColor: preset.accent }" />
                            <span>{{ preset.name }}</span>
                        </button>
                        <div v-if="!preset.builtIn" class="preset-actions">
                            <FlatButton variant="secondary" @click="startRename(preset)">Rename</FlatButton>
                            <FlatButton variant="secondary" aria-label="Delete preset" @click="emit('delete-preset', preset.id)">Delete</FlatButton>
                        </div>
                    </template>
                </div>
            </div>

            <form class="save-preset-row" @submit.prevent="onSavePreset">
                <input
                    v-model="newPresetName"
                    class="text-input"
                    type="text"
                    placeholder="New preset name"
                    maxlength="40"
                    aria-label="New preset name"
                >
                <FlatButton variant="secondary" type="submit" :disabled="!newPresetName.trim()">Save Preset</FlatButton>
            </form>
        </section>
    </div>
</template>

<style scoped>
.settings-section {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-lg);
}

.group {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
}

.group-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.group-title {
    margin: 0 0 6px;
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.segmented-row {
    display: flex;
    gap: var(--spacing-xs);
    flex-wrap: wrap;
}

.swatch-row {
    display: flex;
    gap: var(--spacing-sm);
    flex-wrap: wrap;
}

.split-swatch {
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: none;
    cursor: pointer;
    padding: 0;
    outline: 1px solid rgba(128, 128, 128, 0.35);
    outline-offset: -1px;
}

.split-swatch.active {
    outline: 2px solid var(--color-on-surface);
    outline-offset: 2px;
}

.inline-field {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-sm);
    min-height: 48px;
}

.field-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.field-label {
    font-size: var(--font-size-base);
    color: var(--color-on-surface);
}

.pair-codes {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
}

.text-input {
    flex: 1;
    min-width: 0;
    min-height: 40px;
    padding: 6px 10px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
}

.note {
    margin: 0;
    font-size: var(--font-size-xs);
}

.note.muted {
    color: var(--color-on-surface-variant);
}

.note.warning {
    color: var(--color-error);
}

.syntax-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px var(--spacing-md);
}

.syntax-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
    padding: 4px 0;
}

.preset-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
}

.preset-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-xs);
    min-height: 48px;
    padding: 4px 8px;
    border-radius: 6px;
    background-color: var(--color-surface-container-high);
}

.preset-row.active {
    background-color: var(--accent-soft);
}

.preset-apply {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    flex: 1;
    min-height: 40px;
    border: none;
    background: transparent;
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    font-size: var(--font-size-base);
    text-align: left;
    cursor: pointer;
    padding: 4px 0;
}

.preset-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
}

.preset-actions {
    display: flex;
    align-items: center;
    gap: 4px;
}

.save-preset-row {
    display: flex;
    gap: var(--spacing-xs);
    margin-top: var(--spacing-xs);
}
</style>
