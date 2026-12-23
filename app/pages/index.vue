<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import type { World } from '../lib/core/engine';
import type { YTracer } from '../lib/core/yasl/tracer/YTracers';
import { PLAYBACK_SPEEDS, useVisualizerEngine } from '../composables/useVisualizerEngine';
import FlatButton from '../components/ui/FlatButton.vue';
import FlatTooltip from '../components/ui/FlatTooltip.vue';
import SplitPane from '../components/ui/SplitPane.vue';
import LoadingState from '../components/ui/LoadingState.vue';
import VisualizerPanel from '../components/feature/visualizer/VisualizerPanel.vue';
import EditorPanel from '../components/feature/editor/EditorPanel.vue';

const isIDELoaded = ref(false);
const code = `let x = [1, 2, 3]
x.swap(0, 1)
x.swap(1, 2)
x.swap(0, 1)`;

const playback = useVisualizerEngine();

const seekValue = computed(() => Math.max(0, playback.currentStep.value + 1));
const seekMax = computed(() => Math.max(0, playback.totalSteps.value));
const seekProgress = computed(() => {
    if (seekMax.value === 0) return '0%';
    return `${(seekValue.value / seekMax.value) * 100}%`;
});
const seekTooltip = computed(() => {
    if (!playback.hasSteps.value) return 'Run code to seek steps';
    return `Seek step (${playback.stepLabel.value})`;
});

onMounted(() => {
    isIDELoaded.value = true;
});

function onInitialized(world: World, ctx: CanvasRenderingContext2D) {
    playback.setScene(world, ctx);
}

function onRun(traces: YTracer[]) {
    playback.loadTraces(traces, true);
}

function onSpeedChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    playback.setSpeed(Number(target.value));
}

function onSeek(event: Event) {
    const target = event.target as HTMLInputElement;
    playback.jumpTo(Number(target.value) - 1);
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
                            <FlatTooltip text="Playback speed">
                                <label class="speed-control" aria-label="Playback speed">
                                    <select
                                        class="speed-select"
                                        :value="playback.speed.value"
                                        :disabled="!playback.hasSteps.value"
                                        @change="onSpeedChange"
                                    >
                                        <option v-for="s in PLAYBACK_SPEEDS" :key="s" :value="s">
                                            {{ s }}x
                                        </option>
                                    </select>
                                </label>
                            </FlatTooltip>
                        </template>

                        <template #seek>
                            <FlatTooltip class="seek-tooltip" :text="seekTooltip" position="bottom">
                                <template #default="{ tooltipId }">
                                    <input
                                        class="seek-bar"
                                        type="range"
                                        min="0"
                                        :max="seekMax"
                                        :value="seekValue"
                                        :disabled="!playback.hasSteps.value"
                                        :aria-describedby="tooltipId"
                                        aria-label="Seek step"
                                        :style="{ '--seek-progress': seekProgress }"
                                        @input="onSeek"
                                    >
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
    font-size: 0.8rem;
    color: var(--color-on-surface-variant);
    padding: 0 var(--spacing-xs);
    white-space: nowrap;
}

.speed-control {
    display: inline-flex;
    align-items: center;
}

.speed-select {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    background-color: var(--color-background);
    color: var(--color-on-background);
    padding: 4px 6px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
}

.speed-select:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.seek-tooltip {
    width: 100%;
}

.seek-bar {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 4px;
    border-radius: 2px;
    border: none;
    background: linear-gradient(
        to right,
        var(--accent) 0%,
        var(--accent) var(--seek-progress, 0%),
        var(--color-surface-active, rgba(128, 128, 128, 0.25)) var(--seek-progress, 0%),
        var(--color-surface-active, rgba(128, 128, 128, 0.25)) 100%
    );
    cursor: pointer;
}

.seek-bar:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
}

.seek-bar::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: none;
    background-color: var(--accent);
    cursor: pointer;
}

.seek-bar::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: none;
    background-color: var(--accent);
    cursor: pointer;
}

.seek-bar:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.seek-bar:disabled::-webkit-slider-thumb {
    cursor: not-allowed;
}

.seek-bar:disabled::-moz-range-thumb {
    cursor: not-allowed;
}
</style>
