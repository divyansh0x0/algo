import {
    SETTINGS_VERSION,
    type AppSettings,
    type KeybindingPresetId,
    type SyntaxStyleId,
    type SyntaxTokenColors,
    type TargetLanguageId,
    type ThemePreset,
} from "./types";

export interface NamedOption<T extends string> {
    id: T;
    label: string;
}

export interface AccentPreset {
    id: string;
    label: string;
    light: string;
    dark: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
    { id: "blue", label: "Blue", light: "#2563eb", dark: "#60a5fa" },
    { id: "indigo", label: "Indigo", light: "#4f46e5", dark: "#818cf8" },
    { id: "teal", label: "Teal", light: "#0f766e", dark: "#2dd4bf" },
    { id: "emerald", label: "Green", light: "#047857", dark: "#34d399" },
    { id: "amber", label: "Amber", light: "#b45309", dark: "#fbbf24" },
    { id: "rose", label: "Rose", light: "#be123c", dark: "#fb7185" },
];

export const IDE_MONO_FONT_OPTIONS: NamedOption<string>[] = [
    { id: "'JetBrains Mono', monospace", label: "JetBrains Mono" },
    { id: "ui-monospace, 'SFMono-Regular', Menlo, monospace", label: "System Monospace" },
    { id: "'Courier New', Courier, monospace", label: "Courier New" },
];

export const UI_FONT_OPTIONS: NamedOption<string>[] = [
    { id: "'Noto Sans', system-ui, -apple-system, sans-serif", label: "Noto Sans" },
    { id: "system-ui, -apple-system, 'Segoe UI', sans-serif", label: "System Sans" },
];

export const KEYBINDING_PRESET_OPTIONS: NamedOption<KeybindingPresetId>[] = [
    { id: "default", label: "Default" },
    { id: "vscode", label: "VS Code" },
];

export const SYNTAX_STYLE_OPTIONS: NamedOption<SyntaxStyleId>[] = [
    { id: "yasl", label: "YASL" },
    { id: "javascript", label: "JavaScript" },
    { id: "python", label: "Python" },
    { id: "c-java", label: "C and Java" },
    { id: "pseudocode", label: "Pseudocode" },
];

export const TARGET_LANGUAGE_OPTIONS: NamedOption<TargetLanguageId>[] = [
    { id: "javascript", label: "JavaScript" },
    { id: "python", label: "Python" },
    { id: "cpp", label: "C++" },
    { id: "java", label: "Java" },
    { id: "typescript", label: "TypeScript" },
];

export const DEFAULT_LIGHT_SYNTAX: SyntaxTokenColors = {
    keyword: "#1d4ed8",
    string: "#14532d",
    number: "#1e40af",
    comment: "#737373",
    identifier: "#0a0a0a",
    error: "#dc2626",
};

export const DEFAULT_DARK_SYNTAX: SyntaxTokenColors = {
    keyword: "#60a5fa",
    string: "#86efac",
    number: "#93c5fd",
    comment: "#8a8a8a",
    identifier: "#f5f5f5",
    error: "#f87171",
};

export const BUILT_IN_THEME_PRESETS: ThemePreset[] = [
    {
        id: "pure-light",
        name: "Pure Light",
        base: "light",
        accent: "#2563eb",
        syntax: { ...DEFAULT_LIGHT_SYNTAX },
        builtIn: true,
    },
    {
        id: "pure-dark",
        name: "Pure Dark",
        base: "dark",
        accent: "#60a5fa",
        syntax: { ...DEFAULT_DARK_SYNTAX },
        builtIn: true,
    },
];

export const FONT_SIZE_RANGE = { min: 11, max: 24 } as const;
export const UI_SCALE_RANGE = { min: 0.85, max: 1.3, step: 0.05 } as const;
export const TAB_SIZE_OPTIONS = [2, 4, 8] as const;
export const PLAYBACK_SPEED_OPTIONS = [0.5, 1, 1.5, 2, 4] as const;

export function createDefaultSettings(): AppSettings {
    return {
        version: SETTINGS_VERSION,
        uiFont: UI_FONT_OPTIONS[0]!.id,
        uiScale: 1,
        theme: {
            mode: "auto",
            accent: "#2563eb",
            accentLight: "#2563eb",
            accentDark: "#60a5fa",
            activePresetId: null,
            customSyntax: {},
            customSyntaxLight: {},
            customSyntaxDark: {},
            customPresets: [],
        },
        editor: {
            monoFont: IDE_MONO_FONT_OPTIONS[0]!.id,
            fontSize: 14,
            tabSize: 4,
            useSoftTabs: true,
            showLineNumbers: true,
            highlightActiveLine: true,
            showWhitespace: true,
            wordWrap: false,
        },
        visualizer: {
            speed: 1,
            reducedMotion: false,
            showArrayIndices: true,
            showDebugHud: false,
        },
        keybindings: {
            preset: "default",
            overrides: {},
        },
        syntaxStyle: "yasl",
        targetLanguage: "javascript",
    };
}
