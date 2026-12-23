import type { DerivedCanvasThemeColors, ResolvedThemeBase } from "./types";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isValidHexColor(value: unknown): value is string {
    return typeof value === "string" && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(value: string): string {
    const trimmed = value.trim().toLowerCase();
    if (trimmed.length === 4) {
        const r = trimmed[1]!;
        const g = trimmed[2]!;
        const b = trimmed[3]!;
        return `#${r}${r}${g}${g}${b}${b}`;
    }
    return trimmed;
}

function hexToRgb(hex: string): [number, number, number] {
    const norm = normalizeHexColor(hex);
    const r = Number.parseInt(norm.slice(1, 3), 16);
    const g = Number.parseInt(norm.slice(3, 5), 16);
    const b = Number.parseInt(norm.slice(5, 7), 16);
    return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`;
}

export function shiftHexBrightness(hex: string, amount: number): string {
    const [r, g, b] = hexToRgb(hex);
    return rgbToHex(r + amount, g + amount, b + amount);
}

export function hexToRgba(hex: string, alpha: number): string {
    const [r, g, b] = hexToRgb(hex);
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
}

function srgbToLinear(channel: number): number {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
    const [r, g, b] = hexToRgb(hex);
    return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
    const lumA = getRelativeLuminance(hexA);
    const lumB = getRelativeLuminance(hexB);
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
}

export function getReadableTextOnColor(hex: string): string {
    const onDark = getContrastRatio(hex, "#0a0a0a");
    const onLight = getContrastRatio(hex, "#ffffff");
    return onLight >= onDark ? "#ffffff" : "#0a0a0a";
}

export function deriveCanvasThemeColors(base: ResolvedThemeBase, accent: string): DerivedCanvasThemeColors {
    const primary = isValidHexColor(accent) ? normalizeHexColor(accent) : (base === "dark" ? "#60a5fa" : "#2563eb");
    if (base === "dark") {
        return {
            primary,
            secondary: "#a3a3a3",
            background: "#0a0a0a",
            surface: "#141414",
            textPrimary: "#f5f5f5",
            textSecondary: "#a3a3a3",
            border: "#2a2a2a",
            grid: "#1f1f1f",
        };
    }
    return {
        primary,
        secondary: "#525252",
        background: "#ffffff",
        surface: "#f5f5f5",
        textPrimary: "#0a0a0a",
        textSecondary: "#525252",
        border: "#e5e5e5",
        grid: "#ebebeb",
    };
}
