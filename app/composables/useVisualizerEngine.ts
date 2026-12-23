import { computed, onUnmounted, ref } from 'vue';
import { Visualizer, type VisualArraySnapshot, type VisualCommand, type World } from '../lib/core/engine';
import { PlaybackController, type PlaybackState } from '../lib/core/playback/PlaybackController';
import type { YTracer } from '../lib/core/yasl/tracer/YTracers';

export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2, 4] as const;

export function useVisualizerEngine() {
    const visualizer = new Visualizer();

    const state = ref<PlaybackState>({
        currentStep: -1,
        totalSteps: 0,
        isPlaying: false,
        speed: 1,
        activeLine: null,
        hasVisuals: false,
    });

    const controller = new PlaybackController({
        resetScene() {
            visualizer.resetScene();
        },
        applyCommand(command: VisualCommand) {
            if (command.kind === 'addArray') {
                visualizer.addArray(command.name, command.values, command.activeIndices);
            } else if (command.kind === 'removeArray') {
                visualizer.removeArray(command.name);
            } else if (command.kind === 'swapArray') {
                visualizer.swapArrayElements(command.name, command.index1, command.index2, []);
            }
            if (command.highlights) {
                visualizer.setHighlights(command.highlights);
            } else if (command.kind === 'swapArray') {
                visualizer.setHighlights([{ name: command.name, activeIndices: [command.index1, command.index2] }]);
            }
        },
        applySnapshot(arrays: VisualArraySnapshot[]) {
            visualizer.applySnapshot(arrays);
        },
    });

    const unsubscribe = controller.subscribe((next) => {
        state.value = next;
    });

    const hasSteps = computed(() => state.value.totalSteps > 0);
    const hasVisuals = computed(() => state.value.hasVisuals);
    const isPlaying = computed(() => state.value.isPlaying);
    const activeLine = computed(() => state.value.activeLine);
    const currentStep = computed(() => state.value.currentStep);
    const totalSteps = computed(() => state.value.totalSteps);
    const speed = computed(() => state.value.speed);
    const stepLabel = computed(() => {
        if (state.value.totalSteps === 0) return '0 / 0';
        const shown = Math.max(0, state.value.currentStep + 1);
        return `${shown} / ${state.value.totalSteps}`;
    });
    const canStepBack = computed(() => state.value.totalSteps > 0 && state.value.currentStep > -1);
    const canStepForward = computed(() => state.value.totalSteps > 0 && state.value.currentStep < state.value.totalSteps - 1);
    const canReset = computed(() => state.value.totalSteps > 0 && state.value.currentStep > -1);

    function setScene(world: World, ctx: CanvasRenderingContext2D) {
        visualizer.setScene(world, ctx);
    }

    function loadTraces(traces: YTracer[], autoPlay = true) {
        controller.load(traces, autoPlay);
    }

    function play() {
        controller.play();
    }

    function pause() {
        controller.pause();
    }

    function resume() {
        controller.resume();
    }

    function togglePlayback() {
        if (state.value.isPlaying) {
            controller.pause();
        } else {
            controller.play();
        }
    }

    function stepForward() {
        controller.stepForward();
    }

    function stepBack() {
        controller.stepBack();
    }

    function jumpTo(stepIndex: number) {
        controller.jumpTo(stepIndex);
    }

    function reset() {
        controller.reset();
    }

    function setSpeed(nextSpeed: number) {
        controller.setSpeed(nextSpeed);
    }

    function setShowArrayIndices(show: boolean) {
        visualizer.setShowArrayIndices(show);
    }

    function setShowDebugHud(show: boolean) {
        visualizer.setShowDebugHud(show);
    }

    onUnmounted(() => {
        unsubscribe();
        controller.dispose();
    });

    return {
        hasSteps,
        hasVisuals,
        isPlaying,
        activeLine,
        currentStep,
        totalSteps,
        speed,
        stepLabel,
        canStepBack,
        canStepForward,
        canReset,
        setScene,
        loadTraces,
        play,
        pause,
        resume,
        togglePlayback,
        stepForward,
        stepBack,
        jumpTo,
        reset,
        setSpeed,
        setShowArrayIndices,
        setShowDebugHud,
    };
}
