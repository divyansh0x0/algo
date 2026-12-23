import { computed } from 'vue';
import {
    BUILT_IN_THEME_PRESETS,
    createDefaultSettings,
    DEFAULT_DARK_SYNTAX,
    DEFAULT_LIGHT_SYNTAX,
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

function applyAccentAndSyntaxVars(root: HTMLElement, settings: AppSettings, resolvedBase: ResolvedThemeBase): void {
    const accent = isValidHexColor(settings.theme.accent)
        ? normalizeHexColor(settings.theme.accent)
        : '#2563eb';
    const hoverShift = resolvedBase === 'dark' ? 22 : -18;
    const activeShift = resolvedBase === 'dark' ? -22 : -36;

    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', shiftHexBrightness(accent, hoverShift));
    root.style.setProperty('--accent-active', shiftHexBrightness(accent, activeShift));
    root.style.setProperty('--accent-soft', hexToRgba(accent, resolvedBase === 'dark' ? 0.18 : 0.14));
    root.style.setProperty('--on-accent', getReadableTextOnColor(accent));

    const baseSyntax = resolvedBase === 'dark' ? DEFAULT_DARK_SYNTAX : DEFAULT_LIGHT_SYNTAX;
    const keys = Object.keys(SYNTAX_CSS_VARS) as (keyof SyntaxTokenColors)[];
    for (const key of keys) {
        const customValue = settings.theme.customSyntax[key];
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

    const accent = isValidHexColor(settings.theme.accent)
        ? normalizeHexColor(settings.theme.accent)
        : '#2563eb';
    const lightTheme = createThemeStyle('light', accent);
    const darkTheme = createThemeStyle('dark', accent);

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

    const effectiveSyntax = computed<SyntaxTokenColors>(() => {
        const base = themeManager.themeType.value === 'dark' ? DEFAULT_DARK_SYNTAX : DEFAULT_LIGHT_SYNTAX;
        return {
            ...base,
            ...settings.value.theme.customSyntax,
        };
    });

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

    function setAccent(hex: string): boolean {
        if (!isValidHexColor(hex)) return false;
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                accent: normalizeHexColor(hex),
                activePresetId: null,
            },
        });
        return true;
    }

    function setSyntaxColor(token: keyof SyntaxTokenColors, hex: string): boolean {
        if (!isValidHexColor(hex)) return false;
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: null,
                customSyntax: {
                    ...settings.value.theme.customSyntax,
                    [token]: normalizeHexColor(hex),
                },
            },
        });
        return true;
    }

    function resetSyntaxColors(): void {
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                activePresetId: null,
                customSyntax: {},
            },
        });
    }

    function applyPreset(preset: ThemePreset): void {
        commit({
            ...settings.value,
            theme: {
                ...settings.value.theme,
                mode: preset.base,
                accent: preset.accent,
                activePresetId: preset.id,
                customSyntax: preset.builtIn ? {} : { ...preset.syntax },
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
        setThemeMode,
        setAccent,
        setSyntaxColor,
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
