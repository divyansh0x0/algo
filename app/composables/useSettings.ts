import { computed } from 'vue';
import {
    BUILT_IN_THEME_PRESETS,
    createDefaultSettings,
    DEFAULT_DARK_SYNTAX,
    DEFAULT_LIGHT_SYNTAX,
    derivePairedColor,
    getReadableTextOnColor,
    hexToRgba,
    isValidHexColor,
    normalizeHexColor,
    parseSettingsJson,
    serializeSettingsJson,
    shiftHexBrightness,
    validateSettings,
    type AppSettings,
    type EditorPreferences,
    type KeybindingPresetId,
    type ResolvedThemeBase,
    type SyntaxStyleId,
    type SyntaxTokenColors,
    type TargetLanguageId,
    type ThemeModeValue,
    type ThemePreset,
    type VisualizerPreferences,
} from '../lib/core/settings';
import { createThemeStyle, ThemeManager, ThemeMode } from '../lib/core/engine/theme';

const SETTINGS_STORAGE_KEY = 'algo-studio-settings';

const SYNTAX_CSS_VARS: Record<keyof SyntaxTokenColors, string> = {
    keyword: '--yasl-keyword-color',
    string: '--yasl-string-color',
    number: '--yasl-number-color',
    comment: '--yasl-comment-color',
    identifier: '--yasl-identifier-color',
    error: '--yasl-error-color',
};

function readSavedSettings(): AppSettings {
    if (!import.meta.client || typeof localStorage === 'undefined') {
        return createDefaultSettings();
    }
    try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (!raw) return createDefaultSettings();
        const parsed = parseSettingsJson(raw);
        if (parsed.ok) return parsed.settings;
    } catch {
        // Ignore storage errors and fall back to defaults.
    }
    return createDefaultSettings();
}

function writeSavedSettings(settings: AppSettings): void {
    if (!import.meta.client || typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, serializeSettingsJson(settings));
    } catch {
        // Ignore quota or privacy mode errors.
    }
}

function toThemeModeEnum(mode: ThemeModeValue): ThemeMode {
    if (mode === 'light') return ThemeMode.LIGHT;
    if (mode === 'dark') return ThemeMode.DARK;
    return ThemeMode.AUTO;
}

function resolveAccent(settings: AppSettings, resolvedBase: ResolvedThemeBase): string {
    const raw = resolvedBase === 'dark' ? settings.theme.accentDark : settings.theme.accentLight;
    if (isValidHexColor(raw)) return normalizeHexColor(raw);
    return resolvedBase === 'dark' ? '#60a5fa' : '#2563eb';
}

function applyAccentAndSyntaxVars(root: HTMLElement, settings: AppSettings, resolvedBase: ResolvedThemeBase): void {
    const accent = resolveAccent(settings, resolvedBase);
    const hoverShift = resolvedBase === 'dark' ? 22 : -18;
    const activeShift = resolvedBase === 'dark' ? -22 : -36;

    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', shiftHexBrightness(accent, hoverShift));
    root.style.setProperty('--accent-active', shiftHexBrightness(accent, activeShift));
    root.style.setProperty('--accent-soft', hexToRgba(accent, resolvedBase === 'dark' ? 0.18 : 0.14));
    root.style.setProperty('--on-accent', getReadableTextOnColor(accent));

    const baseSyntax = resolvedBase === 'dark' ? DEFAULT_DARK_SYNTAX : DEFAULT_LIGHT_SYNTAX;
    const customMap = resolvedBase === 'dark' ? settings.theme.customSyntaxDark : settings.theme.customSyntaxLight;
    const keys = Object.keys(SYNTAX_CSS_VARS) as (keyof SyntaxTokenColors)[];
    for (const key of keys) {
        const customValue = customMap[key];
        const cssVar = SYNTAX_CSS_VARS[key];
        root.style.setProperty(
            cssVar,
            customValue && isValidHexColor(customValue)
                ? normalizeHexColor(customValue)
                : baseSyntax[key],
        );
    }
}

