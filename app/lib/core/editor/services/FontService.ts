export class FontService {
    private span: HTMLSpanElement;
    private charWidth = 0;
    private charHeight = 0;
    private disposed = false;
    private static readonly testString = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    constructor(private container: HTMLElement) {
        this.span = document.createElement("span");
        this.container.appendChild(this.span);

        this.applyMetricsStyles();
        this.span.innerText = FontService.testString;

        if (typeof document !== "undefined" && document.fonts?.ready) {
            document.fonts.ready.then(() => {
                if (!this.disposed) {
                    this.init();
                }
            });
        }
    }

    private applyMetricsStyles(): void {
        const computedStyles = window.getComputedStyle(this.container);
        this.span.style.fontFamily = computedStyles.fontFamily;
        this.span.style.fontSize = computedStyles.fontSize;
        this.span.style.fontWeight = computedStyles.fontWeight;
        this.span.style.lineHeight = computedStyles.lineHeight;
        this.span.style.position = "fixed";
        this.span.style.whiteSpace = "pre";
        this.span.style.top = "-99999px";
        this.span.style.left = "-99999px";
        this.span.style.padding = "0";
        this.span.style.border = "none";
        this.span.style.margin = "0";
        this.span.style.visibility = "hidden";
    }

    init(): void {
        if (this.disposed) return;
        this.applyMetricsStyles();
        this.charWidth = this.span.offsetWidth / FontService.testString.length;
        this.charHeight = this.span.offsetHeight;
    }

    getCharHeight(): number {
        return this.charHeight;
    }

    getCharWidth(): number {
        return this.charWidth;
    }

    dispose(): void {
        this.disposed = true;
        this.span.remove();
    }
}
