import { Color } from "../utils";
import { deriveCanvasThemeColors } from "../../settings/contrast";
import type { ResolvedThemeBase } from "../../settings/types";

export type ThemeStyle = {
    primary: Color;
    secondary: Color;
    background: Color;
    surface: Color;
    textPrimary: Color;
    textSecondary: Color;
    border: Color;
    grid: Color;
};

export function createThemeStyle(base: ResolvedThemeBase, accent: string): ThemeStyle {
    const colors = deriveCanvasThemeColors(base, accent);
    return {
        primary: new Color(colors.primary),
        secondary: new Color(colors.secondary),
        background: new Color(colors.background),
        surface: new Color(colors.surface),
        textPrimary: new Color(colors.textPrimary),
        textSecondary: new Color(colors.textSecondary),
        border: new Color(colors.border),
        grid: new Color(colors.grid),
    };
}

export const DefaultLightTheme: ThemeStyle = createThemeStyle("light", "#2563eb");

export const DefaultDarkTheme: ThemeStyle = createThemeStyle("dark", "#60a5fa");
