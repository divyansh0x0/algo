import type { EditorPosition } from "../EditorPosition";
import type { EditorModel } from "../model/EditorModel";
import type EditorPresenter from "../presenter/EditorPresenter";
import { FontService } from "../services/FontService";
import { PlainTextHighlighter, type SyntaxHighlighter } from "../services/SyntaxHighlighter";

type MouseEventHandler = (event: MouseEvent) => void;
type KeyboardEventHandler = (event: KeyboardEvent) => void;

export interface EditorViewOptions {
    highlighter?: SyntaxHighlighter;
    presenterFactory?: (view: EditorView) => EditorPresenter;
}

export class EditorView {
    private presenter: EditorPresenter | null = null;
    private readonly highlighter: SyntaxHighlighter;
    private readonly textLayer: HTMLDivElement;
    private readonly caretEl: HTMLDivElement;
    private readonly gutter: HTMLDivElement;
    private fontservice: FontService;
    private readonly activeRowElement: HTMLDivElement;
    private readonly traceRowElement: HTMLDivElement;
    private readonly selectionEl: HTMLDivElement;
    private readonly inputDetectorEl: HTMLInputElement;
    private readonly handleScrollBound: () => void;
    private lastModel: EditorModel | null = null;
    private highlightedLine: number | null = null;

    constructor(private container: HTMLElement, options: EditorViewOptions = {}) {
        this.highlighter = options.highlighter ?? new PlainTextHighlighter();

        const documentWrapper = document.createElement("div");
        documentWrapper.style.position = "relative";

        this.caretEl = document.createElement("div");
        this.textLayer = document.createElement("div");
        this.gutter = document.createElement("div");
        this.activeRowElement = document.createElement("div");
        this.traceRowElement = document.createElement("div");
        this.selectionEl = document.createElement("div");
        this.inputDetectorEl = document.createElement("input");

        this.textLayer.tabIndex = -1;
        this.inputDetectorEl.type = "text";
        this.inputDetectorEl.setAttribute("aria-label", "Code editor");
        this.inputDetectorEl.setAttribute("autocomplete", "off");
        this.inputDetectorEl.setAttribute("autocapitalize", "off");
        this.inputDetectorEl.setAttribute("spellcheck", "false");

        this.inputDetectorEl.classList.add("yl-editor-input-detector");
        documentWrapper.append(this.caretEl, this.selectionEl, this.textLayer, this.inputDetectorEl);
        this.container.append(this.gutter, documentWrapper, this.activeRowElement, this.traceRowElement);

        this.gutter.classList.add("yl-editor-number-gutter");
        this.caretEl.classList.add("yl-caret");
        this.container.classList.add("yl-editor-wrapper");
        this.activeRowElement.classList.add("yl-document-active-row-marker");
        this.traceRowElement.classList.add("yl-document-trace-row-marker");
        this.traceRowElement.style.display = "none";
        this.textLayer.classList.add("yl-text-layer");
        this.selectionEl.classList.add("yl-selection-container");
        documentWrapper.classList.add("yl-document-wrapper");

        this.handleScrollBound = () => {
            if (this.lastModel) {
                this.syncOverlays(this.lastModel);
            }
        };
        this.textLayer.addEventListener("scroll", this.handleScrollBound);

        this.fontservice = new FontService(container);
        this.fontservice.init();

        if (options.presenterFactory) {
            this.presenter = options.presenterFactory(this);
        }
    }

    attachPresenter(presenter: EditorPresenter): void {
        this.presenter = presenter;
    }

    setHighlightedLine(line: number | null): void {
        this.highlightedLine = line;
        if (this.lastModel) {
            this.syncOverlays(this.lastModel);
        } else {
            this.traceRowElement.style.display = "none";
        }
    }

    onKeyDown(handler: KeyboardEventHandler): void {
        this.inputDetectorEl.onkeydown = handler;
    }

    onKeyUp(handler: KeyboardEventHandler): void {
        this.container.addEventListener("keyup", handler);
    }

    onMouseDown(handler: MouseEventHandler): void {
        this.textLayer.onmousedown = (e) => {
            handler(e);
            this.inputDetectorEl.focus();
        };
    }

    onMouseUp(handler: MouseEventHandler): void {
        this.container.addEventListener("mouseup", handler);
    }

    render(model: EditorModel): void {
        this.lastModel = model;
        const doc = model.doc;
        const lineCount = doc.getLineCount();
        const charHeight = this.fontservice.getCharHeight();
        const caretOffset = model.carets[0] ?? 0;
        const caretPos = doc.getLineAndColumn(caretOffset);

        const textFragment = document.createDocumentFragment();
        for (let i = 0; i < lineCount; i++) {
            const line = doc.getLineText(i);
            const rowEl = document.createElement("div");
            rowEl.className = i === caretPos.line ? "yl-document-row active" : "yl-document-row";
            rowEl.style.height = `${charHeight}px`;

            for (const token of this.highlighter.tokenizeLine(line)) {
                const span = document.createElement("span");
                span.className = token.kind;
                span.textContent = token.text;
                rowEl.appendChild(span);
            }
            textFragment.appendChild(rowEl);
        }
        this.textLayer.replaceChildren(textFragment);

        if (this.gutter.children.length !== lineCount) {
            const gutterFragment = document.createDocumentFragment();
            for (let i = 1; i <= lineCount; i++) {
                const lineNumEl = document.createElement("span");
                lineNumEl.style.height = `${charHeight}px`;
                lineNumEl.textContent = String(i);
                gutterFragment.appendChild(lineNumEl);
            }
            this.gutter.replaceChildren(gutterFragment);
        }

        this.syncOverlays(model);
    }

