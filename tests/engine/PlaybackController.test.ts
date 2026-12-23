import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildVisualSnapshots, traceToVisualCommand } from '../../app/lib/core/engine/visualizerAdapter';
import { PlaybackController } from '../../app/lib/core/playback/PlaybackController';
import { YNativeValueWrapper } from '../../app/lib/core/yasl/natives/YNativeValueWrapper';
import { compileAndRunYasl } from '../../app/lib/core/yasl/runner';
import { TracerType, type YTracer } from '../../app/lib/core/yasl/tracer/YTracers';

describe('visualizerAdapter guards and snapshots', () => {
    it('ignores non-array declarations and unknown trace types safely', () => {
        const numberTrace: YTracer = {
            type: TracerType.DECLARE_VARIABLE,
            line: 0,
            variable_name: 'x',
            assigned_value: new YNativeValueWrapper(42),
        } as YTracer;
        const unknownTrace: YTracer = {
            type: TracerType.JUMP,
            line: 2,
        };

        expect(traceToVisualCommand(numberTrace)).toEqual({ kind: 'none' });
        expect(traceToVisualCommand(unknownTrace)).toEqual({ kind: 'none' });
    });

    it('builds independent per-step snapshots for direct backward jumps', () => {
        const result = compileAndRunYasl(`let arr = [1, 2, 3]\narr.swap(0, 1)\narr.swap(1, 2)`);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        expect(snapshots[0]?.arrays[0]?.values).toEqual([1, 2, 3]);
        expect(snapshots[0]?.arrays[0]?.activeIndices).toEqual([]);
        expect(snapshots[1]?.arrays[0]?.values).toEqual([2, 1, 3]);
        expect(snapshots[1]?.arrays[0]?.activeIndices).toEqual([0, 1]);
        expect(snapshots[2]?.arrays[0]?.values).toEqual([2, 3, 1]);
        expect(snapshots[2]?.arrays[0]?.activeIndices).toEqual([1, 2]);
    });
});

describe('PlaybackController', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('supports play, pause, resume, stepForward, stepBack, jumpTo, reset, and speed', () => {
        vi.useFakeTimers();
        const sink = {
            resetScene: vi.fn(),
            applyCommand: vi.fn(),
            applySnapshot: vi.fn(),
        };

        const result = compileAndRunYasl(`let arr = [1, 2, 3]\narr.swap(0, 1)\narr.swap(1, 2)`);
        const controller = new PlaybackController(sink);

        controller.load(result.traces, false);
        expect(controller.getState().currentStep).toBe(0);
        expect(controller.getState().totalSteps).toBe(3);
        expect(controller.getState().hasVisuals).toBe(true);
        expect(sink.applyCommand).toHaveBeenCalledTimes(1);

        controller.stepForward();
        expect(controller.getState().currentStep).toBe(1);
        expect(controller.getState().activeLine).toBe(1);

        controller.stepBack();
        expect(controller.getState().currentStep).toBe(0);
        expect(sink.applySnapshot).toHaveBeenCalledWith([
            { name: 'arr', values: [1, 2, 3], activeIndices: [] },
        ]);

        controller.jumpTo(2);
        expect(controller.getState().currentStep).toBe(2);
        expect(sink.applySnapshot).toHaveBeenLastCalledWith([
            { name: 'arr', values: [2, 3, 1], activeIndices: [1, 2] },
        ]);

        controller.reset();
        expect(controller.getState().currentStep).toBe(-1);
        expect(controller.getState().hasVisuals).toBe(false);

        controller.setSpeed(2);
        expect(controller.getState().speed).toBe(2);

        controller.play();
        expect(controller.getState().isPlaying).toBe(true);
        vi.advanceTimersByTime(500);
        expect(controller.getState().currentStep).toBe(1);

        controller.pause();
        expect(controller.getState().isPlaying).toBe(false);
        vi.advanceTimersByTime(1000);
        expect(controller.getState().currentStep).toBe(1);

        controller.resume();
        expect(controller.getState().isPlaying).toBe(true);
        vi.advanceTimersByTime(500);
        expect(controller.getState().currentStep).toBe(2);
        expect(controller.getState().isPlaying).toBe(false);

        controller.dispose();
    });
});