function applyCssAndTheme(settings: AppSettings): void {
    if (!import.meta.client || typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!root) return;

    root.style.setProperty('--font-sans', settings.uiFont);
    root.style.setProperty('--font-mono', settings.editor.monoFont);
    root.style.setProperty('--ui-scale', String(settings.uiScale));

    if (settings.visualizer.reducedMotion) {
        root.dataset.reducedMotion = 'true';
    } else {
        delete root.dataset.reducedMotion;
    }

    const lightAccent = isValidHexColor(settings.theme.accentLight) ? normalizeHexColor(settings.theme.accentLight) : '#2563eb';
    const darkAccent = isValidHexColor(settings.theme.accentDark) ? normalizeHexColor(settings.theme.accentDark) : '#60a5fa';
    const lightTheme = createThemeStyle('light', lightAccent);
    const darkTheme = createThemeStyle('dark', darkAccent);

    ThemeManager.setThemes(lightTheme, darkTheme);
    ThemeManager.setThemeMode(toThemeModeEnum(settings.theme.mode));
    applyAccentAndSyntaxVars(root, settings, ThemeManager.getThemeType());
}

export function useSettings() {
    const settings = useState<AppSettings>('app-settings', () => createDefaultSettings());
    const initialized = useState<boolean>('app-settings-initialized', () => false);
    const drawerOpen = useState<boolean>('settings-drawer-open', () => false);
    const themeManager = useThemeManager();

    function commit(next: AppSettings): void {
        settings.value = next;
        writeSavedSettings(next);
        applyCssAndTheme(next);
        themeManager.themeType.value = ThemeManager.getThemeType();
        themeManager.themeMode.value = ThemeManager.getMode();
    }

    if (import.meta.client && !initialized.value) {
        initialized.value = true;
        const loaded = readSavedSettings();
        settings.value = loaded;
        applyCssAndTheme(loaded);

        ThemeManager.subscribe((nextType, nextMode) => {
            themeManager.themeType.value = nextType;
            themeManager.themeMode.value = nextMode;
            const modeValue: ThemeModeValue = nextMode === ThemeMode.LIGHT
                ? 'light'
                : nextMode === ThemeMode.DARK
                    ? 'dark'
                    : 'auto';
            if (settings.value.theme.mode !== modeValue) {
                const updated: AppSettings = {
                    ...settings.value,
                    theme: {
                        ...settings.value.theme,
                        mode: modeValue,
                    },
                };
                settings.value = updated;
                writeSavedSettings(updated);
            }
            const root = document.documentElement;
            if (root) {
                applyAccentAndSyntaxVars(root, settings.value, nextType);
            }
        });
    }

    const allPresets = computed<ThemePreset[]>(() => [
        ...BUILT_IN_THEME_PRESETS,
        ...settings.value.theme.customPresets,
    ]);

    const effectiveSyntaxLight = computed<SyntaxTokenColors>(() => ({
        ...DEFAULT_LIGHT_SYNTAX,
        ...settings.value.theme.customSyntaxLight,
    }));

    const effectiveSyntaxDark = computed<SyntaxTokenColors>(() => ({
        ...DEFAULT_DARK_SYNTAX,
        ...settings.value.theme.customSyntaxDark,
    }));

    const effectiveSyntax = computed<SyntaxTokenColors>(() => (
        themeManager.themeType.value === 'dark' ? effectiveSyntaxDark.value : effectiveSyntaxLight.value
    ));

    function setThemeMode(mode: ThemeModeValue): void {
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                mode,
                activePresetId: null,
            },
        });
    }

    function setAccentPair(lightHex: string, darkHex: string): boolean {
        if (!isValidHexColor(lightHex) || !isValidHexColor(darkHex)) return false;
        const light = normalizeHexColor(lightHex);
        const dark = normalizeHexColor(darkHex);
        const resolved = themeManager.themeType.value === 'dark' ? dark : light;
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                accent: resolved,
                accentLight: light,
                accentDark: dark,
                activePresetId: null,
            },
        });
        return true;
    }

    function setAccent(hex: string): boolean {
        if (!isValidHexColor(hex)) return false;
        const norm = normalizeHexColor(hex);
        const isDark = themeManager.themeType.value === 'dark';
        return isDark
            ? setAccentPair(derivePairedColor(norm, 'dark'), norm)
            : setAccentPair(norm, derivePairedColor(norm, 'light'));
    }

    function setSyntaxColorPair(token: keyof SyntaxTokenColors, lightHex: string, darkHex: string): boolean {
        if (!isValidHexColor(lightHex) || !isValidHexColor(darkHex)) return false;
        const light = normalizeHexColor(lightHex);
        const dark = normalizeHexColor(darkHex);
        const isDark = themeManager.themeType.value === 'dark';
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: null,
                customSyntax: {
                    ...settings.value.theme.customSyntax,
                    [token]: isDark ? dark : light,
                },
                customSyntaxLight: {
                    ...settings.value.theme.customSyntaxLight,
                    [token]: light,
                },
                customSyntaxDark: {
                    ...settings.value.theme.customSyntaxDark,
                    [token]: dark,
                },
            },
        });
        return true;
    }

    function setSyntaxColor(token: keyof SyntaxTokenColors, hex: string): boolean {
        if (!isValidHexColor(hex)) return false;
        const norm = normalizeHexColor(hex);
        const isDark = themeManager.themeType.value === 'dark';
        return isDark
            ? setSyntaxColorPair(token, derivePairedColor(norm, 'dark'), norm)
            : setSyntaxColorPair(token, norm, derivePairedColor(norm, 'light'));
    }

    function resetSyntaxColors(): void {
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: null,
                customSyntax: {},
                customSyntaxLight: {},
                customSyntaxDark: {},
            },
        });
    }

    function applyPreset(preset: ThemePreset): void {
        const isDark = preset.base === 'dark';
        const lightAccent = isDark ? derivePairedColor(preset.accent, 'dark') : preset.accent;
        const darkAccent = isDark ? preset.accent : derivePairedColor(preset.accent, 'light');
        const nextSyntaxLight = preset.builtIn
            ? {}
            : (isDark
                ? Object.fromEntries(Object.entries(preset.syntax).map(([k, v]) => [k, derivePairedColor(v, 'dark')])) as Partial<SyntaxTokenColors>
                : { ...preset.syntax });
        const nextSyntaxDark = preset.builtIn
            ? {}
            : (isDark
                ? { ...preset.syntax }
                : Object.fromEntries(Object.entries(preset.syntax).map(([k, v]) => [k, derivePairedColor(v, 'light')])) as Partial<SyntaxTokenColors>);

        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                mode: preset.base,
                accent: preset.accent,
                accentLight: lightAccent,
                accentDark: darkAccent,
                activePresetId: preset.id,
                customSyntax: preset.builtIn ? {} : { ...preset.syntax },
                customSyntaxLight: nextSyntaxLight,
                customSyntaxDark: nextSyntaxDark,
            },
        });
    }

    function saveCustomPreset(rawName: string): ThemePreset | null {
        const name = rawName.trim().slice(0, 40);
        if (!name) return null;
        const base: ResolvedThemeBase = themeManager.themeType.value === 'dark' ? 'dark' : 'light';
        const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const preset: ThemePreset = {
            id,
            name,
            base,
            accent: settings.value.theme.accent,
            syntax: { ...effectiveSyntax.value },
            builtIn: false,
        };
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: id,
                customPresets: [...settings.value.theme.customPresets, preset],
            },
        });
        return preset;
    }

    function renameCustomPreset(id: string, rawName: string): boolean {
        const name = rawName.trim().slice(0, 40);
        if (!name) return false;
        const exists = settings.value.theme.customPresets.some((p) => p.id === id);
        if (!exists) return false;
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                customPresets: settings.value.theme.customPresets.map((p) => (p.id === id ? { ...p, name } : p)),
            },
        });
        return true;
    }

    function deleteCustomPreset(id: string): void {
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: settings.value.theme.activePresetId === id ? null : settings.value.theme.activePresetId,
                customPresets: settings.value.theme.customPresets.filter((p) => p.id !== id),
            },
        });
    }

    function updateEditor(patch: Partial<EditorPreferences>): void {
        const next = validateSettings({
            ...settings.value,
            editor: {
                ...settings.value.editor,
                ...patch,
            },
        }).settings;
        commit(next);
    }

    function updateVisualizer(patch: Partial<VisualizerPreferences>): void {
        const next = validateSettings({
            ...settings.value,
            visualizer: {
                ...settings.value.visualizer,
                ...patch,
            },
        }).settings;
        commit(next);
    }

    function setUiFont(font: string): void {
        const next = validateSettings({
            ...settings.value,
            uiFont: font,
        }).settings;
        commit(next);
    }

    function setUiScale(scale: number): void {
        const next = validateSettings({
            ...settings.value,
            uiScale: scale,
        }).settings;
        commit(next);
    }

    function setSyntaxStyle(style: SyntaxStyleId): void {
        commit({
            ...settings.value,
            syntaxStyle: style,
        });
    }

    function setTargetLanguage(lang: TargetLanguageId): void {
        commit({
            ...settings.value,
            targetLanguage: lang,
        });
    }

    function setKeybindingPreset(preset: KeybindingPresetId): void {
        commit({
            ...settings.value,
            keybindings: {
                preset,
                overrides: {},
            },
        });
    }

    function setKeybindingOverride(actionId: string, shortcut: string): void {
        const cleaned = shortcut.trim();
        if (!cleaned) return;
        commit({
            ...settings.value,
            keybindings: {
                ...settings.value.keybindings,
                overrides: {
                    ...settings.value.keybindings.overrides,
                    [actionId]: cleaned,
                },
            },
        });
    }

    function clearKeybindingOverride(actionId: string): void {
        const nextOverrides: Record<string, string> = {};
        for (const [key, value] of Object.entries(settings.value.keybindings.overrides)) {
            if (key !== actionId) {
                nextOverrides[key] = value;
            }
        }
        commit({
            ...settings.value,
            keybindings: {
                ...settings.value.keybindings,
                overrides: nextOverrides,
            },
        });
    }

    function resetKeybindings(): void {
        commit({
            ...settings.value,
            keybindings: {
                ...settings.value.keybindings,
                overrides: {},
            },
        });
    }

    function resetAll(): void {
        commit(createDefaultSettings());
    }

    function exportJson(): string {
        return serializeSettingsJson(settings.value);
    }

    function importJson(jsonText: string): { ok: true; warnings: string[] } | { ok: false; error: string } {
        const result = parseSettingsJson(jsonText);
        if (!result.ok) return result;
        commit(result.settings);
        return { ok: true, warnings: result.warnings };
    }

    function openDrawer(): void {
        drawerOpen.value = true;
    }

    function closeDrawer(): void {
        drawerOpen.value = false;
    }

    function toggleDrawer(): void {
        drawerOpen.value = !drawerOpen.value;
    }

    return {
        settings,
        drawerOpen,
        allPresets,
        effectiveSyntax,
        effectiveSyntaxLight,
        effectiveSyntaxDark,
        setThemeMode,
        setAccent,
        setAccentPair,
        setSyntaxColor,
        setSyntaxColorPair,
        resetSyntaxColors,
        applyPreset,
        saveCustomPreset,
        renameCustomPreset,
        deleteCustomPreset,
        updateEditor,
        updateVisualizer,
        setUiFont,
        setUiScale,
        setSyntaxStyle,
        setTargetLanguage,
        setKeybindingPreset,
        setKeybindingOverride,
        clearKeybindingOverride,
        resetKeybindings,
        resetAll,
        exportJson,
        importJson,
        openDrawer,
        closeDrawer,
        toggleDrawer,
    };
}