    private syncOverlays(model: EditorModel): void {
        const doc = model.doc;
        const charHeight = this.fontservice.getCharHeight();
        const charWidth = this.fontservice.getCharWidth();
        const scrollLeft = this.textLayer.scrollLeft;
        const scrollTop = this.textLayer.scrollTop;

        const caretOffset = model.carets[0] ?? 0;
        const caretPos = doc.getLineAndColumn(caretOffset);
        const caretLeft = charWidth * caretPos.column - scrollLeft;
        const caretTop = charHeight * caretPos.line - scrollTop;

        this.caretEl.style.left = `${caretLeft}px`;
        this.caretEl.style.top = `${caretTop}px`;
        this.caretEl.style.height = `${charHeight}px`;

        this.inputDetectorEl.style.height = `${charHeight}px`;
        this.inputDetectorEl.style.top = `${caretTop}px`;
        this.inputDetectorEl.style.left = `${caretLeft}px`;

        this.activeRowElement.style.top = `${caretTop}px`;
        this.activeRowElement.style.height = `${charHeight}px`;

        if (this.highlightedLine !== null && this.highlightedLine >= 0 && this.highlightedLine < doc.getLineCount()) {
            this.traceRowElement.style.display = "block";
            this.traceRowElement.style.top = `${charHeight * this.highlightedLine - scrollTop}px`;
            this.traceRowElement.style.height = `${charHeight}px`;
        } else {
            this.traceRowElement.style.display = "none";
        }

        this.gutter.style.transform = `translateY(${-scrollTop}px)`;

        const selectionFragment = document.createDocumentFragment();
        for (const selection of model.selections) {
            const start = doc.getLineAndColumn(selection.min());
            const end = doc.getLineAndColumn(selection.max());

            const startSelectionEl = document.createElement("div");
            startSelectionEl.className = "yl-editor-selection";
            startSelectionEl.style.top = `${start.line * charHeight - scrollTop}px`;
            startSelectionEl.style.left = `${start.column * charWidth - scrollLeft}px`;
            startSelectionEl.style.height = `${charHeight}px`;

            if (start.line === end.line) {
                startSelectionEl.style.width = `${(end.column - start.column) * charWidth}px`;
            } else {
                startSelectionEl.style.width = "100%";

                const endSelectionEl = document.createElement("div");
                endSelectionEl.className = "yl-editor-selection";
                endSelectionEl.style.top = `${end.line * charHeight - scrollTop}px`;
                endSelectionEl.style.left = `${-scrollLeft}px`;
                endSelectionEl.style.width = `${end.column * charWidth}px`;
                endSelectionEl.style.height = `${charHeight}px`;

                const lineDifference = end.line - start.line - 1;
                if (lineDifference >= 1) {
                    const middleSelectionEl = document.createElement("div");
                    middleSelectionEl.className = "yl-editor-selection";
                    middleSelectionEl.style.top = `${(start.line + 1) * charHeight - scrollTop}px`;
                    middleSelectionEl.style.left = "0";
                    middleSelectionEl.style.width = "100%";
                    middleSelectionEl.style.height = `${charHeight * lineDifference}px`;
                    selectionFragment.appendChild(middleSelectionEl);
                }
                selectionFragment.appendChild(endSelectionEl);
            }
            selectionFragment.appendChild(startSelectionEl);
        }
        this.selectionEl.replaceChildren(selectionFragment);
    }

    getCode(): string {
        return this.presenter?.getCode() ?? "";
    }

    setCode(code: string): void {
        this.presenter?.setCode(code);
    }

    getEditorPosition(x: number, y: number): EditorPosition {
        const charHeight = this.fontservice.getCharHeight();
        const charWidth = this.fontservice.getCharWidth();
        const boundingBox = this.textLayer.getBoundingClientRect();
        const row = charHeight > 0 ? Math.floor((y - boundingBox.top + this.textLayer.scrollTop) / charHeight) : 0;
        const col = charWidth > 0 ? Math.floor((x - boundingBox.left + this.textLayer.scrollLeft) / charWidth) : 0;
        return { line: row, column: col };
    }

    dispose(): void {
        this.textLayer.removeEventListener("scroll", this.handleScrollBound);
        this.inputDetectorEl.onkeydown = null;
        this.textLayer.onmousedown = null;
        this.presenter?.dispose();
        this.fontservice.dispose();
    }
}
