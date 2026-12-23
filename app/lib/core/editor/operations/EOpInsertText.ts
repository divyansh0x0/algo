import type { EditorModel } from "../model/EditorModel";
import type EditorOperation from "./EditorOperation";
import type { OperationGroupHint } from "./EditorOperation";
import EOpDeleteText from "./EOpDeleteText";

export class EOpInsertText implements EditorOperation {
    constructor(private offset: number, private str: string) {}

    apply(model: EditorModel): void {
        model.doc.insertText(this.offset, this.str);
    }

    invert(): EditorOperation {
        return new EOpDeleteText(this.offset, this.str.length);
    }

    getGroupHint(): OperationGroupHint {
        if (this.str.length !== 1) return "none";
        if (this.str === "\n" || this.str === "\r") return "none";
        if (this.str === " " || this.str === "\t") return "typing-space";
        return "typing-char";
    }
}
