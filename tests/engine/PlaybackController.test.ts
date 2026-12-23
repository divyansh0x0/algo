import { afterEach, describe, expect, it, vi } from 'vitest';
import { Visualizer } from '../../app/lib/core/engine/visualizer';
import { buildVisualSnapshots, traceToVisualCommand, type VisualCommand } from '../../app/lib/core/engine/visualizerAdapter';
import { ECGhostFlight } from '../../app/lib/core/engine/world/components';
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
        bezierCurveTo: vi.fn(),
        roundRect: vi.fn(),
        clip: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        closePath: vi.fn(),
        setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

describe('visualizerAdapter memory space commands and snapshots', () => {
    it('maps scalar declarations to setVar and ignores unknown trace types safely', () => {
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

        expect(traceToVisualCommand(numberTrace)).toEqual({
            kind: 'setVar',
            name: 'x',
            value: 42,
            isScalar: true,
            scopeDepth: 0,
        });
        expect(traceToVisualCommand(unknownTrace)).toEqual({ kind: 'none' });
    });

    it('builds independent per-step snapshots and inverse commands for arrays, increments, reads, and swaps', () => {
        const result = compileAndRunYasl(`let arr = [1, 2, 3]\nlet j = 0\nlet val = arr[j]\nj += 2\narr.swap(0, 1)`);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        expect(snapshots.length).toBeGreaterThanOrEqual(5);

        const arrDecl = snapshots.find(s => s.command.kind === 'setVar' && s.command.name === 'arr')!;
        expect(arrDecl.reverseCommand.kind).toBe('removeVar');

        const readSnap = snapshots.find(s => s.command.kind === 'highlight')!;
        expect(readSnap.command).toMatchObject({
            kind: 'highlight',
            indexLink: { arrayName: 'arr', index: 0, indexVar: 'j' },
        });

        const slideSnap = snapshots.find(s => s.command.kind === 'slideVar')!;
        expect(slideSnap.command).toMatchObject({ kind: 'slideVar', name: 'j', fromValue: 0, toValue: 2 });
        expect(slideSnap.reverseCommand).toMatchObject({ kind: 'slideVar', name: 'j', fromValue: 2, toValue: 0 });

        const swapSnap = snapshots.find(s => s.command.kind === 'swapArray')!;
        expect(swapSnap.command).toMatchObject({ kind: 'swapArray', name: 'arr', index1: 0, index2: 1, useTempBox: true });
        expect(swapSnap.reverseCommand).toMatchObject({ kind: 'swapArray', name: 'arr', index1: 1, index2: 0, useTempBox: true });
    });

    it('reverses copyValue without overwriting the source variable', () => {
        const result = compileAndRunYasl(`let arr = [5, 9]\nlet x = 0\nx = arr[1]`);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        const copySnap = snapshots.find(s => s.command.kind === 'copyValue' && s.command.to.name === 'x')!;
        expect(copySnap.command).toMatchObject({
            kind: 'copyValue',
            from: { name: 'arr', path: [1] },
            to: { name: 'x', path: [] },
            value: 9,
            writeDestination: true,
        });
        expect(copySnap.reverseCommand).toMatchObject({
            kind: 'copyValue',
            from: { name: 'x', path: [] },
            to: { name: 'arr', path: [1] },
            value: 9,
            writeDestination: false,
            restoreDestinationValue: 0,
        });
        expect(copySnap.span).toBeDefined();
    });

    it('plays and reverses swaps using a temporary box and flying copy ghosts', () => {
        const world = new World();
        const visualizer = new Visualizer();
        visualizer.setScene(world, createMockCtx());

        const applyCommand = (command: VisualCommand) => {
            visualizer.clearTransientDecorations();
            if (command.kind === 'setVar') {
                visualizer.setVariable(command.name, command.value, command.isScalar, command.scopeDepth, command.activePaths);
            } else if (command.kind === 'removeVar') {
                visualizer.removeVariable(command.name);
            } else if (command.kind === 'swapArray') {
                visualizer.swapArrayElements(command.name, command.index1, command.index2, [], { useTempBox: command.useTempBox });
            } else if (command.kind === 'slideVar') {
                visualizer.animateCounterSlide(command.name, command.fromValue, command.toValue);
            } else if (command.kind === 'copyValue') {
                visualizer.animateCopy(command.from, command.to, command.value);
            } else if (command.kind === 'highlight' && command.indexLink) {
                visualizer.showIndexLinks(command.indexLink);
            }
            if (command.highlights) {
                visualizer.setHighlights(command.highlights);
            }
        };

        const controller = new PlaybackController({
            resetScene: () => visualizer.resetScene(),
            applyCommand,
            applySnapshot: vars => visualizer.applySnapshot(vars),
        });

        const result = compileAndRunYasl(`let arr = [10, 20]\narr.swap(0, 1)`);
        controller.load(result.traces, false);
        expect(controller.getState().totalSteps).toBe(2);

        controller.stepForward();
        expect(visualizer.getVariableNames()).toContain('tmp');
        expect(world.getEntities().filter(e => world.entityHas(e, ECGhostFlight)).length).toBe(3);

        controller.stepBack();
        expect(visualizer.getVariableNames()).toContain('tmp');
        expect(controller.getState().currentStep).toBe(0);

        controller.dispose();
    });

    it('groups detailed read/write steps into batch commands when skipDetailedSteps is enabled', () => {
        const sink = {
            resetScene: vi.fn(),
            applyCommand: vi.fn(),
            applySnapshot: vi.fn(),
        };
        const result = compileAndRunYasl(`
            let arr = [5, 2, 8]
            let i = 0
            let v = arr[i]
            arr[i + 1] = arr[i]
        `);
        expect(result.hasErrors).toBe(false);

        const controller = new PlaybackController(sink);
        controller.load(result.traces, false);
        const detailedCount = controller.getState().totalSteps;

        controller.setSkipDetailedSteps(true);
        const summaryCount = controller.getState().totalSteps;
        expect(summaryCount).toBeLessThan(detailedCount);
        expect(controller.getState().skipDetailedSteps).toBe(true);

        const lastSnap = controller.getSnapshot(summaryCount - 1);
        expect(lastSnap?.command.kind).toBe('batch');
        if (lastSnap?.command.kind === 'batch') {
            expect(lastSnap.command.indexLinks?.length).toBeGreaterThanOrEqual(1);
            expect(lastSnap.command.highlights?.length).toBeGreaterThanOrEqual(1);
        }

        controller.jumpTo(summaryCount - 1);
        controller.stepBack();
        expect(sink.applySnapshot).toHaveBeenCalled();

        controller.setSkipDetailedSteps(false);
        expect(controller.getState().totalSteps).toBe(detailedCount);
        controller.dispose();
    });

    it('keeps named variables persistent across block exits', () => {
        const result = compileAndRunYasl(`
            let name = "Algo"
            for (let i = 0; i < 2; i++) {
                let inner = i
            }
            print(name)
        `);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        const last = snapshots[snapshots.length - 1]!;
        expect(last.vars.map(v => v.name)).toContain('name');
        expect(last.vars.map(v => v.name)).toContain('i');
        expect(last.vars.map(v => v.name)).toContain('inner');
    });

    it('emits function callout metadata and runs user function steps faster', () => {
        vi.useFakeTimers();
        const result = compileAndRunYasl(`
            let arr = [5, 2]
            fn mySwap(a, i, j) {
                let tmp = a[i]
                a[i] = a[j]
                a[j] = tmp
            }
            mySwap(arr, 0, 1)
        `);
        expect(result.hasErrors).toBe(false);

        const snapshots = buildVisualSnapshots(result.traces);
        const insideFn = snapshots.find(s => s.inFunction);
        expect(insideFn).toBeDefined();
        expect(insideFn!.fnCallout?.spec.title).toBe('fn mySwap(a, i, j)');
        expect(insideFn!.fnCallout?.spec.lines.length).toBeGreaterThan(1);
        expect(insideFn!.description).toContain('mySwap():');

        const sink = {
            resetScene: vi.fn(),
            applyCommand: vi.fn(),
            applySnapshot: vi.fn(),
        };
        const controller = new PlaybackController(sink);
        controller.load(result.traces, false);

        // Jump right onto the first step inside mySwap, then verify faster 450ms playback interval.
        const fnIdx = snapshots.findIndex(s => s.inFunction);
        controller.jumpTo(fnIdx);
        controller.resume();
        vi.advanceTimersByTime(460);
        expect(controller.getState().currentStep).toBe(fnIdx + 1);
        controller.dispose();
    });
});

