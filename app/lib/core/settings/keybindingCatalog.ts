import { CaretMovementDirection, TextUnit, type EditorIntent } from "../editor/services/events/keys/Keymap";
import type { KeybindingPresetId } from "./types";

export interface KeybindingActionDef {
    id: string;
    label: string;
    intent: EditorIntent;
    defaultBinding: string;
    vscodeBinding: string;
    includeMetaAlias?: boolean;
}

export interface KeybindingConflict {
    shortcut: string;
    actionIds: string[];
}

export const KEYBINDING_ACTIONS: KeybindingActionDef[] = [
    {
        id: "newline",
        label: "New line",
        intent: { type: "newline" },
        defaultBinding: "Enter",
        vscodeBinding: "Enter",
    },
    {
        id: "deleteLeftChar",
        label: "Delete left",
        intent: { type: "deleteLeft", unit: TextUnit.CHAR },
        defaultBinding: "Backspace",
        vscodeBinding: "Backspace",
    },
    {
        id: "deleteLeftWord",
        label: "Delete word left",
        intent: { type: "deleteLeft", unit: TextUnit.WORD },
        defaultBinding: "Ctrl+Backspace",
        vscodeBinding: "Ctrl+Backspace",
        includeMetaAlias: true,
    },
    {
        id: "deleteRightChar",
        label: "Delete right",
        intent: { type: "deleteRight" },
        defaultBinding: "Delete",
        vscodeBinding: "Delete",
    },
    {
        id: "deleteRightWord",
        label: "Delete word right",
        intent: { type: "deleteRight", unit: TextUnit.WORD },
        defaultBinding: "Ctrl+Delete",
        vscodeBinding: "Ctrl+Delete",
        includeMetaAlias: true,
    },
    {
        id: "indent",
        label: "Indent",
        intent: { type: "indent" },
        defaultBinding: "Tab",
        vscodeBinding: "Ctrl+BracketRight",
        includeMetaAlias: true,
    },
    {
        id: "outdent",
        label: "Outdent",
        intent: { type: "outdent" },
        defaultBinding: "Shift+Tab",
        vscodeBinding: "Ctrl+BracketLeft",
        includeMetaAlias: true,
    },
    {
        id: "toggleComment",
        label: "Toggle line comment",
        intent: { type: "toggleComment" },
        defaultBinding: "Ctrl+Slash",
        vscodeBinding: "Ctrl+Slash",
        includeMetaAlias: true,
    },
    {
        id: "find",
        label: "Find",
        intent: { type: "find" },
        defaultBinding: "Ctrl+KeyF",
        vscodeBinding: "Ctrl+KeyF",
        includeMetaAlias: true,
    },
    {
        id: "replace",
        label: "Replace",
        intent: { type: "replace" },
        defaultBinding: "Ctrl+KeyH",
        vscodeBinding: "Ctrl+KeyH",
        includeMetaAlias: true,
    },
    {
        id: "selectAll",
        label: "Select all",
        intent: { type: "selectAll" },
        defaultBinding: "Ctrl+KeyA",
        vscodeBinding: "Ctrl+KeyA",
        includeMetaAlias: true,
    },
    {
        id: "copy",
        label: "Copy",
        intent: { type: "copy" },
        defaultBinding: "Ctrl+KeyC",
        vscodeBinding: "Ctrl+KeyC",
        includeMetaAlias: true,
    },
    {
        id: "cut",
        label: "Cut",
        intent: { type: "cut" },
        defaultBinding: "Ctrl+KeyX",
        vscodeBinding: "Ctrl+KeyX",
        includeMetaAlias: true,
    },
    {
        id: "paste",
        label: "Paste",
        intent: { type: "paste" },
        defaultBinding: "Ctrl+KeyV",
        vscodeBinding: "Ctrl+KeyV",
        includeMetaAlias: true,
    },
    {
        id: "undo",
        label: "Undo",
        intent: { type: "undo" },
        defaultBinding: "Ctrl+KeyZ",
        vscodeBinding: "Ctrl+KeyZ",
        includeMetaAlias: true,
    },
    {
        id: "redo",
        label: "Redo",
        intent: { type: "redo" },
        defaultBinding: "Ctrl+Shift+KeyZ",
        vscodeBinding: "Ctrl+KeyY",
        includeMetaAlias: true,
    },
];

// Non-rebindable navigation bindings kept consistent across presets.
const BASE_NAVIGATION_BINDINGS: [string, EditorIntent][] = [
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
];

export function getPresetBinding(action: KeybindingActionDef, preset: KeybindingPresetId): string {
    return preset === "vscode" ? action.vscodeBinding : action.defaultBinding;
}

export function getEffectiveBinding(
    action: KeybindingActionDef,
    preset: KeybindingPresetId,
    overrides: Record<string, string>,
): string {
    const custom = overrides[action.id];
    if (typeof custom === "string" && custom.trim().length > 0) {
        return custom.trim();
    }
    return getPresetBinding(action, preset);
}

export function buildKeymapEntries(
    preset: KeybindingPresetId,
    overrides: Record<string, string>,
): [string, EditorIntent][] {
    const entries: [string, EditorIntent][] = [...BASE_NAVIGATION_BINDINGS];

    if (preset === "vscode") {
        // Keep Tab and Shift+Tab usable for indentation in VS Code preset too.
        entries.push(["Tab", { type: "indent" }]);
        entries.push(["Shift+Tab", { type: "outdent" }]);
    } else {
        // Keep Ctrl+Y / Meta+Y as secondary redo alias in default preset.
        entries.push(["Ctrl+KeyY", { type: "redo" }]);
        entries.push(["Meta+KeyY", { type: "redo" }]);
    }

    for (const action of KEYBINDING_ACTIONS) {
        const binding = getEffectiveBinding(action, preset, overrides);
        entries.push([binding, action.intent]);
        if (action.includeMetaAlias && binding.startsWith("Ctrl+")) {
            entries.push([`Meta+${binding.slice(5)}`, action.intent]);
        }
    }

    return entries;
}

export function detectKeybindingConflicts(
    preset: KeybindingPresetId,
    overrides: Record<string, string>,
): KeybindingConflict[] {
    const usage = new Map<string, string[]>();
    for (const action of KEYBINDING_ACTIONS) {
        const binding = getEffectiveBinding(action, preset, overrides);
        const list = usage.get(binding) ?? [];
        list.push(action.id);
        usage.set(binding, list);
    }

    const conflicts: KeybindingConflict[] = [];
    for (const [shortcut, actionIds] of usage.entries()) {
        if (actionIds.length > 1) {
            conflicts.push({ shortcut, actionIds });
        }
    }
    return conflicts;
}

export function formatShortcutLabel(binding: string): string {
    return binding
        .replace(/Key([A-Z])/g, "$1")
        .replace("Slash", "/")
        .replace("BracketLeft", "[")
        .replace("BracketRight", "]");
}

export function eventToShortcutString(event: {
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    code: string;
}): string | null {
    const ignoreCodes = new Set([
        "ShiftLeft",
        "ShiftRight",
        "ControlLeft",
        "ControlRight",
        "MetaLeft",
        "MetaRight",
        "AltLeft",
        "AltRight",
        "CapsLock",
        "Escape",
    ]);
    if (ignoreCodes.has(event.code)) return null;

    const parts: string[] = [];
    if (event.metaKey) parts.push("Meta");
    if (event.ctrlKey) parts.push("Ctrl");
    if (event.altKey) parts.push("Alt");
    if (event.shiftKey) parts.push("Shift");
    parts.push(event.code);
    return parts.join("+");
}
