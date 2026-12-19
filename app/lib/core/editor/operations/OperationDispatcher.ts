import type { EditorModel } from "../model/EditorModel";
import type EditorOperation from "./EditorOperation";

export class OperationDispatcher {
    private undoStack: EditorOperation[] = [];
    private redoStack: EditorOperation[] = [];

    constructor(private model: EditorModel) {}

    execute(op: EditorOperation): void {
        op.apply(this.model);
        this.undoStack.push(op);
        this.redoStack = [];
    }

    undo(): void {
        const op = this.undoStack.pop();
        if (!op) return;

        const inverse = op.invert();
        inverse.apply(this.model);
        this.redoStack.push(op);
    }

    redo(): void {
        const op = this.redoStack.pop();
        if (!op) return;

        op.apply(this.model);
        this.undoStack.push(op);
    }

    clear(): void {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
    }
}
