import { DefaultDarkTheme, DefaultLightTheme, type ThemeStyle } from "./ThemeStyle";

export enum ThemeMode {
    LIGHT = "light",
    DARK = "dark",
    AUTO = "auto"
}

export type ThemeType = "light" | "dark";
export type ThemeChangeListener = (themeType: ThemeType, themeMode: ThemeMode, theme: ThemeStyle) => void;

export const ThemeManager = (function () {
    let lightTheme: ThemeStyle = DefaultLightTheme;
    let darkTheme: ThemeStyle = DefaultDarkTheme;

    let currentTheme: ThemeStyle = DefaultLightTheme;
    let currentThemeType: ThemeType = "light";
    let themeMode: ThemeMode = ThemeMode.AUTO;

    let mediaQuery: MediaQueryList | null = null;
    let mediaListener: ((event: MediaQueryListEvent) => void) | null = null;

    const listeners = new Set<ThemeChangeListener>();

    function setWebsiteTheme(themeName: ThemeType): void {
        if (typeof document !== "undefined" && document.documentElement) {
            document.documentElement.dataset.theme = themeName;
        }
    }

    function notifyListeners(): void {
        for (const listener of listeners) {
            listener(currentThemeType, themeMode, currentTheme);
        }
    }

    function detachSystemThemeListener(): void {
        if (mediaQuery && mediaListener) {
            mediaQuery.removeEventListener("change", mediaListener);
        }
        mediaQuery = null;
        mediaListener = null;
    }

    function applyResolvedTheme(themeName: ThemeType): void {
        currentThemeType = themeName;
        currentTheme = themeName === "dark" ? darkTheme : lightTheme;
        setWebsiteTheme(themeName);
        notifyListeners();
    }

    function applySystemTheme(): void {
        detachSystemThemeListener();

        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            applyResolvedTheme("light");
            return;
        }

        mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        mediaListener = (event: MediaQueryListEvent) => {
            if (themeMode !== ThemeMode.AUTO) return;
            applyResolvedTheme(event.matches ? "dark" : "light");
        };

        applyResolvedTheme(mediaQuery.matches ? "dark" : "light");
        mediaQuery.addEventListener("change", mediaListener);
    }

    function updateTheme(): void {
        switch (themeMode) {
            case ThemeMode.LIGHT:
                detachSystemThemeListener();
                applyResolvedTheme("light");
                break;
            case ThemeMode.DARK:
                detachSystemThemeListener();
                applyResolvedTheme("dark");
                break;
            case ThemeMode.AUTO:
                applySystemTheme();
                break;
        }
    }

    return {
        setThemes(light: ThemeStyle, dark: ThemeStyle): void {
            lightTheme = light;
            darkTheme = dark;
            updateTheme();
        },

        setThemeMode(type: ThemeMode): void {
            themeMode = type;
            updateTheme();
        },

        get(): ThemeStyle {
            return currentTheme;
        },

        color<K extends keyof ThemeStyle>(key: K): ThemeStyle[K] {
            return currentTheme[key];
        },

        getMode(): ThemeMode {
            return themeMode;
        },

        getThemeType(): ThemeType {
            return currentThemeType;
        },

        subscribe(listener: ThemeChangeListener): () => void {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },

        unsubscribe(listener: ThemeChangeListener): void {
            listeners.delete(listener);
        }
    };
})();
