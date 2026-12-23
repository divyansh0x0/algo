import type { EditorModel } from "../model/EditorModel";

export type OperationGroupHint = "typing-char" | "typing-space" | "delete-char" | "none";

export default interface EditorOperation {
    apply(model: EditorModel): void;
    invert(): EditorOperation;
    getGroupHint?(): OperationGroupHint;
}
