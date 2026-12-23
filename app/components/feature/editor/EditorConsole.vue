<script lang="ts" setup>
import { nextTick, ref, watch } from 'vue';
import FlatButton from '../../ui/FlatButton.vue';

export interface ConsoleLogEntry {
    text: string;
    level: 'info' | 'error';
    time: string;
}

const props = defineProps({
    logs: {
        type: Array as PropType<ConsoleLogEntry[]>,
        default: () => [],
    },
});

const emit = defineEmits<{
    (event: 'clear'): void;
}>();

const consoleRef = ref<HTMLDivElement | null>(null);

watch(() => props.logs.length, () => {
    nextTick(() => {
        if (consoleRef.value) {
            consoleRef.value.scrollTop = consoleRef.value.scrollHeight;
        }
    });
});
</script>

<template>
    <div class="editor-console">
        <div class="console-header">
            <span class="console-title">Output</span>
            <FlatButton
                v-if="logs.length > 0"
                variant="secondary"
                icon="trash"
                aria-label="Clear output"
                tooltip="Clear output"
                @click="emit('clear')"
            >
                Clear
            </FlatButton>
        </div>
        <div ref="consoleRef" class="console-output" role="log" aria-live="polite">
            <div v-if="logs.length === 0" class="console-empty">
                Run code to see output.
            </div>
            <div
                v-for="(log, idx) in logs"
                :key="idx"
                :class="['console-line', `console-line-${log.level}`]"
            >
                <span class="console-time">{{ log.time }}</span>
                <span class="console-text">{{ log.text }}</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.editor-console {
    display: flex;
    flex-direction: column;
    height: 100%;
    background-color: var(--color-background);
    font-family: var(--font-mono);
}

.console-header {
    background-color: var(--color-surface);
    padding: 4px var(--spacing-md);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
    min-height: 36px;
}

.console-title {
    font-family: var(--font-sans);
    color: var(--color-on-surface);
    font-size: var(--font-size-base);
    font-weight: 600;
}

.console-output {
    flex: 1;
    overflow-y: auto;
    padding: var(--spacing-sm) var(--spacing-md);
    font-size: var(--font-size-sm);
    color: var(--color-on-surface);
}

.console-line {
    display: flex;
    gap: var(--spacing-sm);
    margin-bottom: 2px;
    word-break: break-word;
}

.console-line-error {
    color: var(--color-error);
}

.console-time {
    color: var(--color-on-surface-variant);
    flex-shrink: 0;
    font-size: var(--font-size-xs);
}

.console-text {
    white-space: pre-wrap;
}

.console-empty {
    font-family: var(--font-sans);
    color: var(--color-on-surface-variant);
    font-size: var(--font-size-sm);
}
</style>
