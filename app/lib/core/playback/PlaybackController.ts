import type { VisualMemoryVar } from "../engine/visualizer";
import { buildVisualSnapshots, type VisualCommand, type VisualSceneSnapshot } from "../engine/visualizerAdapter";
import type { TraceSpan, YTracer } from "../yasl/tracer/YTracers";

export interface PlaybackSink {
    resetScene(): void;
    applyCommand(command: VisualCommand): void;
    applySnapshot(vars: VisualMemoryVar[]): void;
}

export interface PlaybackState {
    currentStep: number;
    totalSteps: number;
    isPlaying: boolean;
    speed: number;
    activeLine: number | null;
    activeSpan: TraceSpan | null;
    hasVisuals: boolean;
}

export type PlaybackListener = (state: PlaybackState) => void;

const BASE_INTERVAL_MS = 1000;
const SWAP_INTERVAL_MS = 2200;
const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

export class PlaybackController {
    private snapshots: VisualSceneSnapshot[] = [];
    private currentStep = -1;
    private isPlaying = false;
    private speed = 1;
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
            activeLine: snapshot ? snapshot.line : null,
            activeSpan: snapshot?.span ?? null,
            hasVisuals: snapshot ? snapshot.vars.length > 0 : false,
        };
    }

    getSnapshot(stepIndex: number): VisualSceneSnapshot | undefined {
        return this.snapshots[stepIndex];
    }

    load(traces: YTracer[], autoPlay = true): void {
        this.stopTimer();
        this.isPlaying = false;
        this.snapshots = buildVisualSnapshots(traces);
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
        this.sink.applyCommand(snapshot.command);
    }

    private applyReverseStep(fromStepIndex: number): void {
        const snapshot = this.snapshots[fromStepIndex];
        this.currentStep = fromStepIndex - 1;
        if (!snapshot) {
            this.applySnapshotAt(this.currentStep);
            return;
        }
        this.sink.applyCommand(snapshot.reverseCommand);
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
        this.sink.applySnapshot(snapshot.vars);
    }

    private getIntervalMs(): number {
        const snapshot = this.currentStep >= 0 ? this.snapshots[this.currentStep] : undefined;
        const base = snapshot?.command.kind === "swapArray" ? SWAP_INTERVAL_MS : BASE_INTERVAL_MS;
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
