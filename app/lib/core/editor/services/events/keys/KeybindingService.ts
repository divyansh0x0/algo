import { Keymap, type EditorIntent } from "./Keymap";

export { CaretMovementDirection, Keymap, TextUnit, type EditorIntent } from "./Keymap";

const IGNORED_KEYS = new Set([
    "Shift",
    "Control",
    "Meta",
    "Alt",
    "AltGraph",
    "CapsLock",
    "NumLock",
    "ScrollLock",
    "Escape",
]);

export class KeybindingService {
    private keymap = new Keymap();
    private textSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

    setBindings(entries: [string, EditorIntent][]): void {
        this.keymap.setBindings(entries);
    }

    resolve(ctrlKey: boolean, altKey: boolean, shiftKey: boolean, metaKey: boolean, code: string, key: string): EditorIntent | undefined {
        if (IGNORED_KEYS.has(key)) {
            return undefined;
        }

        const isAltGr = ctrlKey && altKey && !metaKey;
        const isPrintable = [...this.textSegmenter.segment(key)].length === 1;

        if (isAltGr && isPrintable) {
            return { type: "insertChar", text: key };
        }

        const isShortcut = ctrlKey || metaKey || altKey;
        if (!isShortcut) {
            const modifiers = [shiftKey && "Shift"].filter(Boolean);
            const cmd = [...modifiers, code].join("+");
            const binding = this.keymap.resolve(cmd);
            if (binding !== undefined) {
                return binding;
            }
            if (isPrintable) {
                return { type: "insertChar", text: key };
            }
            return undefined;
        }

        const modifiers = [
            metaKey && "Meta",
            ctrlKey && "Ctrl",
            altKey && "Alt",
            shiftKey && "Shift",
        ].filter(Boolean);

        const cmd = [...modifiers, code].join("+");
        const binding = this.keymap.resolve(cmd);
        return binding ?? { type: "unknown", command: cmd };
    }
}