describe('PlaybackController', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('supports play, pause, resume, stepBack, jumpTo, reset, and speed', () => {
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

        controller.stepForward();
        expect(controller.getState().currentStep).toBe(1);

        controller.stepBack();
        expect(controller.getState().currentStep).toBe(0);
        expect(sink.applyCommand).toHaveBeenLastCalledWith(
            expect.objectContaining({
                kind: 'swapArray',
                name: 'arr',
                index1: 1,
                index2: 0,
            }),
            expect.objectContaining({ description: expect.any(String) }),
        );
        expect(sink.applySnapshot).not.toHaveBeenCalled();

        controller.jumpTo(2);
        expect(controller.getState().currentStep).toBe(2);
        expect(sink.applySnapshot).toHaveBeenCalledTimes(1);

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

        controller.resume();
        expect(controller.getState().isPlaying).toBe(true);
        // swapArray steps hold longer (2200ms / speed 2 = 1100ms) so all 3 copy flights finish cleanly.
        vi.advanceTimersByTime(1100);
        expect(controller.getState().currentStep).toBe(2);
        expect(controller.getState().isPlaying).toBe(false);

        controller.clear();
        expect(controller.getState()).toMatchObject({
            currentStep: -1,
            totalSteps: 0,
            isPlaying: false,
            activeLine: null,
            activeSpan: null,
            activeCallout: null,
            hasVisuals: false,
        });

        controller.dispose();
    });
});
