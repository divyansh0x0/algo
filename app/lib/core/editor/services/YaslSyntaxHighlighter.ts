import { StringifyTokenType, YLexer } from "../../yasl";
import type { HighlightToken, SyntaxHighlighter } from "./SyntaxHighlighter";

export class YaslSyntaxHighlighter implements SyntaxHighlighter {
    tokenizeLine(line: string): HighlightToken[] {
        const lexer = new YLexer(line, true);
        return lexer.getTokens().map(token => ({
            kind: StringifyTokenType(token.type),
            text: token.lexeme,
        }));
    }
}
