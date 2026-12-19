import type { ThemeStyle } from "../../theme";
import type { Color } from "../../utils/Color";
import type { EntityComponent } from "./EntityComponent";

export class ECBackgroundColor implements EntityComponent {
    constructor(public value?: Color, public themeKey?: keyof ThemeStyle) {
    }
}

export class ECTextColor implements EntityComponent {
    constructor(public value?: Color, public themeKey?: keyof ThemeStyle) {
    }
}

export class ECBorderColor implements EntityComponent {
    constructor(public value?: Color, public themeKey?: keyof ThemeStyle) {
    }
}
