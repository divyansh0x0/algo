import type { FunctionCalloutSpec, ValueTarget, VisualMemoryVar } from "../engine/visualizer";
import {
    buildVisualSnapshots,
    groupSnapshotsByStep,
    type VisualCommand,
    type VisualSceneSnapshot,
} from "../engine/visualizerAdapter";
import type { TraceSpan, YTracer } from "../yasl/tracer/YTracers";

export interface PlaybackStepMeta {
    description: string;
    inFunction?: boolean;
    isReverse?: boolean;
    fnCallout?: {
        target: ValueTarget;
        spec: FunctionCalloutSpec;
    };
}

export interface PlaybackSink {
    resetScene(): void;
    applyCommand(command: VisualCommand, meta?: PlaybackStepMeta): void;
    applySnapshot(vars: VisualMemoryVar[], meta?: PlaybackStepMeta): void;
}

export interface PlaybackState {
    currentStep: number;
    totalSteps: number;
    isPlaying: boolean;
    speed: number;
    skipDetailedSteps: boolean;
    activeLine: number | null;
    activeSpan: TraceSpan | null;
    activeCallout: FunctionCalloutSpec | null;
    hasVisuals: boolean;
}

export type PlaybackListener = (state: PlaybackState) => void;

const BASE_INTERVAL_MS = 1000;
const FUNCTION_STEP_INTERVAL_MS = 450;
const SWAP_INTERVAL_MS = 2200;
const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

export class PlaybackController {
    private rawSnapshots: VisualSceneSnapshot[] = [];
    private snapshots: VisualSceneSnapshot[] = [];
    private currentStep = -1;
    private isPlaying = false;
    private speed = 1;
    private skipDetailedSteps = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private listeners = new Set<PlaybackListener>();

    constructor(private readonly sink: PlaybackSink) {}

    subscribe(listener: PlaybackListener): () => void {
        this.listeners.add(listener);
        listener(this.getState());
        return () => {
            this.listeners.delete(listener);
        };
    }

    getState(): PlaybackState {
        const snapshot = this.currentStep >= 0 ? this.snapshots[this.currentStep] : undefined;
        return {
            currentStep: this.currentStep,
            totalSteps: this.snapshots.length,
            isPlaying: this.isPlaying,
            speed: this.speed,
            skipDetailedSteps: this.skipDetailedSteps,
            activeLine: snapshot ? snapshot.line : null,
            activeSpan: snapshot?.span ?? null,
            activeCallout: snapshot?.fnCallout?.spec ?? null,
            hasVisuals: snapshot ? snapshot.vars.length > 0 : false,
        };
    }

    getSnapshot(stepIndex: number): VisualSceneSnapshot | undefined {
        return this.snapshots[stepIndex];
    }

    load(traces: YTracer[], autoPlay = true): void {
        this.stopTimer();
        this.isPlaying = false;
        this.rawSnapshots = buildVisualSnapshots(traces);
        this.snapshots = this.skipDetailedSteps
            ? groupSnapshotsByStep(this.rawSnapshots)
            : this.rawSnapshots;
        this.currentStep = -1;
        this.sink.resetScene();

        if (this.snapshots.length === 0) {
            this.notify();
            return;
        }

        this.applyForwardStep(0);
        if (autoPlay && this.snapshots.length > 1) {
            this.startTimer();
        }
        this.notify();
    }

    setSkipDetailedSteps(enabled: boolean): void {
        if (this.skipDetailedSteps === enabled) return;
        const prevLine = this.currentStep >= 0 ? this.snapshots[this.currentStep]?.line : undefined;
        this.skipDetailedSteps = enabled;
        this.snapshots = enabled
            ? groupSnapshotsByStep(this.rawSnapshots)
            : this.rawSnapshots;

        if (this.snapshots.length === 0) {
            this.currentStep = -1;
            this.sink.resetScene();
            this.notify();
            return;
        }

        if (prevLine !== undefined) {
            const matchIdx = this.snapshots.findIndex(s => s.line === prevLine);
            const nextIdx = matchIdx >= 0 ? matchIdx : Math.min(this.currentStep, this.snapshots.length - 1);
            this.applySnapshotAt(Math.max(0, nextIdx));
        } else {
            this.currentStep = -1;
            this.sink.resetScene();
        }
        this.notify();
    }

    play(): void {
        if (this.snapshots.length === 0) return;

        if (this.currentStep >= this.snapshots.length - 1 || this.currentStep < 0) {
            this.currentStep = -1;
            this.sink.resetScene();
            this.applyForwardStep(0);
        }

        if (this.currentStep < this.snapshots.length - 1) {
            this.startTimer();
        }
        this.notify();
    }

    pause(): void {
        if (!this.isPlaying && this.timer === null) return;
        this.stopTimer();
        this.isPlaying = false;
        this.notify();
    }

