<script lang="ts" setup>
import {
    FONT_SIZE_RANGE,
    IDE_MONO_FONT_OPTIONS,
    SYNTAX_STYLE_OPTIONS,
    TAB_SIZE_OPTIONS,
    TARGET_LANGUAGE_OPTIONS,
    UI_FONT_OPTIONS,
    type EditorPreferences,
    type SyntaxStyleId,
    type TargetLanguageId,
} from '../../../lib/core/settings';

defineProps<{
    uiFont: string;
    editor: EditorPreferences;
    syntaxStyle: SyntaxStyleId;
    targetLanguage: TargetLanguageId;
}>();

const emit = defineEmits<{
    (e: 'update:ui-font', font: string): void;
    (e: 'update:editor', patch: Partial<EditorPreferences>): void;
    (e: 'update:syntax-style', style: SyntaxStyleId): void;
    (e: 'update:target-language', lang: TargetLanguageId): void;
}>();
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Fonts and Size</h3>

            <label class="field-row">
                <span class="field-label">Code font</span>
                <select
                    class="select-input"
                    :value="editor.monoFont"
                    @change="emit('update:editor', { monoFont: ($event.target as HTMLSelectElement).value })"
                >
                    <option v-for="opt in IDE_MONO_FONT_OPTIONS" :key="opt.id" :value="opt.id">
                        {{ opt.label }}
                    </option>
                </select>
            </label>

            <label class="field-row">
                <span class="field-label">UI font</span>
                <select
                    class="select-input"
                    :value="uiFont"
                    @change="emit('update:ui-font', ($event.target as HTMLSelectElement).value)"
                >
                    <option v-for="opt in UI_FONT_OPTIONS" :key="opt.id" :value="opt.id">
                        {{ opt.label }}
                    </option>
                </select>
            </label>

            <label class="field-row">
                <span class="field-label">Font size ({{ editor.fontSize }}px)</span>
                <input
                    class="range-input"
                    type="range"
                    :min="FONT_SIZE_RANGE.min"
                    :max="FONT_SIZE_RANGE.max"
                    :value="editor.fontSize"
                    @input="emit('update:editor', { fontSize: Number(($event.target as HTMLInputElement).value) })"
                >
            </label>

            <label class="field-row">
                <span class="field-label">Tab size</span>
                <select
                    class="select-input"
                    :value="editor.tabSize"
                    @change="emit('update:editor', { tabSize: Number(($event.target as HTMLSelectElement).value) })"
                >
                    <option v-for="size in TAB_SIZE_OPTIONS" :key="size" :value="size">
                        {{ size }} spaces
                    </option>
                </select>
            </label>
        </section>

        <section class="group">
            <h3 class="group-title">Display</h3>

            <label class="toggle-row">
                <span class="field-label">Use soft tabs (spaces)</span>
                <input
                    type="checkbox"
                    :checked="editor.useSoftTabs"
                    @change="emit('update:editor', { useSoftTabs: ($event.target as HTMLInputElement).checked })"
                >
            </label>

            <label class="toggle-row">
                <span class="field-label">Line numbers</span>
                <input
                    type="checkbox"
                    :checked="editor.showLineNumbers"
                    @change="emit('update:editor', { showLineNumbers: ($event.target as HTMLInputElement).checked })"
                >
            </label>

            <label class="toggle-row">
                <span class="field-label">Highlight active line</span>
                <input
                    type="checkbox"
                    :checked="editor.highlightActiveLine"
                    @change="emit('update:editor', { highlightActiveLine: ($event.target as HTMLInputElement).checked })"
                >
            </label>

            <label class="toggle-row">
                <span class="field-label">Show whitespace dots</span>
                <input
                    type="checkbox"
                    :checked="editor.showWhitespace"
                    @change="emit('update:editor', { showWhitespace: ($event.target as HTMLInputElement).checked })"
                >
            </label>

            <label class="toggle-row">
                <span class="field-label">Word wrap</span>
                <input
                    type="checkbox"
                    :checked="editor.wordWrap"
                    @change="emit('update:editor', { wordWrap: ($event.target as HTMLInputElement).checked })"
                >
            </label>
        </section>

        <section class="group">
            <h3 class="group-title">Language Preferences</h3>

            <label class="field-row">
                <span class="field-label">Syntax style (preview)</span>
                <select
                    class="select-input"
                    :value="syntaxStyle"
                    @change="emit('update:syntax-style', ($event.target as HTMLSelectElement).value as SyntaxStyleId)"
                >
                    <option v-for="opt in SYNTAX_STYLE_OPTIONS" :key="opt.id" :value="opt.id">
                        {{ opt.label }}
                    </option>
                </select>
            </label>

            <label class="field-row">
                <span class="field-label">Export target (preview)</span>
                <select
                    class="select-input"
                    :value="targetLanguage"
                    @change="emit('update:target-language', ($event.target as HTMLSelectElement).value as TargetLanguageId)"
                >
                    <option v-for="opt in TARGET_LANGUAGE_OPTIONS" :key="opt.id" :value="opt.id">
                        {{ opt.label }}
                    </option>
                </select>
            </label>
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

.group-title {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-on-surface-variant);
}

.field-row,
.toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    padding: 4px 0;
}

.toggle-row {
    cursor: pointer;
}

.field-label {
    font-size: 13px;
    color: var(--color-on-surface);
}

.select-input {
    padding: 5px 8px;
    border: none;
    border-radius: 4px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-sans);
    font-size: 13px;
    cursor: pointer;
}

.range-input {
    width: 120px;
    accent-color: var(--accent);
}

.toggle-row input[type="checkbox"] {
    width: 16px;
    height: 16px;
    accent-color: var(--accent);
    cursor: pointer;
}
</style>
