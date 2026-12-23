export const SETTINGS_VERSION = 1;

export type ThemeModeValue = "light" | "dark" | "auto";
export type ResolvedThemeBase = "light" | "dark";
export type KeybindingPresetId = "default" | "vscode";
export type SyntaxStyleId = "yasl" | "javascript" | "python" | "c-java" | "pseudocode";
export type TargetLanguageId = "javascript" | "python" | "cpp" | "java" | "typescript";

export interface SyntaxTokenColors {
    keyword: string;
    string: string;
    number: string;
    comment: string;
    identifier: string;
    error: string;
}

export interface ThemePreset {
    id: string;
    name: string;
    base: ResolvedThemeBase;
    accent: string;
    syntax: SyntaxTokenColors;
    builtIn?: boolean;
}

export interface ThemePreferences {
    mode: ThemeModeValue;
    accent: string;
    accentLight: string;
    accentDark: string;
    activePresetId: string | null;
    customSyntax: Partial<SyntaxTokenColors>;
    customSyntaxLight: Partial<SyntaxTokenColors>;
    customSyntaxDark: Partial<SyntaxTokenColors>;
    customPresets: ThemePreset[];
}

export interface EditorPreferences {
    monoFont: string;
    fontSize: number;
    tabSize: number;
    useSoftTabs: boolean;
    showLineNumbers: boolean;
    highlightActiveLine: boolean;
    showWhitespace: boolean;
    wordWrap: boolean;
}

export interface VisualizerPreferences {
    speed: number;
    reducedMotion: boolean;
    showArrayIndices: boolean;
    showDebugHud: boolean;
}

export interface KeybindingPreferences {
    preset: KeybindingPresetId;
    overrides: Record<string, string>;
}

export interface AppSettings {
    version: number;
    uiFont: string;
    uiScale: number;
    theme: ThemePreferences;
    editor: EditorPreferences;
    visualizer: VisualizerPreferences;
    keybindings: KeybindingPreferences;
    syntaxStyle: SyntaxStyleId;
    targetLanguage: TargetLanguageId;
}

export interface DerivedCanvasThemeColors {
    primary: string;
    secondary: string;
    background: string;
    surface: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    grid: string;
}
