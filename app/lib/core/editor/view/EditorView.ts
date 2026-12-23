import type { EditorPosition } from "../EditorPosition";
import type { EditorModel } from "../model/EditorModel";
import type EditorPresenter from "../presenter/EditorPresenter";
import { findMatchingBracket } from "../services/editingHelpers";
import { FontService } from "../services/FontService";
import {
    PlainTextHighlighter,
    type HighlighterState,
    type SyntaxHighlighter,
} from "../services/SyntaxHighlighter";

type MouseEventHandler = (event: MouseEvent) => void;
type KeyboardEventHandler = (event: KeyboardEvent) => void;
type TextInputHandler = (text: string) => void;

export interface EditorDiagnostic {
    line: number;
    column: number;
    endColumn?: number;
    message: string;
    severity?: "error" | "warning";
}

export interface EditorTraceSpan {
    line: number;
    startCol: number;
    endCol: number;
}

export interface EditorTraceCallout {
    title: string;
    lines: string[];
    activeLineOffset: number;
}

export interface SearchMatchRange {
    start: number;
    end: number;
    active: boolean;
}

export interface EditorViewDisplayOptions {
    showLineNumbers?: boolean;
    highlightActiveLine?: boolean;
    showWhitespace?: boolean;
    wordWrap?: boolean;
    fontSize?: number;
    fontFamily?: string;
}

export interface EditorViewOptions {
    highlighter?: SyntaxHighlighter;
    presenterFactory?: (view: EditorView) => EditorPresenter;
}

const VIEWPORT_OVERSCAN = 10;

export class EditorView {
    private presenter: EditorPresenter | null = null;
    private readonly highlighter: SyntaxHighlighter;
    private readonly textLayer: HTMLDivElement;
    private readonly rowsSpacer: HTMLDivElement;
    private readonly caretEl: HTMLDivElement;
    private readonly gutter: HTMLDivElement;
    private readonly gutterSpacer: HTMLDivElement;
    private fontservice: FontService;
    private readonly activeRowElement: HTMLDivElement;
    private readonly traceRowElement: HTMLDivElement;
    private readonly traceSpanElement: HTMLDivElement;
    private readonly traceCalloutElement: HTMLDivElement;
    private readonly selectionEl: HTMLDivElement;
    private readonly searchLayerEl: HTMLDivElement;
    private readonly bracketLayerEl: HTMLDivElement;
    private readonly diagnosticLayerEl: HTMLDivElement;
    private readonly inputDetectorEl: HTMLTextAreaElement;
    private readonly handleScrollBound: () => void;
    private readonly handleCompositionStartBound: () => void;
    private readonly handleCompositionEndBound: (event: CompositionEvent) => void;
    private readonly handleInputBound: (event: Event) => void;
    private readonly handleDblClickBound: (event: MouseEvent) => void;
    private readonly handleGutterMouseDownBound: (event: MouseEvent) => void;
    private lastModel: EditorModel | null = null;
    private highlightedLine: number | null = null;
    private highlightedSpan: EditorTraceSpan | null = null;
    private traceCallout: EditorTraceCallout | null = null;
    private diagnostics: EditorDiagnostic[] = [];
    private searchMatches: SearchMatchRange[] = [];
    private highlightActiveLine = true;

    private isComposing = false;
    private textInputHandler: TextInputHandler | null = null;
    private mouseDoubleClickHandler: MouseEventHandler | null = null;
    private mouseTripleClickHandler: MouseEventHandler | null = null;

    // Incremental rendering state
    private lastDocVersion = -1;
    private lastLineCount = -1;
    private lastCharHeight = -1;
    private lastVisibleStart = -1;
    private lastVisibleEnd = -1;
    private lineStartStates: HighlighterState[] = ["normal"];
    private renderedRows = new Map<number, HTMLDivElement>();
    private renderedGutterRows = new Map<number, HTMLSpanElement>();
    private rafId: number | null = null;
    private pendingModel: EditorModel | null = null;
    private scrollRafId: number | null = null;

