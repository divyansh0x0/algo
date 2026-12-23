<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import EditorPresenter from '../../../lib/core/editor/presenter/EditorPresenter';
import { YaslSyntaxHighlighter } from '../../../lib/core/editor/services/YaslSyntaxHighlighter';
import { EditorView, type EditorTraceCallout, type EditorTraceSpan } from '../../../lib/core/editor/view/EditorView';
import { compileAndRunYasl } from '../../../lib/core/yasl/runner';
import type { KeybindingPresetId } from '../../../lib/core/settings/types';
import type { YTracer } from '../../../lib/core/yasl/tracer/YTracers';
import SplitPane from '../../ui/SplitPane.vue';
import EditorToolbar from './EditorToolbar.vue';
import EditorConsole, { type ConsoleLogEntry } from './EditorConsole.vue';
import EditorFindBar from './EditorFindBar.vue';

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
    activeSpan: {
        type: Object as PropType<EditorTraceSpan | null>,
        required: false,
        default: null,
    },
    activeCallout: {
        type: Object as PropType<EditorTraceCallout | null>,
        required: false,
        default: null,
    },
    tabSize: {
        type: Number,
        required: false,
        default: 4,
    },
    useSoftTabs: {
        type: Boolean,
        required: false,
        default: true,
    },
    monoFont: {
        type: String,
        required: false,
        default: "'JetBrains Mono', monospace",
    },
    fontSize: {
        type: Number,
        required: false,
        default: 14,
    },
    showLineNumbers: {
        type: Boolean,
        required: false,
        default: true,
    },
    highlightActiveLine: {
        type: Boolean,
        required: false,
        default: true,
    },
    showWhitespace: {
        type: Boolean,
        required: false,
        default: true,
    },
    wordWrap: {
        type: Boolean,
        required: false,
        default: false,
    },
    keybindingPreset: {
        type: String as PropType<KeybindingPresetId>,
        required: false,
        default: 'default',
    },
    keybindingOverrides: {
        type: Object as PropType<Record<string, string>>,
        required: false,
        default: () => ({}),
    },
});

const emit = defineEmits<{
    (e: 'run-complete', traces: YTracer[]): void;
    (e: 'code-change', code: string): void;
}>();

const editorEl = ref<HTMLDivElement | null>(null);
const consoleLogs = ref<ConsoleLogEntry[]>([]);
const findOpen = ref(false);
const findShowReplace = ref(false);
const findTotal = ref(0);
const findActiveIndex = ref(-1);

let editorView: EditorView | null = null;
let presenter: EditorPresenter | null = null;

onMounted(() => {
    if (!editorEl.value) return;
    editorView = new EditorView(editorEl.value, {
        highlighter: new YaslSyntaxHighlighter(),
        presenterFactory: (view) => {
            const instance = new EditorPresenter(view);
            presenter = instance;
            return instance;
        },
    });
    presenter?.updateSettings({
        tabSize: props.tabSize,
        useSoftTabs: props.useSoftTabs,
    });
    presenter?.updateKeybindings(props.keybindingPreset, props.keybindingOverrides);
    editorView.updateDisplayOptions({
        showLineNumbers: props.showLineNumbers,
        highlightActiveLine: props.highlightActiveLine,
        showWhitespace: props.showWhitespace,
        wordWrap: props.wordWrap,
        fontSize: props.fontSize,
        fontFamily: props.monoFont,
    });
    presenter?.onCodeChange((newCode) => {
        editorView?.setDiagnostics([]);
        emit('code-change', newCode);
    });
    presenter?.onFindRequest((mode) => {
        findOpen.value = true;
        findShowReplace.value = mode === 'replace';
    });
    setCode(props.code);
    editorView.setHighlightedLine(props.activeLine);
    editorView.setHighlightedSpan(props.activeSpan);
    editorView.setTraceCallout(props.activeCallout);
});

onBeforeUnmount(() => {
    editorView?.dispose();
    editorView = null;
    presenter = null;
});

function setCode(newCode: string) {
    if (editorView && editorView.getCode() !== newCode) {
        editorView.setCode(newCode);
        editorView.setDiagnostics([]);
    }
}

watch(() => props.code, setCode);
watch(() => props.activeLine, (line) => {
    editorView?.setHighlightedLine(line);
});
watch(() => props.activeSpan, (span) => {
    editorView?.setHighlightedSpan(span);
});
watch(() => props.activeCallout, (callout) => {
    editorView?.setTraceCallout(callout);
});
watch(() => [props.tabSize, props.useSoftTabs] as const, ([size, soft]) => {
    presenter?.updateSettings({ tabSize: size, useSoftTabs: soft });
});
watch(
    () => [
        props.showLineNumbers,
        props.highlightActiveLine,
        props.showWhitespace,
        props.wordWrap,
        props.fontSize,
        props.monoFont,
    ] as const,
    ([showLineNumbers, highlightActiveLine, showWhitespace, wordWrap, fontSize, monoFont]) => {
        editorView?.updateDisplayOptions({
            showLineNumbers,
            highlightActiveLine,
            showWhitespace,
            wordWrap,
            fontSize,
            fontFamily: monoFont,
        });
    },
);
watch(
    () => [props.keybindingPreset, props.keybindingOverrides] as const,
    ([preset, overrides]) => {
        presenter?.updateKeybindings(preset, overrides);
    },
    { deep: true },
);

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
    editorView.setDiagnostics(result.diagnostics);
    for (const entry of result.logs) {
        pushLog(entry.text, entry.level);
    }
    emit('run-complete', result.traces);
}

function onSearch(query: string) {
    if (!presenter) return;
    const status = presenter.setSearchQuery(query);
    findTotal.value = status.total;
    findActiveIndex.value = status.activeIndex;
}

function onFindNext() {
    if (!presenter) return;
    const status = presenter.findNext();
    findTotal.value = status.total;
    findActiveIndex.value = status.activeIndex;
}

function onFindPrev() {
    if (!presenter) return;
    const status = presenter.findPrevious();
    findTotal.value = status.total;
    findActiveIndex.value = status.activeIndex;
}

function onReplace(replacement: string) {
    if (!presenter) return;
    const status = presenter.replaceCurrent(replacement);
    findTotal.value = status.total;
    findActiveIndex.value = status.activeIndex;
}

function onReplaceAll(replacement: string) {
    if (!presenter) return;
    presenter.replaceAll(replacement);
    findTotal.value = 0;
    findActiveIndex.value = -1;
}

function onCloseFind() {
    findOpen.value = false;
    presenter?.clearSearch();
    findTotal.value = 0;
    findActiveIndex.value = -1;
    editorView?.focus();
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

        <EditorFindBar
            :open="findOpen"
            :show-replace="findShowReplace"
            :total-matches="findTotal"
            :active-match-index="findActiveIndex"
            @search="onSearch"
            @next="onFindNext"
            @prev="onFindPrev"
            @replace="onReplace"
            @replace-all="onReplaceAll"
            @close="onCloseFind"
        />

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
