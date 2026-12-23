import { StringifyTokenType, YLexer } from "../../yasl";
import type {
    HighlighterState,
    HighlightToken,
    StatefulHighlightResult,
    SyntaxHighlighter,
} from "./SyntaxHighlighter";

function tokenizeSegmentWithYasl(segment: string): HighlightToken[] {
    if (segment.length === 0) return [];
    const lexer = new YLexer(segment, true);
    return lexer.getTokens().map(token => ({
        kind: StringifyTokenType(token.type),
        text: token.lexeme,
    }));
}

function scanStringContinuation(
    line: string,
    startIndex: number,
    quote: "\"" | "'",
    state: "string-double" | "string-single",
): { consumed: number; closed: boolean; nextState: HighlighterState } {
    let i = startIndex;
    while (i < line.length) {
        const ch = line[i]!;
        if (ch === "\\" && i + 1 < line.length) {
            i += 2;
            continue;
        }
        if (ch === quote) {
            return { consumed: i - startIndex + 1, closed: true, nextState: "normal" };
        }
        i++;
    }
    const endsWithBackslash = line.endsWith("\\");
    return {
        consumed: line.length - startIndex,
        closed: false,
        nextState: endsWithBackslash ? state : "normal",
    };
}

export class YaslSyntaxHighlighter implements SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[] {
        return this.tokenizeLineWithState(line, "normal").tokens;
    }

    tokenizeLineWithState(line: string, startState: HighlighterState): StatefulHighlightResult {
        const tokens: HighlightToken[] = [];
        let state: HighlighterState = startState;
        let idx = 0;

        while (idx < line.length) {
            if (state === "block-comment") {
                const closeIdx = line.indexOf("*/", idx);
                if (closeIdx === -1) {
                    tokens.push({ kind: "comment", text: line.slice(idx) });
                    return { tokens, endState: "block-comment" };
                }
                tokens.push({ kind: "comment", text: line.slice(idx, closeIdx + 2) });
                idx = closeIdx + 2;
                state = "normal";
                continue;
            }

            if (state === "string-double" || state === "string-single") {
                const quote = state === "string-double" ? "\"" : "'";
                const res = scanStringContinuation(line, idx, quote, state);
                tokens.push({ kind: "string", text: line.slice(idx, idx + res.consumed) });
                idx += res.consumed;
                state = res.nextState;
                continue;
            }

            // Scan forward for constructs that can span lines: /* ... */ and backslash-continued strings.
            const blockCommentIdx = line.indexOf("/*", idx);
            const lineCommentIdx = line.indexOf("//", idx);
            const doubleQuoteIdx = line.indexOf("\"", idx);
            const singleQuoteIdx = line.indexOf("'", idx);

            let earliest = line.length;
            let kind: "none" | "block" | "line-comment" | "double" | "single" = "none";

            if (blockCommentIdx !== -1 && blockCommentIdx < earliest) {
                earliest = blockCommentIdx;
                kind = "block";
            }
            if (lineCommentIdx !== -1 && lineCommentIdx < earliest) {
                earliest = lineCommentIdx;
                kind = "line-comment";
            }
            if (doubleQuoteIdx !== -1 && doubleQuoteIdx < earliest) {
                earliest = doubleQuoteIdx;
                kind = "double";
            }
            if (singleQuoteIdx !== -1 && singleQuoteIdx < earliest) {
                earliest = singleQuoteIdx;
                kind = "single";
            }

            if (kind === "none" || kind === "line-comment") {
                tokens.push(...tokenizeSegmentWithYasl(line.slice(idx)));
                return { tokens, endState: "normal" };
            }

            if (earliest > idx) {
                tokens.push(...tokenizeSegmentWithYasl(line.slice(idx, earliest)));
                idx = earliest;
            }

            if (kind === "block") {
                state = "block-comment";
                const closeIdx = line.indexOf("*/", idx + 2);
                if (closeIdx === -1) {
                    tokens.push({ kind: "comment", text: line.slice(idx) });
                    return { tokens, endState: "block-comment" };
                }
                tokens.push({ kind: "comment", text: line.slice(idx, closeIdx + 2) });
                idx = closeIdx + 2;
                state = "normal";
                continue;
            }

            const quote = kind === "double" ? "\"" : "'";
            const quoteState = kind === "double" ? "string-double" : "string-single";
            const closeSearch = scanStringContinuation(line, idx + 1, quote, quoteState);
            if (!closeSearch.closed && closeSearch.nextState !== "normal") {
                tokens.push({ kind: "string", text: line.slice(idx) });
                return { tokens, endState: closeSearch.nextState };
            }
            const end = idx + 1 + closeSearch.consumed;
            tokens.push(...tokenizeSegmentWithYasl(line.slice(idx, end)));
            idx = end;
        }

        return { tokens, endState: state };
    }
}
