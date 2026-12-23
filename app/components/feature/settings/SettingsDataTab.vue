<script lang="ts" setup>
import { ref } from 'vue';
import FlatButton from '../../ui/FlatButton.vue';

const props = defineProps<{
    exportJson: () => string;
    importJson: (text: string) => { ok: true; warnings: string[] } | { ok: false; error: string };
}>();

const emit = defineEmits<{
    (e: 'reset-all'): void;
}>();

const importText = ref('');
const statusMessage = ref<string | null>(null);
const statusError = ref(false);
const fileInputEl = ref<HTMLInputElement | null>(null);

function setStatus(message: string, isError = false) {
    statusMessage.value = message;
    statusError.value = isError;
}

function handleDownload() {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const blob = new Blob([props.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'algo-settings.json';
    link.click();
    URL.revokeObjectURL(url);
    setStatus('Settings downloaded.');
}

async function handleCopy() {
    try {
        await navigator.clipboard.writeText(props.exportJson());
        setStatus('Settings JSON copied to clipboard.');
    } catch {
        setStatus('Clipboard access is blocked. Use Download instead.', true);
    }
}

function applyImport(text: string) {
    const result = props.importJson(text);
    if (!result.ok) {
        setStatus(result.error, true);
        return;
    }
    importText.value = '';
    if (result.warnings.length > 0) {
        setStatus(`Settings imported with notes: ${result.warnings.join(' ')}`);
    } else {
        setStatus('Settings imported.');
    }
}

function handleFileChange(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        if (typeof reader.result === 'string') {
            applyImport(reader.result);
        }
    };
    reader.readAsText(file);
    (event.target as HTMLInputElement).value = '';
}

function handleResetAll() {
    emit('reset-all');
    setStatus('All settings reset to defaults.');
}
</script>

<template>
    <div class="settings-section">
        <section class="group">
            <h3 class="group-title">Export Settings</h3>
            <p class="hint">One JSON file stores theme presets, editor preferences, visualizer options, and keybindings.</p>
            <div class="button-row">
                <FlatButton variant="primary" @click="handleDownload">Download JSON</FlatButton>
                <FlatButton @click="handleCopy">Copy JSON</FlatButton>
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Import Settings</h3>
            <input
                ref="fileInputEl"
                type="file"
                accept="application/json,.json"
                class="hidden-file-input"
                aria-label="Import settings JSON file"
                @change="handleFileChange"
            >
            <div class="button-row">
                <FlatButton @click="fileInputEl?.click()">Choose JSON File</FlatButton>
            </div>
            <textarea
                v-model="importText"
                class="json-textarea"
                rows="6"
                placeholder="Paste settings JSON here"
                aria-label="Settings JSON text"
            />
            <div class="button-row">
                <FlatButton :disabled="!importText.trim()" @click="applyImport(importText)">Import Pasted JSON</FlatButton>
            </div>
        </section>

        <p v-if="statusMessage" class="status" :class="{ error: statusError }" role="status">
            {{ statusMessage }}
        </p>

        <section class="group">
            <h3 class="group-title">Reset</h3>
            <p class="hint">Restore default theme, editor, visualizer, and shortcut values.</p>
            <div class="button-row">
                <FlatButton variant="secondary" @click="handleResetAll">Reset to Defaults</FlatButton>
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
    gap: var(--spacing-sm);
}

.group-title {
    margin: 0 0 6px;
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-on-surface);
}

.hint {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
}

.button-row {
    display: flex;
    gap: var(--spacing-xs);
    flex-wrap: wrap;
}

.hidden-file-input {
    display: none;
}

.json-textarea {
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: 6px;
    background-color: var(--color-surface-container-highest);
    color: var(--color-on-surface);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    resize: vertical;
}

.status {
    margin: 0;
    padding: 8px 10px;
    border-radius: 6px;
    background-color: var(--color-surface-container-high);
    color: var(--color-on-surface);
    font-size: var(--font-size-sm);
}

.status.error {
    color: var(--color-error);
}
</style>
