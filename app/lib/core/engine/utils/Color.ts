import { MathUtils } from "../../utils/MathUtils";

export interface RGBA {
    r: number;
    g: number;
    b: number;
    a: number;
}

export class Color {
    rgba: RGBA;

    constructor(hex: string);
    constructor(r: number, g: number, b: number, a?: number);
    constructor(...args: [string] | [number, number, number, number?]) {
        if (typeof args[0] === "string") {
            this.rgba = Color.hexToRgba(args[0]);
        } else {
            const [r = 0, g = 0, b = 0, a = 1] = args;
            this.rgba = {
                r: MathUtils.clamp(r, 0, 255),
                g: MathUtils.clamp(g, 0, 255),
                b: MathUtils.clamp(b, 0, 255),
                a: MathUtils.clamp(a, 0, 1)
            };
        }
    }

    get r(): number {
        return this.rgba.r;
    }

    set r(value: number) {
        this.rgba.r = MathUtils.clamp(Math.round(value), 0, 255);
    }

    get g(): number {
        return this.rgba.g;
    }

    set g(value: number) {
        this.rgba.g = MathUtils.clamp(Math.round(value), 0, 255);
    }

    get b(): number {
        return this.rgba.b;
    }

    set b(value: number) {
        this.rgba.b = MathUtils.clamp(Math.round(value), 0, 255);
    }

    get a(): number {
        return this.rgba.a;
    }

    set a(value: number) {
        this.rgba.a = MathUtils.clamp(value, 0, 1);
    }

    get hex(): string {
        return Color.getHex(this.r, this.g, this.b, this.a);
    }

    static hexToRgba(hex: string): RGBA {
        hex = hex.replace(/^#/, "");

        if (![3, 4, 6, 8].includes(hex.length)) {
            throw new Error(`Invalid hex color code '${hex}'. Must be 3, 4, 6, or 8 digits.`);
        }

        if (hex.length === 3 || hex.length === 4) {
            hex = hex.split("").map(char => char + char).join("");
        }

        let a = 1;
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (hex.length === 8) {
            a = parseInt(hex.slice(6, 8), 16) / 255;
        }

        a = Math.round(a * 100) / 100;
        return { r, g, b, a };
    }

    static getHex(r: number, g: number, b: number, a?: number): string {
        const rHex = MathUtils.clamp(Math.round(r), 0, 255).toString(16).padStart(2, "0");
        const gHex = MathUtils.clamp(Math.round(g), 0, 255).toString(16).padStart(2, "0");
        const bHex = MathUtils.clamp(Math.round(b), 0, 255).toString(16).padStart(2, "0");
        if (a === undefined || a >= 1) {
            return `#${rHex}${gHex}${bHex}`;
        }
        const aHex = MathUtils.clamp(Math.round(a * 255), 0, 255).toString(16).padStart(2, "0");
        return `#${rHex}${gHex}${bHex}${aHex}`;
    }

    toString(): string {
        if (this.a === 1) {
            return `rgb(${this.r}, ${this.g}, ${this.b})`;
        }
        return `rgba(${this.r}, ${this.g}, ${this.b}, ${this.a.toFixed(2)})`;
    }
}
