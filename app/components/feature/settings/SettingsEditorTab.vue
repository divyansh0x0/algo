<script lang="ts" setup>
import { computed } from 'vue';
import {
    FONT_SIZE_RANGE,
    IDE_MONO_FONT_OPTIONS,
    SYNTAX_STYLE_OPTIONS,
    TAB_SIZE_OPTIONS,
    TARGET_LANGUAGE_OPTIONS,
    UI_FONT_OPTIONS,
    UI_SCALE_RANGE,
    type EditorPreferences,
    type SyntaxStyleId,
    type TargetLanguageId,
} from '../../../lib/core/settings';
import FlatSelect from '../../ui/FlatSelect.vue';
import FlatSlider from '../../ui/FlatSlider.vue';
import FlatToggle from '../../ui/FlatToggle.vue';

defineProps<{
    uiFont: string;
    uiScale: number;
    editor: EditorPreferences;
    syntaxStyle: SyntaxStyleId;
    targetLanguage: TargetLanguageId;
}>();

const emit = defineEmits<{
    (e: 'update:ui-font', font: string): void;
    (e: 'update:ui-scale', scale: number): void;
    (e: 'update:editor', patch: Partial<EditorPreferences>): void;
    (e: 'update:syntax-style', style: SyntaxStyleId): void;
    (e: 'update:target-language', lang: TargetLanguageId): void;
}>();

const monoFontOptions = computed(() => IDE_MONO_FONT_OPTIONS.map((o) => ({ value: o.id, label: o.label })));
const uiFontOptions = computed(() => UI_FONT_OPTIONS.map((o) => ({ value: o.id, label: o.label })));
const tabSizeOptions = computed(() => TAB_SIZE_OPTIONS.map((s) => ({ value: s, label: `${s} spaces` })));
const syntaxStyleOptions = computed(() => SYNTAX_STYLE_OPTIONS.map((o) => ({ value: o.id, label: o.label })));
const targetLanguageOptions = computed(() => TARGET_LANGUAGE_OPTIONS.map((o) => ({ value: o.id, label: o.label })));

function formatScale(val: number): string {
    return `${Math.round(val * 100)}%`;
}

function formatPx(val: number): string {
    return `${val}px`;
}
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Fonts and Size</h3>

            <div class="field-row">
                <span class="field-label">UI scale</span>
                <div class="slider-control">
                    <span class="slider-readout">{{ formatScale(uiScale) }}</span>
                    <FlatSlider
                        :model-value="uiScale"
                        :min="UI_SCALE_RANGE.min"
                        :max="UI_SCALE_RANGE.max"
                        :step="UI_SCALE_RANGE.step"
                        :format-value="formatScale"
                        show-drag-value
                        aria-label="UI scale"
                        @update:model-value="emit('update:ui-scale', $event)"
                    />
                </div>
            </div>

            <div class="field-row">
                <span class="field-label">Code font size</span>
                <div class="slider-control">
                    <span class="slider-readout">{{ formatPx(editor.fontSize) }}</span>
                    <FlatSlider
                        :model-value="editor.fontSize"
                        :min="FONT_SIZE_RANGE.min"
                        :max="FONT_SIZE_RANGE.max"
                        :step="1"
                        :format-value="formatPx"
                        show-drag-value
                        aria-label="Code font size"
                        @update:model-value="emit('update:editor', { fontSize: $event })"
                    />
                </div>
            </div>

            <div class="field-row">
                <span class="field-label">Code font</span>
                <FlatSelect
                    :model-value="editor.monoFont"
                    :options="monoFontOptions"
                    label="Code font"
                    @update:model-value="emit('update:editor', { monoFont: String($event) })"
                />
            </div>

            <div class="field-row">
                <span class="field-label">UI font</span>
                <FlatSelect
                    :model-value="uiFont"
                    :options="uiFontOptions"
                    label="UI font"
                    @update:model-value="emit('update:ui-font', String($event))"
                />
            </div>

            <div class="field-row">
                <span class="field-label">Tab size</span>
                <FlatSelect
                    :model-value="editor.tabSize"
                    :options="tabSizeOptions"
                    label="Tab size"
                    @update:model-value="emit('update:editor', { tabSize: Number($event) })"
                />
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Display</h3>

            <div class="toggle-row" @click="emit('update:editor', { useSoftTabs: !editor.useSoftTabs })">
                <span class="field-label">Use soft tabs (spaces)</span>
                <FlatToggle
                    :model-value="editor.useSoftTabs"
                    aria-label="Use soft tabs"
                    @click.stop
                    @update:model-value="emit('update:editor', { useSoftTabs: $event })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:editor', { showLineNumbers: !editor.showLineNumbers })">
                <span class="field-label">Line numbers</span>
                <FlatToggle
                    :model-value="editor.showLineNumbers"
                    aria-label="Line numbers"
                    @click.stop
                    @update:model-value="emit('update:editor', { showLineNumbers: $event })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:editor', { highlightActiveLine: !editor.highlightActiveLine })">
                <span class="field-label">Highlight active line</span>
                <FlatToggle
                    :model-value="editor.highlightActiveLine"
                    aria-label="Highlight active line"
                    @click.stop
                    @update:model-value="emit('update:editor', { highlightActiveLine: $event })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:editor', { showWhitespace: !editor.showWhitespace })">
                <span class="field-label">Show whitespace dots</span>
                <FlatToggle
                    :model-value="editor.showWhitespace"
                    aria-label="Show whitespace dots"
                    @click.stop
                    @update:model-value="emit('update:editor', { showWhitespace: $event })"
                />
            </div>

            <div class="toggle-row" @click="emit('update:editor', { wordWrap: !editor.wordWrap })">
                <span class="field-label">Word wrap</span>
                <FlatToggle
                    :model-value="editor.wordWrap"
                    aria-label="Word wrap"
                    @click.stop
                    @update:model-value="emit('update:editor', { wordWrap: $event })"
                />
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Language Preferences</h3>

            <div class="field-row">
                <span class="field-label">Syntax style (preview)</span>
                <FlatSelect
                    :model-value="syntaxStyle"
                    :options="syntaxStyleOptions"
                    label="Syntax style"
                    @update:model-value="emit('update:syntax-style', $event as SyntaxStyleId)"
                />
            </div>

            <div class="field-row">
                <span class="field-label">Export target (preview)</span>
                <FlatSelect
                    :model-value="targetLanguage"
                    :options="targetLanguageOptions"
                    label="Export target"
                    @update:model-value="emit('update:target-language', $event as TargetLanguageId)"
                />
            </div>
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
    gap: 2px;
}

.group-title {
    margin: 0 0 6px;
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.field-row,
.toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    min-height: 48px;
    padding: 4px 0;
}

.toggle-row {
    cursor: pointer;
}

.field-label {
    font-size: var(--font-size-base);
    color: var(--color-on-surface);
}

.slider-control {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    width: min(210px, 52%);
    flex-shrink: 0;
}

.slider-readout {
    min-width: 44px;
    text-align: right;
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    color: var(--color-on-surface-variant);
}
</style>
