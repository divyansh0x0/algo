export enum TextUnit {
    CHAR,
    WORD,
}

export enum CaretMovementDirection {
    UP,
    DOWN,
    LEFT,
    RIGHT,
    LINE_START,
    LINE_END,
    PAGE_UP,
    PAGE_DOWN,
}

export type EditorIntent =
    | { type: "unknown"; command: string }
    | { type: "insertChar"; text: string }
    | { type: "deleteLeft"; unit?: TextUnit }
    | { type: "deleteRight"; unit?: TextUnit }
    | { type: "newline" }
    | { type: "move"; direction: CaretMovementDirection; extendsSelection?: boolean; unit?: TextUnit }
    | { type: "selectAll" }
    | { type: "copy" }
    | { type: "cut" }
    | { type: "paste" }
    | { type: "undo" }
    | { type: "redo" }
    | { type: "indent" }
    | { type: "outdent" }
    | { type: "toggleComment" }
    | { type: "find" }
    | { type: "replace" };

type CommandID = string;

export class Keymap {
    private bindings = new Map<CommandID, EditorIntent>([
        ["Enter", { type: "newline" }],
        ["Backspace", { type: "deleteLeft", unit: TextUnit.CHAR }],
        ["Ctrl+Backspace", { type: "deleteLeft", unit: TextUnit.WORD }],
        ["Meta+Backspace", { type: "deleteLeft", unit: TextUnit.WORD }],
        ["Delete", { type: "deleteRight" }],
        ["Ctrl+Delete", { type: "deleteRight", unit: TextUnit.WORD }],
        ["Meta+Delete", { type: "deleteRight", unit: TextUnit.WORD }],
        ["ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT }],
        ["ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT }],
        ["ArrowUp", { type: "move", direction: CaretMovementDirection.UP }],
        ["ArrowDown", { type: "move", direction: CaretMovementDirection.DOWN }],
        ["Home", { type: "move", direction: CaretMovementDirection.LINE_START }],
        ["End", { type: "move", direction: CaretMovementDirection.LINE_END }],
        ["PageUp", { type: "move", direction: CaretMovementDirection.PAGE_UP }],
        ["PageDown", { type: "move", direction: CaretMovementDirection.PAGE_DOWN }],
        ["Shift+Home", { type: "move", direction: CaretMovementDirection.LINE_START, extendsSelection: true }],
        ["Shift+End", { type: "move", direction: CaretMovementDirection.LINE_END, extendsSelection: true }],
        ["Shift+PageUp", { type: "move", direction: CaretMovementDirection.PAGE_UP, extendsSelection: true }],
        ["Shift+PageDown", { type: "move", direction: CaretMovementDirection.PAGE_DOWN, extendsSelection: true }],
        ["Tab", { type: "indent" }],
        ["Shift+Tab", { type: "outdent" }],
        ["Ctrl+Slash", { type: "toggleComment" }],
        ["Meta+Slash", { type: "toggleComment" }],
        ["Ctrl+KeyF", { type: "find" }],
        ["Meta+KeyF", { type: "find" }],
        ["Ctrl+KeyH", { type: "replace" }],
        ["Meta+KeyH", { type: "replace" }],
        ["Ctrl+KeyA", { type: "selectAll" }],
        ["Meta+KeyA", { type: "selectAll" }],
        ["Ctrl+KeyC", { type: "copy" }],
        ["Meta+KeyC", { type: "copy" }],
        ["Ctrl+KeyX", { type: "cut" }],
        ["Meta+KeyX", { type: "cut" }],
        ["Ctrl+KeyV", { type: "paste" }],
        ["Meta+KeyV", { type: "paste" }],
        ["Ctrl+KeyZ", { type: "undo" }],
        ["Meta+KeyZ", { type: "undo" }],
        ["Ctrl+Shift+KeyZ", { type: "redo" }],
        ["Meta+Shift+KeyZ", { type: "redo" }],
        ["Ctrl+KeyY", { type: "redo" }],
        ["Meta+KeyY", { type: "redo" }],
        ["Shift+ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT, extendsSelection: true }],
        ["Shift+ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT, extendsSelection: true }],
        ["Shift+ArrowUp", { type: "move", direction: CaretMovementDirection.UP, extendsSelection: true }],
        ["Shift+ArrowDown", { type: "move", direction: CaretMovementDirection.DOWN, extendsSelection: true }],
        ["Ctrl+ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT, unit: TextUnit.WORD }],
        ["Ctrl+ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT, unit: TextUnit.WORD }],
        ["Meta+ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT, unit: TextUnit.WORD }],
        ["Meta+ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT, unit: TextUnit.WORD }],
        ["Ctrl+Shift+ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT, extendsSelection: true, unit: TextUnit.WORD }],
        ["Ctrl+Shift+ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT, extendsSelection: true, unit: TextUnit.WORD }],
        ["Meta+Shift+ArrowLeft", { type: "move", direction: CaretMovementDirection.LEFT, extendsSelection: true, unit: TextUnit.WORD }],
        ["Meta+Shift+ArrowRight", { type: "move", direction: CaretMovementDirection.RIGHT, extendsSelection: true, unit: TextUnit.WORD }],
    ]);

    resolve(cmd: string): EditorIntent | undefined {
        return this.bindings.get(cmd);
    }

    setBindings(entries: [string, EditorIntent][]): void {
        this.bindings = new Map<CommandID, EditorIntent>(entries);
    }

    getBindings(): [string, EditorIntent][] {
        return Array.from(this.bindings.entries());
    }
}
