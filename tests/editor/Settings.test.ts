import { describe, expect, it } from "vitest";
import {
    buildKeymapEntries,
    createDefaultSettings,
    deriveCanvasThemeColors,
    derivePairedColor,
    detectKeybindingConflicts,
    eventToShortcutString,
    getContrastRatio,
    getReadableTextOnColor,
    hexToHsv,
    hsvToHex,
    isValidHexColor,
    normalizeHexColor,
    parseSettingsJson,
    serializeSettingsJson,
    SETTINGS_VERSION,
    validateSettings,
} from "../../app/lib/core/settings";

describe("settings validation and serialization", () => {
    it("creates defaults with version 1", () => {
        const defaults = createDefaultSettings();
        expect(defaults.version).toBe(SETTINGS_VERSION);
        expect(defaults.uiScale).toBe(1);
        expect(defaults.editor.tabSize).toBe(4);
        expect(defaults.visualizer.showDebugHud).toBe(false);
        expect(defaults.visualizer.showArrayIndices).toBe(true);
        expect(defaults.theme.mode).toBe("auto");
    });

    it("round-trips valid settings JSON cleanly", () => {
        const settings = createDefaultSettings();
        settings.theme.mode = "dark";
        settings.theme.accent = "#0f766e";
        settings.editor.fontSize = 18;
        settings.editor.wordWrap = true;
        settings.theme.customPresets.push({
            id: "preset-1",
            name: "Ocean",
            base: "dark",
            accent: "#2dd4bf",
            syntax: {
                keyword: "#5eead4",
                string: "#86efac",
                number: "#93c5fd",
                comment: "#94a3b8",
                identifier: "#f8fafc",
                error: "#fb7185",
            },
            builtIn: false,
        });

        const parsed = parseSettingsJson(serializeSettingsJson(settings));
        expect(parsed.ok).toBe(true);
        if (parsed.ok) {
            expect(parsed.warnings).toEqual([]);
            expect(parsed.settings).toEqual(settings);
        }
    });

    it("falls back safely on invalid JSON and bad fields", () => {
        expect(parseSettingsJson("{broken").ok).toBe(false);
        expect(parseSettingsJson("[]").ok).toBe(false);

        const result = validateSettings({
            version: 99,
            uiScale: 4,
            theme: {
                mode: "neon",
                accent: "not-a-color",
                customSyntax: { keyword: "bad" },
                customPresets: [{ id: "", name: "Bad" }],
            },
            editor: {
                fontSize: 999,
                tabSize: 7,
            },
            visualizer: {
                speed: 99,
            },
            keybindings: {
                preset: "unknown",
                overrides: {
                    unknownAction: "Ctrl+KeyQ",
                    toggleComment: "Ctrl+KeyK",
                },
            },
        });

        expect(result.settings.version).toBe(SETTINGS_VERSION);
        expect(result.settings.uiScale).toBe(1.3);
        expect(result.settings.theme.mode).toBe("auto");
        expect(result.settings.theme.accent).toBe("#2563eb");
        expect(result.settings.theme.customPresets).toEqual([]);
        expect(result.settings.editor.fontSize).toBe(24);
        expect(result.settings.editor.tabSize).toBe(4);
        expect(result.settings.visualizer.speed).toBe(1);
        expect(result.settings.keybindings.preset).toBe("default");
        expect(result.settings.keybindings.overrides).toEqual({
            toggleComment: "Ctrl+KeyK",
        });
        expect(result.warnings.length).toBeGreaterThan(0);
    });
});

describe("contrast and color utilities", () => {
    it("validates and normalizes hex colors", () => {
        expect(isValidHexColor("#abc")).toBe(true);
        expect(isValidHexColor("#2563EB")).toBe(true);
        expect(isValidHexColor("blue")).toBe(false);
        expect(normalizeHexColor("#AbC")).toBe("#aabbcc");
    });

    it("computes contrast ratios and readable foreground text", () => {
        expect(getContrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
        expect(getContrastRatio("#777777", "#ffffff")).toBeLessThan(4.5);
        expect(getReadableTextOnColor("#0a0a0a")).toBe("#ffffff");
        expect(getReadableTextOnColor("#ffffff")).toBe("#0a0a0a");
    });

    it("derives readable opposite-theme paired colors and round-trips HSV", () => {
        const darkFromLight = derivePairedColor("#1d4ed8", "light");
        expect(isValidHexColor(darkFromLight)).toBe(true);
        expect(getContrastRatio(darkFromLight, "#0a0a0a")).toBeGreaterThanOrEqual(4.5);

        const lightFromDark = derivePairedColor("#93c5fd", "dark");
        expect(isValidHexColor(lightFromDark)).toBe(true);
        expect(getContrastRatio(lightFromDark, "#ffffff")).toBeGreaterThanOrEqual(4.5);

        const hsv = hexToHsv("#2563eb");
        expect(hsvToHex(hsv.h, hsv.s, hsv.v)).toBe("#2563eb");
    });

    it("derives canvas colors from theme base and accent", () => {
        const dark = deriveCanvasThemeColors("dark", "#60a5fa");
        expect(dark.background).toBe("#0a0a0a");
        expect(dark.primary).toBe("#60a5fa");

        const light = deriveCanvasThemeColors("light", "invalid");
        expect(light.background).toBe("#ffffff");
        expect(light.primary).toBe("#2563eb");
    });
});

describe("keybinding catalog", () => {
    it("builds bindings for default and vscode presets with overrides", () => {
        const defaultEntries = buildKeymapEntries("default", {});
        expect(defaultEntries.some(([cmd, intent]) => cmd === "Ctrl+Shift+KeyZ" && intent.type === "redo")).toBe(true);

        const vscodeEntries = buildKeymapEntries("vscode", { toggleComment: "Ctrl+KeyK" });
        expect(vscodeEntries.some(([cmd, intent]) => cmd === "Ctrl+KeyY" && intent.type === "redo")).toBe(true);
        expect(vscodeEntries.some(([cmd, intent]) => cmd === "Ctrl+KeyK" && intent.type === "toggleComment")).toBe(true);
        expect(vscodeEntries.some(([cmd, intent]) => cmd === "Meta+KeyK" && intent.type === "toggleComment")).toBe(true);
    });

    it("detects duplicate keybinding conflicts", () => {
        const conflicts = detectKeybindingConflicts("default", {
            find: "Ctrl+KeyK",
            replace: "Ctrl+KeyK",
        });
        expect(conflicts).toHaveLength(1);
        expect(conflicts[0]?.shortcut).toBe("Ctrl+KeyK");
        expect(conflicts[0]?.actionIds).toContain("find");
        expect(conflicts[0]?.actionIds).toContain("replace");
    });

    it("formats keyboard events into shortcut strings", () => {
        expect(eventToShortcutString({ ctrlKey: true, metaKey: false, altKey: false, shiftKey: true, code: "KeyZ" })).toBe("Ctrl+Shift+KeyZ");
        expect(eventToShortcutString({ ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, code: "ControlLeft" })).toBeNull();
    });
});
