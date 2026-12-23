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

export interface YaslDiagnostic {
    line: number;
    column: number;
    endColumn?: number;
    message: string;
    severity: "error" | "warning";
}

export interface YaslRunResult {
    traces: YTracer[];
    logs: YaslRunLog[];
    diagnostics: YaslDiagnostic[];
    hasErrors: boolean;
}

export function compileAndRunYasl(code: string, stdIO?: Partial<YStdIO>): YaslRunResult {
    const logs: YaslRunLog[] = [];
    const diagnostics: YaslDiagnostic[] = [];
    if (code.trim() === "") {
        return { traces: [], logs, diagnostics, hasErrors: false };
    }

    const lexer = new YLexer(code);
    const tokens = lexer.getTokens();
    const lexerErrors = tokens.filter(token => token.type === YTokenType.ERROR);
    for (const token of lexerErrors) {
        const err = token.literal as LexerError | null;
        if (err && typeof err === "object") {
            diagnostics.push({
                line: err.line,
                column: err.column,
                endColumn: err.column + Math.max(1, token.lexeme.length),
                message: err.message,
                severity: "error",
            });
            logs.push({
                text: `Line ${err.line + 1}:${err.column + 1} — ${err.message}`,
                level: "error",
            });
        } else {
            diagnostics.push({
                line: 0,
                column: 0,
                endColumn: Math.max(1, token.lexeme.length),
                message: `Invalid token '${token.lexeme}'`,
                severity: "error",
            });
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
        const endCol = error.end_line === error.start_line && error.end_col > error.start_col
            ? error.end_col
            : error.start_col + 1;
        diagnostics.push({
            line: error.start_line,
            column: error.start_col,
            endColumn: endCol,
            message: error.message,
            severity: "error",
        });
        logs.push({
            text: `Line ${error.start_line + 1}:${error.start_col + 1} — ${error.message}`,
            level: "error",
        });
    }

    if (lexerErrors.length > 0 || parsingErrors.length > 0) {
        return { traces: [], logs, diagnostics, hasErrors: true };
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
        const message = error instanceof Error ? error.message : String(error);
        const lineMatch = /line\s+(\d+)/i.exec(message);
        const lineIdx = lineMatch ? Math.max(0, Number(lineMatch[1]) - 1) : 0;
        diagnostics.push({
            line: lineIdx,
            column: 0,
            endColumn: 1,
            message,
            severity: "error",
        });
        logs.push({
            text: message,
            level: "error",
        });
    }

    return {
        traces,
        logs,
        diagnostics,
        hasErrors: hasRuntimeError,
    };
}
