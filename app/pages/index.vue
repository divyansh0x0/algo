<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import type { World } from '../lib/core/engine';
import type { YTracer } from '../lib/core/yasl/tracer/YTracers';
import { PLAYBACK_SPEEDS, useVisualizerEngine } from '../composables/useVisualizerEngine';
import FlatButton from '../components/ui/FlatButton.vue';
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
                        <template v-if="playback.hasSteps.value" #playback>
                            <FlatButton
                                icon="step-back"
                                title="Step back"
                                aria-label="Step back"
                                :disabled="!playback.canStepBack.value"
                                @click="playback.stepBack"
                            />
                            <FlatButton
                                :icon="playback.isPlaying.value ? 'pause' : 'play'"
                                :title="playback.isPlaying.value ? 'Pause' : 'Play'"
                                :aria-label="playback.isPlaying.value ? 'Pause' : 'Play'"
                                @click="playback.togglePlayback"
                            />
                            <FlatButton
                                icon="step-forward"
                                title="Step forward"
                                aria-label="Step forward"
                                :disabled="!playback.canStepForward.value"
                                @click="playback.stepForward"
                            />
                            <FlatButton
                                icon="reset"
                                title="Reset playback"
                                aria-label="Reset playback"
                                @click="playback.reset"
                            />
                            <span class="step-counter" aria-live="polite">
                                {{ playback.stepLabel.value }}
                            </span>
                        </template>

                        <template v-if="playback.hasSteps.value" #speed>
                            <label class="speed-control" aria-label="Playback speed">
                                <select
                                    class="speed-select"
                                    :value="playback.speed.value"
                                    @change="onSpeedChange"
                                >
                                    <option v-for="s in PLAYBACK_SPEEDS" :key="s" :value="s">
                                        {{ s }}x
                                    </option>
                                </select>
                            </label>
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
</style>