    constructor(private container: HTMLElement, options: EditorViewOptions = {}) {
        this.highlighter = options.highlighter ?? new PlainTextHighlighter();

        const documentWrapper = document.createElement("div");
        documentWrapper.style.position = "relative";

        this.caretEl = document.createElement("div");
        this.textLayer = document.createElement("div");
        this.rowsSpacer = document.createElement("div");
        this.gutter = document.createElement("div");
        this.gutterSpacer = document.createElement("div");
        this.activeRowElement = document.createElement("div");
        this.traceRowElement = document.createElement("div");
        this.traceSpanElement = document.createElement("div");
        this.traceCalloutElement = document.createElement("div");
        this.selectionEl = document.createElement("div");
        this.searchLayerEl = document.createElement("div");
        this.bracketLayerEl = document.createElement("div");
        this.diagnosticLayerEl = document.createElement("div");
        this.inputDetectorEl = document.createElement("textarea");

        this.rowsSpacer.className = "yl-rows-spacer";
        this.gutterSpacer.className = "yl-gutter-spacer";
        this.textLayer.appendChild(this.rowsSpacer);
        this.gutter.appendChild(this.gutterSpacer);

        this.inputDetectorEl.rows = 1;
        this.inputDetectorEl.setAttribute("aria-label", "Code editor");
        this.inputDetectorEl.setAttribute("autocomplete", "off");
        this.inputDetectorEl.setAttribute("autocapitalize", "off");
        this.inputDetectorEl.setAttribute("autocorrect", "off");
        this.inputDetectorEl.setAttribute("spellcheck", "false");

        this.inputDetectorEl.classList.add("yl-editor-input-detector");
        documentWrapper.append(
            this.searchLayerEl,
            this.selectionEl,
            this.bracketLayerEl,
            this.diagnosticLayerEl,
            this.traceSpanElement,
            this.caretEl,
            this.textLayer,
            this.traceCalloutElement,
            this.inputDetectorEl,
        );
        this.container.append(this.gutter, documentWrapper, this.activeRowElement, this.traceRowElement);

        this.gutter.classList.add("yl-editor-number-gutter");
        this.caretEl.classList.add("yl-caret");
        this.container.classList.add("yl-editor-wrapper");
        this.activeRowElement.classList.add("yl-document-active-row-marker");
        this.traceRowElement.classList.add("yl-document-trace-row-marker");
        this.traceRowElement.style.display = "none";
        this.traceSpanElement.classList.add("yl-document-trace-span-marker");
        this.traceSpanElement.style.display = "none";
        this.traceCalloutElement.classList.add("yl-trace-callout");
        this.traceCalloutElement.style.display = "none";
        this.textLayer.classList.add("yl-text-layer");
        this.selectionEl.classList.add("yl-selection-container");
        this.searchLayerEl.classList.add("yl-search-layer");
        this.bracketLayerEl.classList.add("yl-bracket-layer");
        this.diagnosticLayerEl.classList.add("yl-diagnostic-layer");
        documentWrapper.classList.add("yl-document-wrapper");

        this.handleScrollBound = () => {
            if (!this.lastModel) return;
            if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
                if (this.scrollRafId !== null) return;
                this.scrollRafId = window.requestAnimationFrame(() => {
                    this.scrollRafId = null;
                    if (this.lastModel) {
                        this.syncVisibleWindow(this.lastModel, null);
                        this.syncOverlays(this.lastModel);
                    }
                });
            } else {
                this.syncVisibleWindow(this.lastModel, null);
                this.syncOverlays(this.lastModel);
            }
        };
        this.textLayer.addEventListener("scroll", this.handleScrollBound);

        this.handleCompositionStartBound = () => {
            this.isComposing = true;
        };
        this.handleCompositionEndBound = (event: CompositionEvent) => {
            this.isComposing = false;
            const committed = event.data ?? this.inputDetectorEl.value;
            this.inputDetectorEl.value = "";
            if (committed.length > 0) {
                this.textInputHandler?.(committed);
            }
        };
        this.handleInputBound = () => {
            if (this.isComposing) return;
            const val = this.inputDetectorEl.value;
            if (val.length > 0) {
                this.inputDetectorEl.value = "";
                this.textInputHandler?.(val);
            }
        };
        this.inputDetectorEl.addEventListener("compositionstart", this.handleCompositionStartBound);
        this.inputDetectorEl.addEventListener("compositionend", this.handleCompositionEndBound);
        this.inputDetectorEl.addEventListener("input", this.handleInputBound);

