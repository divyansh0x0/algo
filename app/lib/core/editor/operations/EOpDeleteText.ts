import type { EditorModel } from "../model/EditorModel";
import type EditorOperation from "./EditorOperation";
import type { OperationGroupHint } from "./EditorOperation";
import { EOpInsertText } from "./EOpInsertText";

export default class EOpDeleteText implements EditorOperation {
    private deletedStr = "";

    constructor(private offset: number, private count: number) {}

    apply(model: EditorModel): void {
        this.deletedStr = model.doc.deleteRange(this.offset, this.count);
    }

    invert(): EditorOperation {
        return new EOpInsertText(this.offset, this.deletedStr);
    }

    getGroupHint(): OperationGroupHint {
        return this.count === 1 ? "delete-char" : "none";
    }
}
