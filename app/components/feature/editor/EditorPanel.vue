<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import EditorPresenter from '../../../lib/core/editor/presenter/EditorPresenter';
import { YaslSyntaxHighlighter } from '../../../lib/core/editor/services/YaslSyntaxHighlighter';
import { EditorView } from '../../../lib/core/editor/view/EditorView';
import { compileAndRunYasl } from '../../../lib/core/yasl/runner';
import type { YTracer } from '../../../lib/core/yasl/tracer/YTracers';
import SplitPane from '../../ui/SplitPane.vue';
import EditorToolbar from './EditorToolbar.vue';
import EditorConsole, { type ConsoleLogEntry } from './EditorConsole.vue';

const props = defineProps({
    code: {
        type: String,
        required: false,
        default: '// Write your code here',
    },
    activeLine: {
        type: Number as PropType<number | null>,
        required: false,
        default: null,
    },
});

const emit = defineEmits<{
    (e: 'run-complete', traces: YTracer[]): void;
}>();

const editorEl = ref<HTMLDivElement | null>(null);
const consoleLogs = ref<ConsoleLogEntry[]>([]);
let editorView: EditorView | null = null;

onMounted(() => {
    if (!editorEl.value) return;
    editorView = new EditorView(editorEl.value, {
        highlighter: new YaslSyntaxHighlighter(),
        presenterFactory: (view) => new EditorPresenter(view),
    });
    setCode(props.code);
    editorView.setHighlightedLine(props.activeLine);
});

onBeforeUnmount(() => {
    editorView?.dispose();
    editorView = null;
});

function setCode(newCode: string) {
    if (editorView) {
        editorView.setCode(newCode);
    }
}

watch(() => props.code, setCode);
watch(() => props.activeLine, (line) => {
    editorView?.setHighlightedLine(line);
});

function pushLog(text: string, level: 'info' | 'error' = 'info') {
    consoleLogs.value.push({
        text,
        level,
        time: new Date().toLocaleTimeString(),
    });
}

function clearLogs() {
    consoleLogs.value = [];
}

function runCode() {
    if (!editorView) return;

    const code = editorView.getCode();
    clearLogs();

    const result = compileAndRunYasl(code);
    for (const entry of result.logs) {
        pushLog(entry.text, entry.level);
    }
    emit('run-complete', result.traces);
}
</script>

<template>
    <div class="editor-panel">
        <EditorToolbar @run="runCode">
            <template #playback>
                <slot name="playback" />
            </template>
            <template #speed>
                <slot name="speed" />
            </template>
            <template #seek>
                <slot name="seek" />
            </template>
            <template #settings>
                <slot name="settings" />
            </template>
            <template #extra>
                <slot name="extra" />
            </template>
        </EditorToolbar>

        <div class="editor-body">
            <SplitPane
                orientation="vertical"
                :initial-percent="70"
                :min-percent="25"
                :max-percent="85"
            >
                <template #left>
                    <div class="editor-frame">
                        <div ref="editorEl" class="editor" />
                    </div>
                </template>

                <template #right>
                    <EditorConsole :logs="consoleLogs" @clear="clearLogs" />
                </template>
            </SplitPane>
        </div>
    </div>
</template>

<style scoped>
.editor-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
    background-color: var(--color-background);
}

.editor-body {
    flex: 1;
    min-height: 0;
    position: relative;
}

.editor-frame {
    position: relative;
    height: 100%;
    width: 100%;
    background-color: var(--color-background);
}

.editor-frame:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
}

.editor {
    position: absolute;
    inset: 0;
    background-color: var(--color-background);
}
</style>