        this.handleDblClickBound = (event: MouseEvent) => {
            if (event.detail >= 3) {
                this.mouseTripleClickHandler?.(event);
            } else if (event.detail === 2) {
                this.mouseDoubleClickHandler?.(event);
            }
        };
        this.textLayer.addEventListener("mousedown", this.handleDblClickBound);

        this.handleGutterMouseDownBound = (event: MouseEvent) => {
            event.preventDefault();
            this.inputDetectorEl.focus({ preventScroll: true });
        };
        this.gutter.addEventListener("mousedown", this.handleGutterMouseDownBound);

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
        const changed = this.highlightedLine !== line;
        this.highlightedLine = line;
        if (changed && line !== null) {
            this.scrollTraceIntoView(line);
        }
        if (this.lastModel) {
            this.syncOverlays(this.lastModel);
        } else {
            this.traceRowElement.style.display = "none";
        }
    }

    setHighlightedSpan(span: EditorTraceSpan | null): void {
        const prevLine = this.highlightedLine;
        this.highlightedSpan = span;
        if (span) {
            this.highlightedLine = span.line;
            if (prevLine !== span.line) {
                this.scrollTraceIntoView(span.line, span.startCol, span.endCol);
            }
        }
        if (this.lastModel) {
            this.syncOverlays(this.lastModel);
        } else {
            this.traceSpanElement.style.display = "none";
        }
    }

    private scrollTraceIntoView(line: number, startCol?: number, endCol?: number): void {
        const charHeight = this.fontservice.getCharHeight();
        const charWidth = this.fontservice.getCharWidth();
        if (charHeight <= 0) return;

        const viewHeight = this.textLayer.clientHeight;
        if (viewHeight > 0) {
            const lineTop = line * charHeight;
            const lineBottom = lineTop + charHeight;
            const viewTop = this.textLayer.scrollTop;
            const margin = Math.min(charHeight * 2, viewHeight * 0.25);

            if (lineTop < viewTop + margin) {
                this.textLayer.scrollTop = Math.max(0, lineTop - margin);
            } else if (lineBottom > viewTop + viewHeight - margin) {
                this.textLayer.scrollTop = Math.max(0, lineBottom - viewHeight + margin);
            }
        }

        const viewWidth = this.textLayer.clientWidth;
        if (charWidth > 0 && viewWidth > 0 && startCol !== undefined && endCol !== undefined) {
            const spanLeft = startCol * charWidth;
            const spanRight = endCol * charWidth;
            const viewLeft = this.textLayer.scrollLeft;
            if (spanLeft < viewLeft) {
                this.textLayer.scrollLeft = Math.max(0, spanLeft - charWidth * 2);
            } else if (spanRight > viewLeft + viewWidth) {
                this.textLayer.scrollLeft = Math.max(0, spanRight - viewWidth + charWidth * 2);
            }
        }
    }

    setTraceCallout(callout: EditorTraceCallout | null): void {
        this.traceCallout = callout;
        this.traceCalloutElement.textContent = "";
        if (callout) {
            const pointer = document.createElement("div");
            pointer.className = "yl-trace-callout-pointer";
            this.traceCalloutElement.appendChild(pointer);

            const title = document.createElement("div");
            title.className = "yl-trace-callout-title";
            title.textContent = callout.title;
            this.traceCalloutElement.appendChild(title);

            const body = document.createElement("div");
            body.className = "yl-trace-callout-body";
            let activeLineEl: HTMLDivElement | null = null;
            for (let i = 0; i < callout.lines.length; i++) {
                const lineEl = document.createElement("div");
                lineEl.className = "yl-trace-callout-line";
                if (i === callout.activeLineOffset) {
                    lineEl.classList.add("active");
                    activeLineEl = lineEl;
                } else if (i < callout.activeLineOffset) {
                    lineEl.classList.add("done");
                }
                lineEl.textContent = callout.lines[i]!;
                body.appendChild(lineEl);
            }
            this.traceCalloutElement.appendChild(body);
            if (activeLineEl && typeof activeLineEl.scrollIntoView === "function") {
                activeLineEl.scrollIntoView({ block: "nearest" });
            }
        }
        if (this.lastModel) {
            this.syncOverlays(this.lastModel);
        } else {
            this.traceCalloutElement.style.display = "none";
        }
    }

    updateDisplayOptions(options: EditorViewDisplayOptions): void {
        if (options.showLineNumbers !== undefined) {
            this.gutter.style.display = options.showLineNumbers ? "" : "none";
        }
        if (options.highlightActiveLine !== undefined) {
            this.highlightActiveLine = options.highlightActiveLine;
            this.activeRowElement.style.display = options.highlightActiveLine ? "" : "none";
        }
        if (options.showWhitespace !== undefined) {
            this.container.classList.toggle("yl-hide-whitespace", !options.showWhitespace);
        }
        if (options.wordWrap !== undefined) {
            this.container.classList.toggle("yl-word-wrap", options.wordWrap);
        }
        let metricsChanged = false;
        if (options.fontSize !== undefined && Number.isFinite(options.fontSize)) {
            this.container.style.fontSize = `${options.fontSize}px`;
            metricsChanged = true;
        }
        if (options.fontFamily !== undefined && options.fontFamily.trim().length > 0) {
            this.container.style.fontFamily = options.fontFamily;
            metricsChanged = true;
        }
        if (metricsChanged) {
            this.refreshMetrics();
        } else if (this.lastModel) {
            this.syncOverlays(this.lastModel);
        }
    }

    refreshMetrics(): void {
        this.fontservice.init();
        this.lastCharHeight = -1;
        this.clearRowCaches();
        if (this.lastModel) {
            this.render(this.lastModel);
        }
    }

    setDiagnostics(diagnostics: EditorDiagnostic[]): void {
        this.diagnostics = diagnostics;
        if (this.lastModel) {
            this.renderDiagnostics(this.lastModel);
        } else {
            this.diagnosticLayerEl.replaceChildren();
        }
    }

    setSearchMatches(matches: SearchMatchRange[]): void {
        this.searchMatches = matches;
        if (this.lastModel) {
            this.renderSearchMatches(this.lastModel);
        } else {
            this.searchLayerEl.replaceChildren();
        }
    }

    focus(): void {
        this.inputDetectorEl.focus();
    }

    onKeyDown(handler: KeyboardEventHandler): void {
        this.inputDetectorEl.onkeydown = (event: KeyboardEvent) => {
            if (this.isComposing || event.isComposing) return;
            handler(event);
        };
    }

    onTextInput(handler: TextInputHandler): void {
        this.textInputHandler = handler;
    }

    onKeyUp(handler: KeyboardEventHandler): void {
        this.container.addEventListener("keyup", handler);
    }

    onMouseDown(handler: MouseEventHandler): void {
        this.textLayer.onmousedown = (e) => {
            const rect = this.textLayer.getBoundingClientRect();
            const onScrollbar = (this.textLayer.clientWidth > 0 && e.clientX - rect.left >= this.textLayer.clientWidth)
                || (this.textLayer.clientHeight > 0 && e.clientY - rect.top >= this.textLayer.clientHeight);
            if (!onScrollbar) {
                e.preventDefault();
            }
            if (e.detail < 2) {
                handler(e);
            }
            this.inputDetectorEl.focus({ preventScroll: true });
        };
    }

    onDoubleClick(handler: MouseEventHandler): void {
        this.mouseDoubleClickHandler = handler;
    }

    onTripleClick(handler: MouseEventHandler): void {
        this.mouseTripleClickHandler = handler;
    }

    onMouseUp(handler: MouseEventHandler): void {
        this.container.addEventListener("mouseup", handler);
    }

    scrollIntoViewForCaret(model: EditorModel): void {
        const charHeight = this.fontservice.getCharHeight();
        const charWidth = this.fontservice.getCharWidth();
        if (charHeight <= 0 || charWidth <= 0) return;

        const caretOffset = model.carets[0] ?? 0;
        const pos = model.doc.getLineAndColumn(caretOffset);
        const caretTop = pos.line * charHeight;
        const caretBottom = caretTop + charHeight;
        const viewTop = this.textLayer.scrollTop;
        const viewHeight = this.textLayer.clientHeight;

        if (viewHeight > 0) {
            if (caretTop < viewTop) {
                this.textLayer.scrollTop = caretTop;
            } else if (caretBottom > viewTop + viewHeight) {
                this.textLayer.scrollTop = caretBottom - viewHeight;
            }
        }

        const caretLeft = pos.column * charWidth;
        const viewLeft = this.textLayer.scrollLeft;
        const viewWidth = this.textLayer.clientWidth;
        if (viewWidth > 0) {
            if (caretLeft < viewLeft) {
                this.textLayer.scrollLeft = Math.max(0, caretLeft - charWidth * 2);
            } else if (caretLeft + charWidth > viewLeft + viewWidth) {
                this.textLayer.scrollLeft = caretLeft - viewWidth + charWidth * 4;
            }
        }
    }

    autoScrollForPointer(clientY: number): boolean {
        const rect = this.textLayer.getBoundingClientRect();
        const edge = 24;
        const charHeight = this.fontservice.getCharHeight() || 18;
        const prevTop = this.textLayer.scrollTop;

        if (clientY < rect.top + edge) {
            this.textLayer.scrollTop = Math.max(0, prevTop - charHeight);
        } else if (clientY > rect.bottom - edge) {
            this.textLayer.scrollTop = prevTop + charHeight;
        }
        return this.textLayer.scrollTop !== prevTop;
    }

    /**
     * Batches interactive edits inside a single requestAnimationFrame so one keypress renders at most once.
     */
    requestRender(model: EditorModel): void {
        this.pendingModel = model;
        if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
            this.flushRender();
            return;
        }
        if (this.rafId !== null) return;
        this.rafId = window.requestAnimationFrame(() => {
            this.rafId = null;
            this.flushRender();
        });
    }

    flushRender(): void {
        if (this.rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.pendingModel) {
            const model = this.pendingModel;
            this.pendingModel = null;
            this.render(model);
        }
    }

    render(model: EditorModel): void {
        this.lastModel = model;
        const doc = model.doc;
        const version = doc.getVersion();
        const dirty = doc.consumeDirtyRange();
        const charHeight = this.fontservice.getCharHeight();
        const lineCount = doc.getLineCount();

        this.scrollIntoViewForCaret(model);

        const docChanged = version !== this.lastDocVersion || dirty !== null || lineCount !== this.lastLineCount || charHeight !== this.lastCharHeight;
        if (docChanged) {
            const sizeChanged = lineCount !== this.lastLineCount || charHeight !== this.lastCharHeight;
            this.rowsSpacer.style.height = `${lineCount * charHeight}px`;
            this.gutterSpacer.style.height = `${lineCount * charHeight}px`;

            if (sizeChanged || !dirty || dirty.structuralChange) {
                this.clearRowCaches();
            }

            const relexStart = dirty ? dirty.startLine : 0;
            this.updateLineStates(model, relexStart, dirty?.endLine ?? lineCount - 1, sizeChanged || Boolean(dirty?.structuralChange));
            this.syncVisibleWindow(model, dirty);

            this.lastDocVersion = version;
            this.lastLineCount = lineCount;
            this.lastCharHeight = charHeight;
        } else {
            // Only caret/selection changed: skip text DOM work completely.
            this.syncVisibleWindow(model, null);
        }

        this.syncOverlays(model);
    }

    private clearRowCaches(): void {
        this.rowsSpacer.replaceChildren();
        this.gutterSpacer.replaceChildren();
        this.renderedRows.clear();
        this.renderedGutterRows.clear();
        this.lastVisibleStart = -1;
        this.lastVisibleEnd = -1;
    }

    private updateLineStates(model: EditorModel, startLine: number, minEndLine: number, fullResize: boolean): number {
        const doc = model.doc;
        const lineCount = doc.getLineCount();

        if (fullResize || this.lineStartStates.length !== lineCount) {
            const nextStates: HighlighterState[] = new Array(lineCount);
            let state: HighlighterState = "normal";
            if (startLine > 0 && startLine < this.lineStartStates.length && !fullResize) {
                state = this.lineStartStates[startLine]!;
                for (let i = 0; i < startLine; i++) {
                    nextStates[i] = this.lineStartStates[i]!;
                }
            }
            const loopStart = (startLine > 0 && startLine < this.lineStartStates.length && !fullResize) ? startLine : 0;
            for (let i = loopStart; i < lineCount; i++) {
                nextStates[i] = state;
                state = this.tokenizeLine(doc.getLineText(i), state).endState;
            }
            this.lineStartStates = nextStates;
            return lineCount - 1;
        }

        let lastChanged = minEndLine;
        const clampedStart = Math.max(0, Math.min(startLine, lineCount - 1));
        let state = this.lineStartStates[clampedStart] ?? "normal";

        for (let i = clampedStart; i < lineCount; i++) {
            this.lineStartStates[i] = state;
            const res = this.tokenizeLine(doc.getLineText(i), state);
            const nextState = res.endState;
            lastChanged = Math.max(lastChanged, i);

            if (i + 1 < lineCount && nextState === this.lineStartStates[i + 1] && i >= minEndLine) {
                break;
            }
            state = nextState;
        }
        return lastChanged;
    }

    private tokenizeLine(line: string, startState: HighlighterState) {
        if (this.highlighter.tokenizeLineWithState) {
            return this.highlighter.tokenizeLineWithState(line, startState);
        }
        return {
            tokens: this.highlighter.tokenizeLine(line),
            endState: "normal" as HighlighterState,
        };
    }

    private getVisibleRange(lineCount: number, charHeight: number): { start: number; end: number } {
        if (lineCount === 0) return { start: 0, end: -1 };
        const viewHeight = this.textLayer.clientHeight;
        // When detached or in test environments without layout metrics, render all lines up to a safe cap.
        if (viewHeight <= 0 || charHeight <= 0) {
            return { start: 0, end: Math.min(lineCount - 1, 200) };
        }
        const scrollTop = this.textLayer.scrollTop;
        const rawStart = Math.floor(scrollTop / charHeight);
        const rawEnd = Math.ceil((scrollTop + viewHeight) / charHeight);
        return {
            start: Math.max(0, rawStart - VIEWPORT_OVERSCAN),
            end: Math.min(lineCount - 1, rawEnd + VIEWPORT_OVERSCAN),
        };
    }

    private syncVisibleWindow(model: EditorModel, dirty: { startLine: number; endLine: number; structuralChange: boolean } | null): void {
        const doc = model.doc;
        const lineCount = doc.getLineCount();
        const charHeight = this.fontservice.getCharHeight();
        const { start, end } = this.getVisibleRange(lineCount, charHeight);

        const windowUnchanged = start === this.lastVisibleStart && end === this.lastVisibleEnd;
        if (windowUnchanged && !dirty) {
            return;
        }

        // Remove rows scrolled out of the visible window.
        for (const [lineIdx, el] of this.renderedRows) {
            if (lineIdx < start || lineIdx > end) {
                el.remove();
                this.renderedRows.delete(lineIdx);
            }
        }
        for (const [lineIdx, el] of this.renderedGutterRows) {
            if (lineIdx < start || lineIdx > end) {
                el.remove();
                this.renderedGutterRows.delete(lineIdx);
            }
        }

        const textFrag = document.createDocumentFragment();
        const gutterFrag = document.createDocumentFragment();
        let addedText = false;
        let addedGutter = false;

        for (let i = start; i <= end; i++) {
            const existingRow = this.renderedRows.get(i);
            const lineDirty = dirty !== null && (dirty.structuralChange || (i >= dirty.startLine && i <= dirty.endLine));

            if (!existingRow) {
                const rowEl = this.createRowElement(doc.getLineText(i), this.lineStartStates[i] ?? "normal", i, charHeight);
                this.renderedRows.set(i, rowEl);
                textFrag.appendChild(rowEl);
                addedText = true;
            } else if (lineDirty) {
                this.populateRowElement(existingRow, doc.getLineText(i), this.lineStartStates[i] ?? "normal");
            }

            if (!this.renderedGutterRows.has(i)) {
                const lineNumEl = document.createElement("span");
                lineNumEl.className = "yl-gutter-row";
                lineNumEl.style.position = "absolute";
                lineNumEl.style.top = `${i * charHeight}px`;
                lineNumEl.style.height = `${charHeight}px`;
                lineNumEl.textContent = String(i + 1);
                this.renderedGutterRows.set(i, lineNumEl);
                gutterFrag.appendChild(lineNumEl);
                addedGutter = true;
            }
        }

        if (addedText) this.rowsSpacer.appendChild(textFrag);
        if (addedGutter) this.gutterSpacer.appendChild(gutterFrag);

        this.lastVisibleStart = start;
        this.lastVisibleEnd = end;
    }

    private createRowElement(lineText: string, startState: HighlighterState, lineIndex: number, charHeight: number): HTMLDivElement {
        const rowEl = document.createElement("div");
        rowEl.className = "yl-document-row";
        rowEl.style.position = "absolute";
        rowEl.style.top = `${lineIndex * charHeight}px`;
        rowEl.style.left = "0";
        rowEl.style.height = `${charHeight}px`;
        this.populateRowElement(rowEl, lineText, startState);
        return rowEl;
    }

    private populateRowElement(rowEl: HTMLDivElement, lineText: string, startState: HighlighterState): void {
        const frag = document.createDocumentFragment();
        const { tokens } = this.tokenizeLine(lineText, startState);
        for (const token of tokens) {
            const span = document.createElement("span");
            span.className = token.kind;
            span.textContent = token.text;
            frag.appendChild(span);
        }
        rowEl.replaceChildren(frag);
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

        if (this.highlightActiveLine) {
            this.activeRowElement.style.display = "";
            this.activeRowElement.style.top = `${caretTop}px`;
            this.activeRowElement.style.height = `${charHeight}px`;
        } else {
            this.activeRowElement.style.display = "none";
        }

        if (this.highlightedLine !== null && this.highlightedLine >= 0 && this.highlightedLine < doc.getLineCount()) {
            this.traceRowElement.style.display = "block";
            this.traceRowElement.style.top = `${charHeight * this.highlightedLine - scrollTop}px`;
            this.traceRowElement.style.height = `${charHeight}px`;
        } else {
            this.traceRowElement.style.display = "none";
        }

        if (
            this.highlightedSpan
            && this.highlightedSpan.line >= 0
            && this.highlightedSpan.line < doc.getLineCount()
            && this.highlightedSpan.endCol > this.highlightedSpan.startCol
        ) {
            const spanTop = charHeight * this.highlightedSpan.line - scrollTop;
            const spanLeft = charWidth * this.highlightedSpan.startCol - scrollLeft;
            const spanWidth = charWidth * (this.highlightedSpan.endCol - this.highlightedSpan.startCol);
            this.traceSpanElement.style.display = "block";
            this.traceSpanElement.style.top = `${spanTop}px`;
            this.traceSpanElement.style.left = `${spanLeft}px`;
            this.traceSpanElement.style.width = `${spanWidth}px`;
            this.traceSpanElement.style.height = `${charHeight}px`;

            if (this.traceCallout) {
                const maxLeft = Math.max(8, this.textLayer.clientWidth - 260);
                const calloutLeft = Math.max(8, Math.min(spanLeft, maxLeft));
                const pointerOffset = Math.max(14, Math.min(spanLeft + spanWidth * 0.5 - calloutLeft, 220));
                this.traceCalloutElement.style.display = "block";
                this.traceCalloutElement.style.top = `${spanTop + charHeight + 10}px`;
                this.traceCalloutElement.style.left = `${calloutLeft}px`;
                this.traceCalloutElement.style.setProperty("--callout-pointer-left", `${pointerOffset}px`);
            } else {
                this.traceCalloutElement.style.display = "none";
            }
        } else {
            this.traceSpanElement.style.display = "none";
            this.traceCalloutElement.style.display = "none";
        }

        this.gutter.style.transform = `translateY(${-scrollTop}px)`;

        this.renderSelections(model, charWidth, charHeight, scrollLeft, scrollTop);
        this.renderSearchMatches(model);
        this.renderBracketMatch(model, charWidth, charHeight, scrollLeft, scrollTop);
        this.renderDiagnostics(model);
    }

    private renderSelections(
        model: EditorModel,
        charWidth: number,
        charHeight: number,
        scrollLeft: number,
        scrollTop: number,
    ): void {
        const doc = model.doc;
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

    private renderSearchMatches(model: EditorModel): void {
        if (this.searchMatches.length === 0) {
            this.searchLayerEl.replaceChildren();
            return;
        }
        const doc = model.doc;
        const charWidth = this.fontservice.getCharWidth();
        const charHeight = this.fontservice.getCharHeight();
        const scrollLeft = this.textLayer.scrollLeft;
        const scrollTop = this.textLayer.scrollTop;

        const frag = document.createDocumentFragment();
        for (const match of this.searchMatches) {
            const start = doc.getLineAndColumn(match.start);
            const end = doc.getLineAndColumn(match.end);
            if (start.line !== end.line) continue;

            const el = document.createElement("div");
            el.className = match.active ? "yl-search-match active" : "yl-search-match";
            el.style.top = `${start.line * charHeight - scrollTop}px`;
            el.style.left = `${start.column * charWidth - scrollLeft}px`;
            el.style.width = `${Math.max(2, (end.column - start.column) * charWidth)}px`;
            el.style.height = `${charHeight}px`;
            frag.appendChild(el);
        }
        this.searchLayerEl.replaceChildren(frag);
    }

    private renderBracketMatch(
        model: EditorModel,
        charWidth: number,
        charHeight: number,
        scrollLeft: number,
        scrollTop: number,
    ): void {
        const caretOffset = model.carets[0] ?? 0;
        const match = findMatchingBracket(model.doc, caretOffset);
        if (!match) {
            this.bracketLayerEl.replaceChildren();
            return;
        }

        const frag = document.createDocumentFragment();
        for (const offset of [match.openOffset, match.closeOffset]) {
            const pos = model.doc.getLineAndColumn(offset);
            const el = document.createElement("div");
            el.className = "yl-bracket-match";
            el.style.top = `${pos.line * charHeight - scrollTop}px`;
            el.style.left = `${pos.column * charWidth - scrollLeft}px`;
            el.style.width = `${Math.max(4, charWidth)}px`;
            el.style.height = `${charHeight}px`;
            frag.appendChild(el);
        }
        this.bracketLayerEl.replaceChildren(frag);
    }

    private renderDiagnostics(model: EditorModel): void {
        if (this.diagnostics.length === 0) {
            this.diagnosticLayerEl.replaceChildren();
            return;
        }
        const doc = model.doc;
        const lineCount = doc.getLineCount();
        const charWidth = this.fontservice.getCharWidth();
        const charHeight = this.fontservice.getCharHeight();
        const scrollLeft = this.textLayer.scrollLeft;
        const scrollTop = this.textLayer.scrollTop;

        const frag = document.createDocumentFragment();
        for (const diag of this.diagnostics) {
            if (diag.line < 0 || diag.line >= lineCount) continue;
            const startCol = Math.max(0, diag.column);
            const endCol = diag.endColumn !== undefined && diag.endColumn > startCol
                ? diag.endColumn
                : startCol + 1;

            const el = document.createElement("div");
            el.className = diag.severity === "warning" ? "yl-diagnostic-squiggle warning" : "yl-diagnostic-squiggle";
            el.title = diag.message;
            el.setAttribute("aria-label", diag.message);
            el.style.top = `${diag.line * charHeight - scrollTop}px`;
            el.style.left = `${startCol * charWidth - scrollLeft}px`;
            el.style.width = `${Math.max(charWidth || 8, (endCol - startCol) * charWidth)}px`;
            el.style.height = `${charHeight}px`;
            frag.appendChild(el);
        }
        this.diagnosticLayerEl.replaceChildren(frag);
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
        if (this.rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.scrollRafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(this.scrollRafId);
            this.scrollRafId = null;
        }
        this.textLayer.removeEventListener("scroll", this.handleScrollBound);
        this.textLayer.removeEventListener("mousedown", this.handleDblClickBound);
        this.gutter.removeEventListener("mousedown", this.handleGutterMouseDownBound);
        this.inputDetectorEl.removeEventListener("compositionstart", this.handleCompositionStartBound);
        this.inputDetectorEl.removeEventListener("compositionend", this.handleCompositionEndBound);
        this.inputDetectorEl.removeEventListener("input", this.handleInputBound);
        this.inputDetectorEl.onkeydown = null;
        this.textLayer.onmousedown = null;
        this.presenter?.dispose();
        this.fontservice.dispose();
    }
}
