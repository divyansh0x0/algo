import { YaslCompiler } from "./compiler/Compiler";
import { YLexer, type LexerError } from "./parser/YLexer";
import { YParser } from "./parser/YParser";
import type { YTracer } from "./tracer/YTracers";
import { YaslVM, type VMSnapshot } from "./vm/YaslVM";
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

export interface YaslRunOptions {
    maxSteps?: number;
}

export interface YaslRunResult {
    traces: YTracer[];
    logs: YaslRunLog[];
    diagnostics: YaslDiagnostic[];
    hasErrors: boolean;
    vmSnapshot?: VMSnapshot;
}

export function compileAndRunYasl(
    code: string,
    stdIO?: Partial<YStdIO>,
    options?: YaslRunOptions,
): YaslRunResult {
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
    const program = parser.getProgram();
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

    const compiler = new YaslCompiler(lineMap);
    let compiled;
    try {
        compiled = compiler.compile(program);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        diagnostics.push({
            line: 0,
            column: 0,
            endColumn: 1,
            message,
            severity: "error",
        });
        logs.push({ text: message, level: "error" });
        return { traces: [], logs, diagnostics, hasErrors: true };
    }

    const vm = new YaslVM(compiled, { stdIO: io, maxSteps: options?.maxSteps, sourceCode: code });
    let hasRuntimeError = false;
    let vmSnapshot: VMSnapshot | undefined;

    try {
        vmSnapshot = vm.run();
    } catch (error) {
        hasRuntimeError = true;
        vmSnapshot = vm.snapshot();
        const message = error instanceof Error ? error.message : String(error);
        const lineIdx = Math.max(0, vm.getCurrentLine());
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
        traces: vm.getTracers().traces,
        logs,
        diagnostics,
        hasErrors: hasRuntimeError,
        vmSnapshot,
    };
}
