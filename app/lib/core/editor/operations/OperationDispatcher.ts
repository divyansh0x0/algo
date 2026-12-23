import type { EditorModel } from "../model/EditorModel";
import { EditorSelection } from "../model/EditorSelection";
import type EditorOperation from "./EditorOperation";
import type { OperationGroupHint } from "./EditorOperation";

export interface EditorStateSnapshot {
    carets: number[];
    selections: { anchor: number; head: number }[];
}

interface HistoryTransaction {
    ops: EditorOperation[];
    before: EditorStateSnapshot;
    after: EditorStateSnapshot;
    groupHint: OperationGroupHint | "closed";
    timestamp: number;
}

const DEFAULT_MAX_HISTORY = 200;
const DEFAULT_GROUP_WINDOW_MS = 600;

export class OperationDispatcher {
    private undoStack: HistoryTransaction[] = [];
    private redoStack: HistoryTransaction[] = [];
    private groupDepth = 0;
    private activeGroup: HistoryTransaction | null = null;
    private maxHistory: number;
    private groupWindowMs: number;
    private clock: () => number;

    constructor(
        private model: EditorModel,
        options?: { maxHistory?: number; groupWindowMs?: number; clock?: () => number },
    ) {
        this.maxHistory = options?.maxHistory ?? DEFAULT_MAX_HISTORY;
        this.groupWindowMs = options?.groupWindowMs ?? DEFAULT_GROUP_WINDOW_MS;
        this.clock = options?.clock ?? (() => Date.now());
    }

    execute(op: EditorOperation): void {
        const now = this.clock();
        const hint: OperationGroupHint = op.getGroupHint?.() ?? "none";

        if (this.groupDepth > 0 && this.activeGroup) {
            op.apply(this.model);
            this.activeGroup.ops.push(op);
            this.activeGroup.after = this.captureSnapshot();
            this.activeGroup.timestamp = now;
            return;
        }

        const before = this.captureSnapshot();
        op.apply(this.model);
        const after = this.captureSnapshot();

        const last = this.undoStack[this.undoStack.length - 1];
        if (last && this.canMergeIntoLast(last, hint, now)) {
            last.ops.push(op);
            last.after = after;
            last.timestamp = now;
            last.groupHint = hint === "typing-space" ? "closed" : hint;
        } else {
            this.undoStack.push({
                ops: [op],
                before,
                after,
                groupHint: hint === "typing-space" ? "closed" : hint,
                timestamp: now,
            });
            this.trimHistory();
        }
        this.redoStack = [];
    }

    /**
     * Groups multiple operations into one undo/redo step with one before/after cursor snapshot.
     */
    runGrouped(fn: () => void): void {
        this.beginGroup();
        try {
            fn();
        } finally {
            this.endGroup();
        }
    }

    beginGroup(): void {
        if (this.groupDepth === 0) {
            this.activeGroup = {
                ops: [],
                before: this.captureSnapshot(),
                after: this.captureSnapshot(),
                groupHint: "closed",
                timestamp: this.clock(),
            };
        }
        this.groupDepth++;
    }

    endGroup(): void {
        if (this.groupDepth === 0) return;
        this.groupDepth--;
        if (this.groupDepth > 0 || !this.activeGroup) return;

        const group = this.activeGroup;
        this.activeGroup = null;
        if (group.ops.length === 0) return;

        group.after = this.captureSnapshot();
        this.undoStack.push(group);
        this.trimHistory();
        this.redoStack = [];
    }

    /**
     * Updates the latest undo entry's post-edit caret/selection snapshot after cursor movement.
     */
    updateLastAfterSnapshot(): void {
        if (this.activeGroup) {
            this.activeGroup.after = this.captureSnapshot();
            return;
        }
        const last = this.undoStack[this.undoStack.length - 1];
        if (last) {
            last.after = this.captureSnapshot();
        }
    }

    breakGroup(): void {
        const last = this.undoStack[this.undoStack.length - 1];
        if (last) {
            last.groupHint = "closed";
        }
    }

    undo(): boolean {
        const tx = this.undoStack.pop();
        if (!tx) return false;

        for (let i = tx.ops.length - 1; i >= 0; i--) {
            tx.ops[i]!.invert().apply(this.model);
        }
        this.restoreSnapshot(tx.before);
        tx.groupHint = "closed";
        this.redoStack.push(tx);
        return true;
    }

    redo(): boolean {
        const tx = this.redoStack.pop();
        if (!tx) return false;

        for (let i = 0; i < tx.ops.length; i++) {
            tx.ops[i]!.apply(this.model);
        }
        this.restoreSnapshot(tx.after);
        tx.groupHint = "closed";
        this.undoStack.push(tx);
        return true;
    }

    canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    getUndoCount(): number {
        return this.undoStack.length;
    }

    getRedoCount(): number {
        return this.redoStack.length;
    }

    clear(): void {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
        this.groupDepth = 0;
        this.activeGroup = null;
    }

    private canMergeIntoLast(last: HistoryTransaction, hint: OperationGroupHint, now: number): boolean {
        if (hint === "none" || last.groupHint === "closed" || last.groupHint === "none") {
            return false;
        }
        if (now - last.timestamp > this.groupWindowMs) {
            return false;
        }
        if (hint === "typing-char" && last.groupHint === "typing-char") {
            return true;
        }
        if (hint === "typing-space" && last.groupHint === "typing-char") {
            return true;
        }
        if (hint === "delete-char" && last.groupHint === "delete-char") {
            return true;
        }
        return false;
    }

    private trimHistory(): void {
        if (this.undoStack.length > this.maxHistory) {
            this.undoStack.splice(0, this.undoStack.length - this.maxHistory);
        }
    }

    private captureSnapshot(): EditorStateSnapshot {
        return {
            carets: [...this.model.carets],
            selections: this.model.selections.map(sel => ({
                anchor: sel.anchor,
                head: sel.head,
            })),
        };
    }

    private restoreSnapshot(snapshot: EditorStateSnapshot): void {
        const maxOffset = this.model.doc.getMaxOffset();
        this.model.carets = snapshot.carets.map(c => Math.max(0, Math.min(c, maxOffset)));
        this.model.selections.length = 0;
        for (const sel of snapshot.selections) {
            this.model.selections.push(
                new EditorSelection(
                    Math.max(0, Math.min(sel.anchor, maxOffset)),
                    Math.max(0, Math.min(sel.head, maxOffset)),
                ),
            );
        }
    }
}