    resume(): void {
        if (this.isPlaying || this.snapshots.length === 0) return;
        if (this.currentStep >= this.snapshots.length - 1) return;
        this.startTimer();
        this.notify();
    }

    stepForward(): void {
        this.stopTimer();
        this.isPlaying = false;
        if (this.currentStep >= this.snapshots.length - 1) {
            this.notify();
            return;
        }
        this.applyForwardStep(this.currentStep + 1);
        this.notify();
    }

    stepBack(): void {
        this.stopTimer();
        this.isPlaying = false;
        if (this.currentStep <= -1) {
            this.notify();
            return;
        }
        this.applyReverseStep(this.currentStep);
        this.notify();
    }

    jumpTo(stepIndex: number): void {
        this.stopTimer();
        this.isPlaying = false;
        const clamped = Math.max(-1, Math.min(stepIndex, this.snapshots.length - 1));
        if (clamped === this.currentStep) {
            this.notify();
            return;
        }
        if (clamped === this.currentStep + 1) {
            this.applyForwardStep(clamped);
            this.notify();
            return;
        }
        if (clamped === this.currentStep - 1) {
            this.applyReverseStep(this.currentStep);
            this.notify();
            return;
        }
        this.applySnapshotAt(clamped);
        this.notify();
    }

    reset(): void {
        this.stopTimer();
        this.isPlaying = false;
        this.currentStep = -1;
        this.sink.resetScene();
        this.notify();
    }

    clear(): void {
        this.stopTimer();
        this.isPlaying = false;
        this.rawSnapshots = [];
        this.snapshots = [];
        this.currentStep = -1;
        this.sink.resetScene();
        this.notify();
    }

    setSpeed(speed: number): void {
        if (!Number.isFinite(speed)) return;
        this.speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed));
        if (this.isPlaying) {
            this.stopTimer();
            this.startTimer();
        }
        this.notify();
    }

    dispose(): void {
        this.stopTimer();
        this.isPlaying = false;
        this.listeners.clear();
    }

    private applyForwardStep(stepIndex: number): void {
        const snapshot = this.snapshots[stepIndex];
        if (!snapshot) return;
        this.currentStep = stepIndex;
        this.sink.applyCommand(snapshot.command, {
            description: snapshot.description,
            inFunction: snapshot.inFunction,
            fnCallout: snapshot.fnCallout,
        });
    }

    private applyReverseStep(fromStepIndex: number): void {
        const snapshot = this.snapshots[fromStepIndex];
        this.currentStep = fromStepIndex - 1;
        if (!snapshot || snapshot.reverseCommand.kind === "none") {
            this.applySnapshotAt(this.currentStep);
            return;
        }
        const prev = this.currentStep >= 0 ? this.snapshots[this.currentStep] : undefined;
        this.sink.applyCommand(snapshot.reverseCommand, {
            description: prev ? prev.description : "",
            inFunction: prev?.inFunction,
            isReverse: true,
            fnCallout: prev?.fnCallout,
        });
    }

    private applySnapshotAt(stepIndex: number): void {
        this.currentStep = stepIndex;
        if (stepIndex < 0) {
            this.sink.resetScene();
            return;
        }
        const snapshot = this.snapshots[stepIndex];
        if (!snapshot) {
            this.sink.resetScene();
            return;
        }
        this.sink.applySnapshot(snapshot.vars, {
            description: snapshot.description,
            inFunction: snapshot.inFunction,
            fnCallout: snapshot.fnCallout,
        });
    }

    private getIntervalMs(): number {
        const snapshot = this.currentStep >= 0 ? this.snapshots[this.currentStep] : undefined;
        let base = BASE_INTERVAL_MS;
        if (snapshot?.command.kind === "swapArray") {
            base = SWAP_INTERVAL_MS;
        } else if (snapshot?.inFunction) {
            base = FUNCTION_STEP_INTERVAL_MS;
        }
        return Math.max(100, Math.round(base / this.speed));
    }

    private startTimer(): void {
        this.stopTimer();
        this.isPlaying = true;
        const tick = () => {
            if (!this.isPlaying) return;
            if (this.currentStep >= this.snapshots.length - 1) {
                this.stopTimer();
                this.isPlaying = false;
                this.notify();
                return;
            }
            this.applyForwardStep(this.currentStep + 1);
            if (this.currentStep >= this.snapshots.length - 1) {
                this.stopTimer();
                this.isPlaying = false;
                this.notify();
                return;
            }
            this.notify();
            this.timer = setTimeout(tick, this.getIntervalMs());
        };
        this.timer = setTimeout(tick, this.getIntervalMs());
    }

    private stopTimer(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }

    private notify(): void {
        const state = this.getState();
        for (const listener of this.listeners) {
            listener(state);
        }
    }
}
