export type EasingFunction = (t: number) => number;

export const Easings = {
    linear: (t: number) => t,

    easeInSin: (t: number) => 1 - Math.cos(t * Math.PI / 2),
    easeOutSin: (t: number) => Math.sin(t * Math.PI / 2),
    easeInOutSin: (t: number) => (1 - Math.cos(t * Math.PI)) / 2,

    easeInCubic: (t: number) => t ** 3,
    easeOutCubic: (t: number) => 1 - (1 - t) ** 3,
    easeInOutCubic: (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2,

    easeInQuad: (t: number) => t * t,
    easeOutQuad: (t: number) => 1 - (1 - t) ** 2,
    easeInOutQuad: (t: number) => t < 0.5 ? 2 * t ** 2 : 1 - ((-2 * t + 2) ** 2) / 2,

    easeOutBack: (t: number) => {
        const c1 = 1.4;
        const c3 = c1 + 1;
        return 1 + c3 * ((t - 1) ** 3) + c1 * ((t - 1) ** 2);
    },
};
