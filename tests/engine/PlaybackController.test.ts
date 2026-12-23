import { afterEach, describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { buildVisualSnapshots, traceToVisualCommand, type VisualCommand } from '../../app/lib/core/engine/visualizerAdapter';
import { ECBorderColor, ECMoveTo, ECPosition, ECText } from '../../app/lib/core/engine/world/components';
import { ESMoveTo, ESStackLayout } from '../../app/lib/core/engine/world/systems';
import { World } from '../../app/lib/core/engine/world/World';
import { PlaybackController } from '../../app/lib/core/playback/PlaybackController';
import { YNativeValueWrapper } from '../../app/lib/core/yasl/natives/YNativeValueWrapper';
import { compileAndRunYasl } from '../../app/lib/core/yasl/runner';
import { TracerType, type YTracer } from '../../app/lib/core/yasl/tracer/YTracers';

function createMockCtx(): CanvasRenderingContext2D {
    const canvas = {
        width: 800,
        height: 600,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    };
    return {
        canvas,
        save: vi.fn(),
        restore: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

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

    it('builds independent per-step snapshots and inverse reverse commands', () => {
        const result = compileAndRunYasl(`let arr = [1, 2, 3]\narr.swap(0, 1)\narr.swap(1, 2)`);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        expect(snapshots[0]?.arrays[0]?.values).toEqual([1, 2, 3]);
        expect(snapshots[0]?.reverseCommand).toEqual({
            kind: 'removeArray',
            name: 'arr',
            highlights: [],
        });

        expect(snapshots[1]?.arrays[0]?.values).toEqual([2, 1, 3]);
        expect(snapshots[1]?.arrays[0]?.activeIndices).toEqual([0, 1]);
        expect(snapshots[1]?.reverseCommand).toEqual({
            kind: 'swapArray',
            name: 'arr',
            index1: 0,
            index2: 1,
            highlights: [],
        });

        expect(snapshots[2]?.arrays[0]?.values).toEqual([2, 3, 1]);
        expect(snapshots[2]?.arrays[0]?.activeIndices).toEqual([1, 2]);
        expect(snapshots[2]?.reverseCommand).toEqual({
            kind: 'swapArray',
            name: 'arr',
            index1: 1,
            index2: 2,
            highlights: [{ name: 'arr', activeIndices: [0, 1] }],
        });
    });

    it('reverses swaps using ECS layout and ECMoveTo animation without respawning entities', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        const applyCommand = (command: VisualCommand) => {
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
        };

        const controller = new PlaybackController({
            resetScene: () => visualizer.resetScene(),
            applyCommand,
            applySnapshot: arrays => visualizer.applySnapshot(arrays),
        });

        const result = compileAndRunYasl(`let arr = [10, 20]\narr.swap(0, 1)`);
        controller.load(result.traces, false);

        const entity10 = world.getEntities().find(e => world.getComponent(e, ECText)?.text === '10')!;
        const startX10 = world.getComponent(entity10, ECPosition)!.x;
        const layoutSystem = new ESStackLayout();
        const moveSystem = new ESMoveTo();

        controller.stepForward();
        layoutSystem.update(0, world);
        expect(world.getComponent(entity10, ECMoveTo)).toBeDefined();
        moveSystem.update(250, world);
        const swappedX10 = world.getComponent(entity10, ECPosition)!.x;
        expect(swappedX10).toBeGreaterThan(startX10);
        expect(world.getEntities().filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary').length).toBe(2);

        // Reverse step must reuse the same ECS entity and animate back with ECMoveTo.
        controller.stepBack();
        layoutSystem.update(0, world);
        expect(world.getComponent(entity10, ECMoveTo)).toBeDefined();
        expect(world.getComponent(entity10, ECMoveTo)!.finalPos.x).toBeCloseTo(startX10, 5);
        moveSystem.update(250, world);
        expect(world.getComponent(entity10, ECPosition)!.x).toBeCloseTo(startX10, 5);
        expect(world.getEntities().filter(e => world.getComponent(e, ECBorderColor)?.themeKey === 'primary').length).toBe(0);

        controller.dispose();
    });
});

describe('PlaybackController', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('supports play, pause, resume, animated stepBack, jumpTo, reset, and speed', () => {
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

        // Stepping back 1 uses the inverse reverseCommand instead of applySnapshot.
        controller.stepBack();
        expect(controller.getState().currentStep).toBe(0);
        expect(sink.applyCommand).toHaveBeenLastCalledWith({
            kind: 'swapArray',
            name: 'arr',
            index1: 0,
            index2: 1,
            highlights: [],
        });
        expect(sink.applySnapshot).not.toHaveBeenCalled();

        // Jumping more than 1 step applies the snapshot directly.
        controller.jumpTo(2);
        expect(controller.getState().currentStep).toBe(2);
        expect(sink.applySnapshot).toHaveBeenLastCalledWith([
            { name: 'arr', values: [2, 3, 1], activeIndices: [1, 2] },
        ]);

        // Adjacent jump backward uses the inverse reverseCommand.
        controller.jumpTo(1);
        expect(controller.getState().currentStep).toBe(1);
        expect(sink.applyCommand).toHaveBeenLastCalledWith({
            kind: 'swapArray',
            name: 'arr',
            index1: 1,
            index2: 2,
            highlights: [{ name: 'arr', activeIndices: [0, 1] }],
        });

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
