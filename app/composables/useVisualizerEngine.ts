import { computed, onUnmounted, ref } from 'vue';
import {
    SWAP_STEP_OFFSET_MS,
    Visualizer,
    type FunctionCalloutSpec,
    type VisualCommand,
    type VisualMemoryVar,
    type World,
} from '../lib/core/engine';
import { PlaybackController, type PlaybackState } from '../lib/core/playback/PlaybackController';
import type { YTracer } from '../lib/core/yasl/tracer/YTracers';

export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2, 4] as const;

export function useVisualizerEngine() {
    const visualizer = new Visualizer();
    const calloutOverride = ref<FunctionCalloutSpec | null>(null);
    let calloutTimers: ReturnType<typeof setTimeout>[] = [];

    function clearCalloutTimers() {
        for (const timer of calloutTimers) {
            clearTimeout(timer);
        }
        calloutTimers = [];
        calloutOverride.value = null;
    }

    function scheduleCalloutSteps(spec: FunctionCalloutSpec, baseDelayMs: number) {
        for (let step = 1; step < spec.lines.length; step++) {
            const timer = setTimeout(() => {
                calloutOverride.value = {
                    title: spec.title,
                    lines: [...spec.lines],
                    activeLineOffset: step,
                };
            }, baseDelayMs + step * SWAP_STEP_OFFSET_MS);
            calloutTimers.push(timer);
        }
    }

    const state = ref<PlaybackState>({
        currentStep: -1,
        totalSteps: 0,
        isPlaying: false,
        speed: 1,
        skipDetailedSteps: false,
        activeLine: null,
        activeSpan: null,
        activeCallout: null,
        hasVisuals: false,
    });

    const controller = new PlaybackController({
        resetScene() {
            clearCalloutTimers();
            visualizer.resetScene();
        },
        applyCommand(command: VisualCommand, meta) {
            clearCalloutTimers();
            visualizer.clearTransientDecorations();
            let focusDelay = 0;

            switch (command.kind) {
                case 'setVar': {
                    focusDelay = visualizer.setVariable(
                        command.name,
                        command.value,
                        command.isScalar,
                        command.scopeDepth,
                        command.activePaths,
                        { focusCamera: true },
                    );
                    if (command.indexLink) {
                        visualizer.showIndexLinks(command.indexLink, focusDelay);
                    }
                    break;
                }
                case 'removeVar':
                    visualizer.removeVariable(command.name);
                    break;
                case 'slideVar': {
                    focusDelay = visualizer.focusOnTargets([{ name: command.name, path: [] }]);
                    visualizer.animateCounterSlide(command.name, command.fromValue, command.toValue, focusDelay);
                    break;
                }
                case 'copyValue': {
                    focusDelay = visualizer.focusOnTargets([command.from, command.to]);
                    visualizer.animateCopy(command.from, command.to, command.value, {
                        delayMs: focusDelay,
                        writeDestination: command.writeDestination,
                        restoreDestinationValue: command.restoreDestinationValue,
                    });
                    break;
                }
                case 'swapArray': {
                    focusDelay = visualizer.focusOnTargets([
                        { name: command.name, path: [command.index1] },
                        { name: command.name, path: [command.index2] },
                    ]);
                    visualizer.swapArrayElements(
                        command.name,
                        command.index1,
                        command.index2,
                        [],
                        { useTempBox: command.useTempBox, delayMs: focusDelay },
                    );
                    if (!meta?.isReverse && command.useTempBox && meta?.fnCallout?.spec && meta.fnCallout.spec.lines.length > 1) {
                        scheduleCalloutSteps(meta.fnCallout.spec, focusDelay);
                    }
                    break;
                }
                case 'setGraph': {
                    focusDelay = visualizer.setGraph(command.name, command.snapshot, {
                        activeNode: command.activeNode,
                        activeEdge: command.activeEdge,
                        operationLabel: command.operationLabel,
                        focusCamera: true,
                    });
                    break;
                }
                case 'traverseGraph': {
                    focusDelay = visualizer.animateGraphTraverse(
                        command.name,
                        command.from,
                        command.to,
                        command.operation,
                        command.snapshot,
                        { focusCamera: true },
                    );
                    break;
                }
                case 'untraverseGraph': {
                    visualizer.animateGraphUntraverse(
                        command.name,
                        command.from,
                        command.to,
                        command.snapshot,
                    );
                    break;
                }
                case 'batch': {
                    for (const sub of command.commands) {
                        switch (sub.kind) {
                            case 'setVar':
                                visualizer.setVariable(
                                    sub.name,
                                    sub.value,
                                    sub.isScalar,
                                    sub.scopeDepth,
                                    sub.activePaths,
                                    { focusCamera: false },
                                );
                                break;
                            case 'removeVar':
                                visualizer.removeVariable(sub.name);
                                break;
                            case 'slideVar':
                                visualizer.animateCounterSlide(sub.name, sub.fromValue, sub.toValue, 0);
                                break;
                            case 'copyValue':
                                visualizer.animateCopy(sub.from, sub.to, sub.value, {
                                    delayMs: 0,
                                    writeDestination: sub.writeDestination,
                                    restoreDestinationValue: sub.restoreDestinationValue,
                                });
                                break;
                            case 'swapArray':
                                visualizer.swapArrayElements(sub.name, sub.index1, sub.index2, [], {
                                    useTempBox: sub.useTempBox,
                                    delayMs: 0,
                                });
                                break;
                            case 'setGraph':
                                visualizer.setGraph(sub.name, sub.snapshot, {
                                    activeNode: sub.activeNode,
                                    activeEdge: sub.activeEdge,
                                    operationLabel: sub.operationLabel,
                                    focusCamera: false,
                                });
                                break;
                            case 'traverseGraph':
                                visualizer.animateGraphTraverse(
                                    sub.name,
                                    sub.from,
                                    sub.to,
                                    sub.operation,
                                    sub.snapshot,
                                    { focusCamera: false },
                                );
                                break;
                            case 'untraverseGraph':
                                visualizer.animateGraphUntraverse(
                                    sub.name,
                                    sub.from,
                                    sub.to,
                                    sub.snapshot,
                                );
                                break;
                        }
                    }
                    for (const link of command.indexLinks ?? []) {
                        visualizer.showIndexLinks(link, 0, false);
                    }
                    break;
                }
                case 'highlight': {
                    if (command.indexLink) {
                        const targets = [
                            { name: command.indexLink.arrayName, path: [command.indexLink.index] },
                            ...(command.indexLink.indexVars ?? []).map(v => ({ name: v, path: [] })),
                        ];
                        focusDelay = visualizer.focusOnTargets(targets);
                        visualizer.showIndexLinks(command.indexLink, focusDelay);
                    }
                    break;
                }
                case 'none':
                    break;
            }

            if (command.highlights) {
                visualizer.setHighlights(command.highlights);
            }
            if (meta?.description) {
                visualizer.setOperationStatus(meta.description, focusDelay);
            }
        },
        applySnapshot(vars: VisualMemoryVar[], meta) {
            clearCalloutTimers();
            visualizer.applySnapshot(vars);
            if (meta?.description) {
                visualizer.setOperationStatus(meta.description, 0);
            }
        },
    });

    const unsubscribe = controller.subscribe((next) => {
        state.value = next;
    });

    const hasSteps = computed(() => state.value.totalSteps > 0);
    const hasVisuals = computed(() => state.value.hasVisuals);
    const isPlaying = computed(() => state.value.isPlaying);
    const activeLine = computed(() => state.value.activeLine);
    const activeSpan = computed(() => state.value.activeSpan);
    const activeCallout = computed(() => calloutOverride.value ?? state.value.activeCallout);
    const currentStep = computed(() => state.value.currentStep);
    const totalSteps = computed(() => state.value.totalSteps);
    const speed = computed(() => state.value.speed);
    const skipDetailedSteps = computed(() => state.value.skipDetailedSteps);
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

    function clear() {
        controller.clear();
        visualizer.resetCamera();
    }

    function setSpeed(nextSpeed: number) {
        controller.setSpeed(nextSpeed);
    }

    function setSkipDetailedSteps(enabled: boolean) {
        controller.setSkipDetailedSteps(enabled);
    }

    function toggleSkipDetailedSteps() {
        controller.setSkipDetailedSteps(!state.value.skipDetailedSteps);
    }

    function setShowArrayIndices(show: boolean) {
        visualizer.setShowArrayIndices(show);
    }

    function setShowDebugHud(show: boolean) {
        visualizer.setShowDebugHud(show);
    }

    onUnmounted(() => {
        clearCalloutTimers();
        unsubscribe();
        controller.dispose();
    });

    return {
        hasSteps,
        hasVisuals,
        isPlaying,
        activeLine,
        activeSpan,
        activeCallout,
        currentStep,
        totalSteps,
        speed,
        skipDetailedSteps,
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
        clear,
        setSpeed,
        setSkipDetailedSteps,
        toggleSkipDetailedSteps,
        setShowArrayIndices,
        setShowDebugHud,
    };
}
