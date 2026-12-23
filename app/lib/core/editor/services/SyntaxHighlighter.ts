export interface HighlightToken {
    kind: string;
    text: string;
}

export interface SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[];
}

export class PlainTextHighlighter implements SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[] {
        return [{ kind: "identifier", text: line }];
    }
}
