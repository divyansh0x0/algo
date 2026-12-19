<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { EditorView } from '../../../lib/core/editor/view/EditorView';
import type { YTracer } from '../../../lib/core/yasl/tracer/YTracers';
import { YLexer, YParser, YTokenType } from '../../../lib/core/yasl';
import type { LexerError } from '../../../lib/core/yasl/parser/YLexer';
import { TracerVisitor } from '../../../lib/core/yasl/visitors/TracerVisitor';
import SplitPane from '../../ui/SplitPane.vue';
import EditorToolbar from './EditorToolbar.vue';
import EditorConsole, { type ConsoleLogEntry } from './EditorConsole.vue';

const props = defineProps({
    onRunComplete: {
        type: Function as PropType<(traces: YTracer[]) => void>,
        required: false,
        default: null,
    },
    code: {
        type: String,
        required: false,
        default: '// Write your code here',
    },
});

const editorEl = ref<HTMLDivElement | null>(null);
const consoleLogs = ref<ConsoleLogEntry[]>([]);
let editorView: EditorView | null = null;

onMounted(() => {
    if (!editorEl.value) return;
    editorView = new EditorView(editorEl.value);
    setCode(props.code);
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

    if (code.trim() === '') {
        props.onRunComplete?.([]);
        return;
    }

    const lexer = new YLexer(code);
    const tokens = lexer.getTokens();
    const lexerErrors = tokens.filter(token => token.type === YTokenType.ERROR);
    for (const token of lexerErrors) {
        const err = token.literal as LexerError | null;
        if (err && typeof err === 'object') {
            pushLog(`Line ${err.line + 1}:${err.column + 1} — ${err.message}`, 'error');
        } else {
            pushLog(`Invalid token '${token.lexeme}'`, 'error');
        }
    }

    const parser = new YParser(tokens, lexer.getLineMap());
    const parsingErrors = parser.getErrors();
    for (const error of parsingErrors) {
        pushLog(`Line ${error.start_line + 1}:${error.start_col + 1} — ${error.message}`, 'error');
    }
    if (lexerErrors.length > 0 || parsingErrors.length > 0) {
        props.onRunComplete?.([]);
        return;
    }

    const visitor = new TracerVisitor(lexer.getLineMap());
    const statements = parser.getProgram().getStatements();
    const traces: YTracer[] = [];
    visitor.addTraceListener((trace) => traces.push(trace));
    visitor.setStdOut((outputStr) => {
        pushLog(outputStr, 'info');
    });

    try {
        for (const statement of statements) {
            statement.accept(visitor);
        }
    } catch (error) {
        pushLog(error instanceof Error ? error.message : String(error), 'error');
    }

    props.onRunComplete?.(traces);
}
</script>

<template>
    <div class="editor-panel">
        <EditorToolbar @run="runCode" />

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
