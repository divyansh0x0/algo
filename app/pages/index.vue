<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { World } from '../lib/core/engine';
import { YASL_EXAMPLES } from '../lib/core/yasl/examples';
import type { YTracer } from '../lib/core/yasl/tracer/YTracers';
import { PLAYBACK_SPEEDS, useVisualizerEngine } from '../composables/useVisualizerEngine';
import FlatButton from '../components/ui/FlatButton.vue';
import FlatSelect from '../components/ui/FlatSelect.vue';
import FlatSlider from '../components/ui/FlatSlider.vue';
import FlatToggle from '../components/ui/FlatToggle.vue';
import FlatTooltip from '../components/ui/FlatTooltip.vue';
import SplitPane from '../components/ui/SplitPane.vue';
import LoadingState from '../components/ui/LoadingState.vue';
import VisualizerPanel from '../components/feature/visualizer/VisualizerPanel.vue';
import EditorPanel from '../components/feature/editor/EditorPanel.vue';

const DRAFT_STORAGE_KEY = 'algo-editor-draft';
const DEFAULT_PRESET_ID = 'array-swap';
const DEFAULT_EXAMPLE_CODE = YASL_EXAMPLES.find((ex) => ex.id === DEFAULT_PRESET_ID)?.code ?? '';

const presetOptions = YASL_EXAMPLES.map((ex) => ({ value: ex.id, label: ex.name }));

const isIDELoaded = ref(false);
const code = ref(DEFAULT_EXAMPLE_CODE);
let saveDraftTimer: ReturnType<typeof setTimeout> | null = null;

const activePresetId = computed(() => {
    const match = YASL_EXAMPLES.find((ex) => ex.code === code.value);
    return match ? match.id : '';
});

function readSavedDraft(): string | null {
    if (!import.meta.client || typeof localStorage === 'undefined') return null;
    try {
        const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
        return typeof saved === 'string' && saved.length > 0 ? saved : null;
    } catch {
        return null;
    }
}

function saveDraft(value: string): void {
    if (!import.meta.client || typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(DRAFT_STORAGE_KEY, value);
    } catch {
        // Storage quota or privacy mode may block writes.
    }
}

function onCodeChange(nextCode: string): void {
    code.value = nextCode;
    if (saveDraftTimer !== null) {
        clearTimeout(saveDraftTimer);
    }
    saveDraftTimer = setTimeout(() => {
        saveDraftTimer = null;
        saveDraft(nextCode);
    }, 250);
}

function selectPreset(presetId: string | number): void {
    const preset = YASL_EXAMPLES.find((ex) => ex.id === presetId);
    if (!preset) return;
    if (saveDraftTimer !== null) {
        clearTimeout(saveDraftTimer);
        saveDraftTimer = null;
    }
    playback.clear();
    code.value = preset.code;
    saveDraft(preset.code);
}

const settingsStore = useSettings();
const playback = useVisualizerEngine();

watch(
    () => settingsStore.settings.value.visualizer,
    (vis) => {
        playback.setSpeed(vis.speed);
        playback.setShowArrayIndices(vis.showArrayIndices);
        playback.setShowDebugHud(vis.showDebugHud);
    },
    { deep: true, immediate: true },
);

const seekValue = computed(() => Math.max(0, playback.currentStep.value + 1));
const seekMax = computed(() => Math.max(0, playback.totalSteps.value));
const seekTooltip = computed(() => {
    if (!playback.hasSteps.value) return 'Run code to seek steps';
    return `Seek step (${playback.stepLabel.value})`;
});

onMounted(() => {
    const saved = readSavedDraft();
    if (saved !== null) {
        code.value = saved;
    }
    isIDELoaded.value = true;
});

onBeforeUnmount(() => {
    if (saveDraftTimer !== null) {
        clearTimeout(saveDraftTimer);
        saveDraftTimer = null;
    }
});

function onInitialized(world: World, ctx: CanvasRenderingContext2D) {
    playback.setScene(world, ctx);
}

function onRun(traces: YTracer[]) {
    playback.loadTraces(traces, true);
}

const speedOptions = PLAYBACK_SPEEDS.map((s) => ({ value: s, label: `${s}x` }));

function onSpeedChange(next: string | number) {
    const nextSpeed = Number(next);
    playback.setSpeed(nextSpeed);
    settingsStore.updateVisualizer({ speed: nextSpeed });
}

function onSeek(next: number) {
    playback.jumpTo(next - 1);
}
</script>

