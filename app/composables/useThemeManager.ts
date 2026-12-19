import { ThemeManager, ThemeMode, type ThemeType } from "../lib/core/engine/theme";

const STORAGE_KEY = "ThemeMode";
const VALID_THEME_MODES = new Set<string>([
    ThemeMode.LIGHT,
    ThemeMode.DARK,
    ThemeMode.AUTO
]);

function readSavedThemeMode(): ThemeMode {
    if (!import.meta.client) return ThemeMode.AUTO;
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && VALID_THEME_MODES.has(saved)) {
            return saved as ThemeMode;
        }
    } catch {
        // Ignore storage access errors and fall back to auto.
    }
    return ThemeMode.AUTO;
}

function saveThemeMode(mode: ThemeMode): void {
    if (!import.meta.client) return;
    try {
        localStorage.setItem(STORAGE_KEY, mode);
    } catch {
        // Ignore storage access errors when saving is blocked.
    }
}

export function useThemeManager() {
    const themeType = useState<ThemeType>("theme-type", () => ThemeManager.getThemeType());
    const themeMode = useState<ThemeMode>("theme-mode", () => ThemeManager.getMode());
    const initialized = useState<boolean>("theme-initialized", () => false);

    if (import.meta.client && !initialized.value) {
        initialized.value = true;

        ThemeManager.subscribe((nextType, nextMode) => {
            themeType.value = nextType;
            themeMode.value = nextMode;
        });

        const initialMode = readSavedThemeMode();
        ThemeManager.setThemeMode(initialMode);
    }

    const setThemeMode = (newThemeMode: ThemeMode) => {
        if (!VALID_THEME_MODES.has(newThemeMode)) return;
        ThemeManager.setThemeMode(newThemeMode);
        saveThemeMode(newThemeMode);
        themeType.value = ThemeManager.getThemeType();
        themeMode.value = ThemeManager.getMode();
    };

    const getThemeMode = (): ThemeMode => {
        return themeMode.value;
    };

    return { setThemeMode, getThemeMode, themeType, themeMode };
}
