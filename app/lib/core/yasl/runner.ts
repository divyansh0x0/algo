import { YLexer, type LexerError } from "./parser/YLexer";
import { YParser } from "./parser/YParser";
import type { YTracer } from "./tracer/YTracers";
import { TracerVisitor } from "./visitors/TracerVisitor";
import type { YStdIO } from "./visitors/YStdIO";
import { YTokenType } from "./YToken";

export interface YaslRunLog {
    text: string;
    level: "info" | "error";
}

export interface YaslRunResult {
    traces: YTracer[];
    logs: YaslRunLog[];
    hasErrors: boolean;
}

export function compileAndRunYasl(code: string, stdIO?: Partial<YStdIO>): YaslRunResult {
    const logs: YaslRunLog[] = [];
    if (code.trim() === "") {
        return { traces: [], logs, hasErrors: false };
    }

    const lexer = new YLexer(code);
    const tokens = lexer.getTokens();
    const lexerErrors = tokens.filter(token => token.type === YTokenType.ERROR);
    for (const token of lexerErrors) {
        const err = token.literal as LexerError | null;
        if (err && typeof err === "object") {
            logs.push({
                text: `Line ${err.line + 1}:${err.column + 1} — ${err.message}`,
                level: "error",
            });
        } else {
            logs.push({
                text: `Invalid token '${token.lexeme}'`,
                level: "error",
            });
        }
    }

    const lineMap = lexer.getLineMap();
    const parser = new YParser(tokens, lineMap);
    const parsingErrors = parser.getErrors();
    for (const error of parsingErrors) {
        logs.push({
            text: `Line ${error.start_line + 1}:${error.start_col + 1} — ${error.message}`,
            level: "error",
        });
    }

    if (lexerErrors.length > 0 || parsingErrors.length > 0) {
        return { traces: [], logs, hasErrors: true };
    }

    const io: YStdIO = {
        write: (output: string) => {
            logs.push({ text: output, level: "info" });
            stdIO?.write?.(output);
        },
        read: () => stdIO?.read?.() ?? "",
    };

    const traces: YTracer[] = [];
    const visitor = new TracerVisitor(lineMap, io);
    visitor.addTraceListener(trace => traces.push(trace));

    let hasRuntimeError = false;
    try {
        for (const statement of parser.getProgram().getStatements()) {
            statement.accept(visitor);
        }
    } catch (error) {
        hasRuntimeError = true;
        logs.push({
            text: error instanceof Error ? error.message : String(error),
            level: "error",
        });
    }

    return {
        traces,
        logs,
        hasErrors: hasRuntimeError,
    };
}
