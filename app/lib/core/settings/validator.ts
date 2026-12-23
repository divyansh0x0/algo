import { derivePairedColor, isValidHexColor, normalizeHexColor } from "./contrast";
import {
    createDefaultSettings,
    DEFAULT_DARK_SYNTAX,
    DEFAULT_LIGHT_SYNTAX,
    FONT_SIZE_RANGE,
    IDE_MONO_FONT_OPTIONS,
    KEYBINDING_PRESET_OPTIONS,
    PLAYBACK_SPEED_OPTIONS,
    SYNTAX_STYLE_OPTIONS,
    TAB_SIZE_OPTIONS,
    TARGET_LANGUAGE_OPTIONS,
    UI_FONT_OPTIONS,
    UI_SCALE_RANGE,
} from "./defaults";
import { KEYBINDING_ACTIONS } from "./keybindingCatalog";
import {
    SETTINGS_VERSION,
    type AppSettings,
    type KeybindingPresetId,
    type ResolvedThemeBase,
    type SyntaxStyleId,
    type SyntaxTokenColors,
    type TargetLanguageId,
    type ThemeModeValue,
    type ThemePreset,
} from "./types";

const VALID_THEME_MODES = new Set<ThemeModeValue>(["light", "dark", "auto"]);
const VALID_THEME_BASES = new Set<ResolvedThemeBase>(["light", "dark"]);
const VALID_MONO_FONTS = new Set(IDE_MONO_FONT_OPTIONS.map((o) => o.id));
const VALID_UI_FONTS = new Set(UI_FONT_OPTIONS.map((o) => o.id));
const VALID_KEY_PRESETS = new Set<KeybindingPresetId>(KEYBINDING_PRESET_OPTIONS.map((o) => o.id));
const VALID_SYNTAX_STYLES = new Set<SyntaxStyleId>(SYNTAX_STYLE_OPTIONS.map((o) => o.id));
const VALID_TARGET_LANGS = new Set<TargetLanguageId>(TARGET_LANGUAGE_OPTIONS.map((o) => o.id));
const VALID_TAB_SIZES = new Set<number>(TAB_SIZE_OPTIONS);
const VALID_SPEEDS = new Set<number>(PLAYBACK_SPEED_OPTIONS);
const VALID_ACTION_IDS = new Set(KEYBINDING_ACTIONS.map((a) => a.id));
const SYNTAX_KEYS: (keyof SyntaxTokenColors)[] = [
    "keyword",
    "string",
    "number",
    "comment",
    "identifier",
    "error",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateSyntaxMap(raw: unknown, fallback: SyntaxTokenColors): SyntaxTokenColors {
    if (!isPlainObject(raw)) return { ...fallback };
    const result: SyntaxTokenColors = { ...fallback };
    for (const key of SYNTAX_KEYS) {
        if (isValidHexColor(raw[key])) {
            result[key] = normalizeHexColor(raw[key]);
        }
    }
    return result;
}

function validateCustomSyntax(raw: unknown, warnings: string[]): Partial<SyntaxTokenColors> {
    if (!isPlainObject(raw)) return {};
    const result: Partial<SyntaxTokenColors> = {};
    for (const key of SYNTAX_KEYS) {
        if (raw[key] === undefined) continue;
        if (isValidHexColor(raw[key])) {
            result[key] = normalizeHexColor(raw[key]);
        } else {
            warnings.push(`Ignored invalid syntax color for ${key}.`);
        }
    }
    return result;
}

function validateCustomPreset(raw: unknown): ThemePreset | null {
    if (!isPlainObject(raw)) return null;
    if (typeof raw.id !== "string" || raw.id.trim().length === 0) return null;
    if (typeof raw.name !== "string" || raw.name.trim().length === 0) return null;
    if (typeof raw.base !== "string" || !VALID_THEME_BASES.has(raw.base as ResolvedThemeBase)) return null;
    const base = raw.base as ResolvedThemeBase;
    const fallbackSyntax = base === "dark" ? DEFAULT_DARK_SYNTAX : DEFAULT_LIGHT_SYNTAX;
    const fallbackAccent = base === "dark" ? "#60a5fa" : "#2563eb";
    return {
        id: raw.id.trim(),
        name: raw.name.trim().slice(0, 40),
        base,
        accent: isValidHexColor(raw.accent) ? normalizeHexColor(raw.accent) : fallbackAccent,
        syntax: validateSyntaxMap(raw.syntax, fallbackSyntax),
        builtIn: false,
    };
}

export interface SettingsValidationResult {
    settings: AppSettings;
    warnings: string[];
}

export function validateSettings(raw: unknown): SettingsValidationResult {
    const defaults = createDefaultSettings();
    const warnings: string[] = [];

    if (!isPlainObject(raw)) {
        warnings.push("Settings data is not an object; using defaults.");
        return { settings: defaults, warnings };
    }

    if (raw.version !== undefined && raw.version !== SETTINGS_VERSION) {
        warnings.push(`Settings version ${String(raw.version)} differs from ${SETTINGS_VERSION}; normalized to current version.`);
    }

    const uiFont = typeof raw.uiFont === "string" && VALID_UI_FONTS.has(raw.uiFont)
        ? raw.uiFont
        : defaults.uiFont;
    const rawUiScale = typeof raw.uiScale === "number" && Number.isFinite(raw.uiScale)
        ? Math.round(raw.uiScale / UI_SCALE_RANGE.step) * UI_SCALE_RANGE.step
        : defaults.uiScale;
    const uiScale = Number(Math.max(UI_SCALE_RANGE.min, Math.min(UI_SCALE_RANGE.max, rawUiScale)).toFixed(2));

    const rawTheme = isPlainObject(raw.theme) ? raw.theme : {};
    const mode = typeof rawTheme.mode === "string" && VALID_THEME_MODES.has(rawTheme.mode as ThemeModeValue)
        ? (rawTheme.mode as ThemeModeValue)
        : defaults.theme.mode;
    const accent = isValidHexColor(rawTheme.accent)
        ? normalizeHexColor(rawTheme.accent)
        : defaults.theme.accent;
    const accentLight = isValidHexColor(rawTheme.accentLight)
        ? normalizeHexColor(rawTheme.accentLight)
        : (isValidHexColor(rawTheme.accent)
            ? (mode === "dark" ? derivePairedColor(accent, "dark") : accent)
            : defaults.theme.accentLight);
    const accentDark = isValidHexColor(rawTheme.accentDark)
        ? normalizeHexColor(rawTheme.accentDark)
        : (isValidHexColor(rawTheme.accent)
            ? (mode === "dark" ? accent : derivePairedColor(accent, "light"))
            : defaults.theme.accentDark);
    const activePresetId = typeof rawTheme.activePresetId === "string" && rawTheme.activePresetId.trim().length > 0
        ? rawTheme.activePresetId.trim()
        : null;
    const customSyntax = validateCustomSyntax(rawTheme.customSyntax, warnings);
    const customSyntaxLight = isPlainObject(rawTheme.customSyntaxLight)
        ? validateCustomSyntax(rawTheme.customSyntaxLight, warnings)
        : { ...customSyntax };
    const customSyntaxDark = isPlainObject(rawTheme.customSyntaxDark)
        ? validateCustomSyntax(rawTheme.customSyntaxDark, warnings)
        : Object.fromEntries(
            Object.entries(customSyntax).map(([k, v]) => [k, v ? derivePairedColor(v, "light") : v]),
        ) as Partial<SyntaxTokenColors>;

    const customPresets: ThemePreset[] = [];
    const seenPresetIds = new Set<string>();
    if (Array.isArray(rawTheme.customPresets)) {
        for (const item of rawTheme.customPresets) {
            const preset = validateCustomPreset(item);
            if (preset && !seenPresetIds.has(preset.id)) {
                seenPresetIds.add(preset.id);
                customPresets.push(preset);
            } else if (!preset) {
                warnings.push("Skipped invalid custom theme preset.");
            }
        }
    }

    const rawEditor = isPlainObject(raw.editor) ? raw.editor : {};
    const monoFont = typeof rawEditor.monoFont === "string" && VALID_MONO_FONTS.has(rawEditor.monoFont)
        ? rawEditor.monoFont
        : defaults.editor.monoFont;
    const rawFontSize = typeof rawEditor.fontSize === "number" && Number.isFinite(rawEditor.fontSize)
        ? Math.round(rawEditor.fontSize)
        : defaults.editor.fontSize;
    const fontSize = Math.max(FONT_SIZE_RANGE.min, Math.min(FONT_SIZE_RANGE.max, rawFontSize));
    const tabSize = typeof rawEditor.tabSize === "number" && VALID_TAB_SIZES.has(rawEditor.tabSize)
        ? rawEditor.tabSize
        : defaults.editor.tabSize;

    const rawVis = isPlainObject(raw.visualizer) ? raw.visualizer : {};
    const speed = typeof rawVis.speed === "number" && VALID_SPEEDS.has(rawVis.speed)
        ? rawVis.speed
        : defaults.visualizer.speed;

    const rawKeys = isPlainObject(raw.keybindings) ? raw.keybindings : {};
    const preset = typeof rawKeys.preset === "string" && VALID_KEY_PRESETS.has(rawKeys.preset as KeybindingPresetId)
        ? (rawKeys.preset as KeybindingPresetId)
        : defaults.keybindings.preset;
    const overrides: Record<string, string> = {};
    if (isPlainObject(rawKeys.overrides)) {
        for (const [key, value] of Object.entries(rawKeys.overrides)) {
            if (VALID_ACTION_IDS.has(key) && typeof value === "string" && value.trim().length > 0) {
                overrides[key] = value.trim();
            }
        }
    }

    const syntaxStyle = typeof raw.syntaxStyle === "string" && VALID_SYNTAX_STYLES.has(raw.syntaxStyle as SyntaxStyleId)
        ? (raw.syntaxStyle as SyntaxStyleId)
        : defaults.syntaxStyle;
    const targetLanguage = typeof raw.targetLanguage === "string" && VALID_TARGET_LANGS.has(raw.targetLanguage as TargetLanguageId)
        ? (raw.targetLanguage as TargetLanguageId)
        : defaults.targetLanguage;

    return {
        settings: {
            version: SETTINGS_VERSION,
            uiFont,
            uiScale,
            theme: {
                mode,
                accent,
                accentLight,
                accentDark,
                activePresetId,
                customSyntax,
                customSyntaxLight,
                customSyntaxDark,
                customPresets,
            },
            editor: {
                monoFont,
                fontSize,
                tabSize,
                useSoftTabs: typeof rawEditor.useSoftTabs === "boolean" ? rawEditor.useSoftTabs : defaults.editor.useSoftTabs,
                showLineNumbers: typeof rawEditor.showLineNumbers === "boolean" ? rawEditor.showLineNumbers : defaults.editor.showLineNumbers,
                highlightActiveLine: typeof rawEditor.highlightActiveLine === "boolean" ? rawEditor.highlightActiveLine : defaults.editor.highlightActiveLine,
                showWhitespace: typeof rawEditor.showWhitespace === "boolean" ? rawEditor.showWhitespace : defaults.editor.showWhitespace,
                wordWrap: typeof rawEditor.wordWrap === "boolean" ? rawEditor.wordWrap : defaults.editor.wordWrap,
            },
            visualizer: {
                speed,
                reducedMotion: typeof rawVis.reducedMotion === "boolean" ? rawVis.reducedMotion : defaults.visualizer.reducedMotion,
                showArrayIndices: typeof rawVis.showArrayIndices === "boolean" ? rawVis.showArrayIndices : defaults.visualizer.showArrayIndices,
                showDebugHud: typeof rawVis.showDebugHud === "boolean" ? rawVis.showDebugHud : defaults.visualizer.showDebugHud,
            },
            keybindings: {
                preset,
                overrides,
            },
            syntaxStyle,
            targetLanguage,
        },
        warnings,
    };
}

export function serializeSettingsJson(settings: AppSettings): string {
    return JSON.stringify(settings, null, 2);
}

export type ParseSettingsResult =
    | { ok: true; settings: AppSettings; warnings: string[] }
    | { ok: false; error: string };

export function parseSettingsJson(jsonText: string): ParseSettingsResult {
    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonText);
    } catch {
        return { ok: false, error: "Invalid JSON syntax." };
    }
    if (!isPlainObject(parsed)) {
        return { ok: false, error: "Settings JSON must be an object." };
    }
    const { settings, warnings } = validateSettings(parsed);
    return { ok: true, settings, warnings };
}
