import type { EntityComponent } from "./EntityComponent";

export enum ECDrawableStyle {
    Fill,
    Stroke,
    FillAndStroke,
}

export class ECCircle implements EntityComponent {
    constructor(
        public radius: number,
        public drawStyle: ECDrawableStyle = ECDrawableStyle.Fill
    ) {
    }
}

export class ECRectangle implements EntityComponent {
    constructor(
        public width: number,
        public height: number,
        public drawStyle: ECDrawableStyle = ECDrawableStyle.Fill,
        public radius: number = 0,
        public fillAlpha: number = 1,
    ) {
    }
}

