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

export interface HslColor {
    h: number; // 0..360
    s: number; // 0..100
    l: number; // 0..100
}

export interface HsvColor {
    h: number; // 0..360
    s: number; // 0..100
    v: number; // 0..100
}

export function hexToHsl(hex: string): HslColor {
    const [rRaw, gRaw, bRaw] = hexToRgb(hex);
    const r = rRaw / 255;
    const g = gRaw / 255;
    const b = bRaw / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const l = (max + min) / 2;

    let h = 0;
    let s = 0;
    if (delta !== 0) {
        s = delta / (1 - Math.abs(2 * l - 1));
        switch (max) {
            case r:
                h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
                break;
            case g:
                h = ((b - r) / delta + 2) * 60;
                break;
            default:
                h = ((r - g) / delta + 4) * 60;
                break;
        }
    }

    return {
        h: Math.round(h) % 360,
        s: Math.round(s * 100),
        l: Math.round(l * 100),
    };
}

export function hslToHex(h: number, s: number, l: number): string {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, s)) / 100;
    const light = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;

    let r = 0;
    let g = 0;
    let b = 0;
    if (hue < 60) {
        r = c; g = x;
    } else if (hue < 120) {
        r = x; g = c;
    } else if (hue < 180) {
        g = c; b = x;
    } else if (hue < 240) {
        g = x; b = c;
    } else if (hue < 300) {
        r = x; b = c;
    } else {
        r = c; b = x;
    }

    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function hexToHsv(hex: string): HsvColor {
    const [rRaw, gRaw, bRaw] = hexToRgb(hex);
    const r = rRaw / 255;
    const g = gRaw / 255;
    const b = bRaw / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
        switch (max) {
            case r:
                h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
                break;
            case g:
                h = ((b - r) / delta + 2) * 60;
                break;
            default:
                h = ((r - g) / delta + 4) * 60;
                break;
        }
    }

    const s = max === 0 ? 0 : delta / max;
    return {
        h: ((h % 360) + 360) % 360,
        s: s * 100,
        v: max * 100,
    };
}

export function hsvToHex(h: number, s: number, v: number): string {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, s)) / 100;
    const val = Math.max(0, Math.min(100, v)) / 100;
    const c = val * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = val - c;

    let r = 0;
    let g = 0;
    let b = 0;
    if (hue < 60) {
        r = c; g = x;
    } else if (hue < 120) {
        r = x; g = c;
    } else if (hue < 180) {
        g = c; b = x;
    } else if (hue < 240) {
        g = x; b = c;
    } else if (hue < 300) {
        r = x; b = c;
    } else {
        r = c; b = x;
    }

    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Generates a readable opposite-theme color from a source hex while preserving hue
 * and ensuring comfortable contrast against the target theme background.
 */
export function derivePairedColor(sourceHex: string, sourceBase: ResolvedThemeBase): string {
    if (!isValidHexColor(sourceHex)) {
        return sourceBase === "light" ? "#60a5fa" : "#2563eb";
    }
    const hsl = hexToHsl(normalizeHexColor(sourceHex));
    const targetBg = sourceBase === "light" ? "#0a0a0a" : "#ffffff";

    // Neutral colors simply mirror lightness around the midpoint.
    if (hsl.s < 8) {
        const targetL = sourceBase === "light"
            ? Math.max(58, Math.min(96, 100 - hsl.l))
            : Math.min(45, Math.max(4, 100 - hsl.l));
        return hslToHex(hsl.h, hsl.s, targetL);
    }

    let sat = sourceBase === "light"
        ? Math.min(90, Math.max(35, Math.round(hsl.s * 0.92)))
        : Math.min(92, Math.max(38, Math.round(hsl.s * 0.98)));
    let light = sourceBase === "light"
        ? Math.max(62, Math.min(82, 108 - hsl.l))
        : Math.min(48, Math.max(24, 104 - hsl.l));

    let candidate = hslToHex(hsl.h, sat, light);
    const step = sourceBase === "light" ? 3 : -3;

    // Nudge lightness gently until WCAG AA text contrast (4.5:1) is reached.
    for (let i = 0; i < 14; i++) {
        if (getContrastRatio(candidate, targetBg) >= 4.5) break;
        light = Math.max(8, Math.min(94, light + step));
        if (i > 6) sat = Math.max(20, sat - 4);
        candidate = hslToHex(hsl.h, sat, light);
    }

    return candidate;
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
