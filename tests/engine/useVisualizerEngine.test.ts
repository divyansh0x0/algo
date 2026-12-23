import { afterEach, describe, expect, it, vi } from 'vitest';
import { useVisualizerEngine } from '../../app/composables/useVisualizerEngine';
import { SWAP_STEP_OFFSET_MS } from '../../app/lib/core/engine';
import { compileAndRunYasl } from '../../app/lib/core/yasl/runner';

describe('useVisualizerEngine swap callout steps', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('advances activeLineOffset across swap modal lines in sync with animation steps', () => {
        vi.useFakeTimers();
        const result = compileAndRunYasl(`
            let arr = [4, 2]
            arr.swap(0, 1)
        `);
        expect(result.hasErrors).toBe(false);

        const engine = useVisualizerEngine();
        engine.loadTraces(result.traces, false);
        engine.stepForward();

        expect(engine.activeCallout.value?.title).toBe('fn swap(arr, 0, 1)');
        expect(engine.activeCallout.value?.activeLineOffset).toBe(0);

        vi.advanceTimersByTime(SWAP_STEP_OFFSET_MS);
        expect(engine.activeCallout.value?.activeLineOffset).toBe(1);

        vi.advanceTimersByTime(SWAP_STEP_OFFSET_MS);
        expect(engine.activeCallout.value?.activeLineOffset).toBe(2);

        engine.reset();
        expect(engine.activeCallout.value).toBeNull();
    });

    it('cancels pending swap callout step timers on stepBack and reset', () => {
        vi.useFakeTimers();
        const result = compileAndRunYasl(`
            let arr = [4, 2]
            arr.swap(0, 1)
        `);
        expect(result.hasErrors).toBe(false);

        const engine = useVisualizerEngine();
        engine.loadTraces(result.traces, false);
        engine.stepForward();
        expect(engine.activeCallout.value?.activeLineOffset).toBe(0);

        engine.stepBack();
        vi.advanceTimersByTime(SWAP_STEP_OFFSET_MS * 3);
        expect(engine.activeCallout.value).toBeNull();
    });

    it('clears snapshots, callout timers, active highlights, and playback state on clear()', () => {
        vi.useFakeTimers();
        const result = compileAndRunYasl(`
            let arr = [4, 2]
            arr.swap(0, 1)
        `);
        expect(result.hasErrors).toBe(false);

        const engine = useVisualizerEngine();
        engine.loadTraces(result.traces, true);
        engine.stepForward();
        expect(engine.totalSteps.value).toBeGreaterThan(0);
        expect(engine.activeCallout.value?.activeLineOffset).toBe(0);

        engine.clear();
        expect(engine.currentStep.value).toBe(-1);
        expect(engine.totalSteps.value).toBe(0);
        expect(engine.hasSteps.value).toBe(false);
        expect(engine.hasVisuals.value).toBe(false);
        expect(engine.isPlaying.value).toBe(false);
        expect(engine.activeLine.value).toBeNull();
        expect(engine.activeSpan.value).toBeNull();
        expect(engine.activeCallout.value).toBeNull();
        expect(engine.stepLabel.value).toBe('0 / 0');

        vi.advanceTimersByTime(SWAP_STEP_OFFSET_MS * 3);
        expect(engine.activeCallout.value).toBeNull();
    });
});
