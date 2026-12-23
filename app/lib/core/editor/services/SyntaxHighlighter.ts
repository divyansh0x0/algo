export type HighlighterState = "normal" | "block-comment" | "string-double" | "string-single";

export interface HighlightToken {
    kind: string;
    text: string;
}

export interface StatefulHighlightResult {
    tokens: HighlightToken[];
    endState: HighlighterState;
}

export interface SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[];
    tokenizeLineWithState?(line: string, startState: HighlighterState): StatefulHighlightResult;
}

export class PlainTextHighlighter implements SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[] {
        return [{ kind: "identifier", text: line }];
    }

    tokenizeLineWithState(line: string, _startState: HighlighterState): StatefulHighlightResult {
        return {
            tokens: this.tokenizeLine(line),
            endState: "normal",
        };
    }
}