<template>
    <div class="page-container">
        <SplitPane style="height: 100%; width: 100%;">
            <template #left>
                <VisualizerPanel :empty="!playback.hasVisuals.value" @initialized="onInitialized" />
            </template>

            <template #right>
                <LoadingState :loading="!isIDELoaded" hint="Loading...">
                    <EditorPanel
                        :code="code"
                        :active-line="playback.activeLine.value"
                        :active-span="playback.activeSpan.value"
                        :active-callout="playback.activeCallout.value"
                        :tab-size="settingsStore.settings.value.editor.tabSize"
                        :use-soft-tabs="settingsStore.settings.value.editor.useSoftTabs"
                        :mono-font="settingsStore.settings.value.editor.monoFont"
                        :font-size="settingsStore.settings.value.editor.fontSize"
                        :show-line-numbers="settingsStore.settings.value.editor.showLineNumbers"
                        :highlight-active-line="settingsStore.settings.value.editor.highlightActiveLine"
                        :show-whitespace="settingsStore.settings.value.editor.showWhitespace"
                        :word-wrap="settingsStore.settings.value.editor.wordWrap"
                        :keybinding-preset="settingsStore.settings.value.keybindings.preset"
                        :keybinding-overrides="settingsStore.settings.value.keybindings.overrides"
                        @code-change="onCodeChange"
                        @run-complete="onRun"
                    >
                        <template #playback>
                            <FlatButton
                                icon="step-back"
                                aria-label="Step back"
                                tooltip="Step back"
                                :disabled="!playback.canStepBack.value"
                                @click="playback.stepBack"
                            />
                            <FlatButton
                                :icon="playback.isPlaying.value ? 'pause' : 'play'"
                                :aria-label="playback.isPlaying.value ? 'Pause' : 'Play'"
                                :tooltip="playback.isPlaying.value ? 'Pause playback' : 'Play trace'"
                                :disabled="!playback.hasSteps.value"
                                @click="playback.togglePlayback"
                            />
                            <FlatButton
                                icon="step-forward"
                                aria-label="Step forward"
                                tooltip="Step forward"
                                :disabled="!playback.canStepForward.value"
                                @click="playback.stepForward"
                            />
                            <FlatButton
                                icon="reset"
                                aria-label="Reset playback"
                                tooltip="Reset playback"
                                :disabled="!playback.canReset.value"
                                @click="playback.reset"
                            />
                            <FlatTooltip text="Current step">
                                <span class="step-counter" aria-live="polite">
                                    {{ playback.stepLabel.value }}
                                </span>
                            </FlatTooltip>
                        </template>

                        <template #speed>
                            <FlatTooltip text="Skip detailed read/write steps and show full changes together">
                                <label class="summary-toggle">
                                    <span class="summary-toggle-label">Summary</span>
                                    <FlatToggle
                                        :model-value="playback.skipDetailedSteps.value"
                                        aria-label="Skip detailed read and write steps"
                                        :disabled="!playback.hasSteps.value"
                                        @update:model-value="playback.setSkipDetailedSteps"
                                    />
                                </label>
                            </FlatTooltip>
                            <FlatTooltip text="Playback speed">
                                <FlatSelect
                                    :model-value="playback.speed.value"
                                    :options="speedOptions"
                                    label="Playback speed"
                                    aria-label="Playback speed"
                                    mono
                                    compact
                                    :disabled="!playback.hasSteps.value"
                                    @update:model-value="onSpeedChange"
                                />
                            </FlatTooltip>
                        </template>

                        <template #extra>
                            <FlatTooltip text="Load a starter example">
                                <FlatSelect
                                    :model-value="activePresetId"
                                    :options="presetOptions"
                                    label="Presets"
                                    placeholder="Presets"
                                    aria-label="Choose code preset"
                                    compact
                                    @update:model-value="selectPreset"
                                />
                            </FlatTooltip>
                        </template>

                        <template #seek>
                            <FlatTooltip class="seek-tooltip" :text="seekTooltip" position="bottom">
                                <template #default="{ tooltipId }">
                                    <FlatSlider
                                        :model-value="seekValue"
                                        :min="0"
                                        :max="seekMax"
                                        :step="1"
                                        :disabled="!playback.hasSteps.value"
                                        :aria-describedby="tooltipId"
                                        aria-label="Seek step"
                                        @update:model-value="onSeek"
                                    />
                                </template>
                            </FlatTooltip>
                        </template>
                    </EditorPanel>
                </LoadingState>
            </template>
        </SplitPane>
    </div>
</template>

<style scoped>
.page-container {
    height: 100%;
    width: 100%;
    overflow: hidden;
    position: relative;
    background-color: var(--color-background);
}

.step-counter {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
    padding: 0 var(--spacing-xs);
    white-space: nowrap;
}

.seek-tooltip {
    width: 100%;
}

.summary-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-xs);
    cursor: pointer;
    user-select: none;
}

.summary-toggle-label {
    font-size: var(--font-size-xs);
    color: var(--color-on-surface-variant);
    white-space: nowrap;
}
</style>
