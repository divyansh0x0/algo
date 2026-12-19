import { Color } from "../utils";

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

export const DefaultLightTheme: ThemeStyle = {
    primary: new Color("#2563eb"),
    secondary: new Color("#525252"),
    background: new Color("#ffffff"),
    surface: new Color("#f5f5f5"),
    textPrimary: new Color("#0a0a0a"),
    textSecondary: new Color("#525252"),
    border: new Color("#e5e5e5"),
    grid: new Color("#ebebeb")
};

export const DefaultDarkTheme: ThemeStyle = {
    primary: new Color("#60a5fa"),
    secondary: new Color("#a3a3a3"),
    background: new Color("#0a0a0a"),
    surface: new Color("#141414"),
    textPrimary: new Color("#f5f5f5"),
    textSecondary: new Color("#a3a3a3"),
    border: new Color("#2a2a2a"),
    grid: new Color("#1f1f1f")
};
