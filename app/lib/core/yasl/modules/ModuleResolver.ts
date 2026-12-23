import { YNodeType } from "../YAst";
import type { StmtImportNode } from "../YNode";
import { YLexer } from "../parser/YLexer";
import { YParser } from "../parser/YParser";

export interface ModuleSource {
    id: string;
    source: string;
}

export interface ModuleResolver {
    resolve(specifier: string, relativeDepth: number, fromModuleId: string): string | null;
    load(moduleId: string): ModuleSource | null;
}

export interface ModuleGraphResult {
    order: string[];
    errors: string[];
}

export class InMemoryModuleResolver implements ModuleResolver {
    private readonly files = new Map<string, string>();

    constructor(initialFiles: Record<string, string> = {}) {
        for (const [id, source] of Object.entries(initialFiles)) {
            this.files.set(normalizeModuleId(id), source);
        }
    }

    set(id: string, source: string): void {
        this.files.set(normalizeModuleId(id), source);
    }

    resolve(specifier: string, relativeDepth: number, fromModuleId: string): string | null {
        const fromDir = getParentDir(normalizeModuleId(fromModuleId));
        const segments = specifier ? specifier.split(".").filter(Boolean) : [];
        let baseParts = fromDir ? fromDir.split("/").filter(Boolean) : [];

        if (relativeDepth > 0) {
            const climb = relativeDepth - 1;
            if (climb > baseParts.length) return null;
            baseParts = baseParts.slice(0, baseParts.length - climb);
        } else {
            baseParts = [];
        }

        const relPath = [...baseParts, ...segments].join("/");
        const candidates = [
            `${relPath}.yasl`,
            relPath,
        ];
        for (const candidate of candidates) {
            const norm = normalizeModuleId(candidate);
            if (this.files.has(norm)) {
                return norm;
            }
        }
        return null;
    }

    load(moduleId: string): ModuleSource | null {
        const norm = normalizeModuleId(moduleId);
        const source = this.files.get(norm);
        if (source === undefined) return null;
        return { id: norm, source };
    }
}

export function normalizeModuleId(id: string): string {
    return id.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/");
}

function getParentDir(id: string): string {
    const idx = id.lastIndexOf("/");
    return idx === -1 ? "" : id.slice(0, idx);
}

export function resolveModuleOrder(entryId: string, resolver: ModuleResolver): ModuleGraphResult {
    const entry = normalizeModuleId(entryId);
    const errors: string[] = [];
    const order: string[] = [];
    const state = new Map<string, "visiting" | "done">();
    const stack: string[] = [];

    function visit(moduleId: string): void {
        const current = state.get(moduleId);
        if (current === "done") return;
        if (current === "visiting") {
            const cycleStart = stack.indexOf(moduleId);
            const chain = [...stack.slice(cycleStart), moduleId].join(" -> ");
            errors.push(`Circular import detected: ${chain}`);
            return;
        }

        const mod = resolver.load(moduleId);
        if (!mod) {
            errors.push(`Module not found: '${moduleId}'`);
            return;
        }

        state.set(moduleId, "visiting");
        stack.push(moduleId);

        const lexer = new YLexer(mod.source);
        const parser = new YParser(lexer.getTokens(), lexer.getLineMap());
        const program = parser.getProgram();
        for (const stmt of program.getStatements()) {
            if (stmt.type !== YNodeType.STMT_IMPORT) continue;
            const imp = stmt as StmtImportNode;
            const target = resolver.resolve(imp.modulePath, imp.relativeDepth, moduleId);
            if (!target) {
                const dots = ".".repeat(imp.relativeDepth);
                errors.push(`Cannot resolve module '${dots}${imp.modulePath}' from '${moduleId}'`);
                continue;
            }
            visit(target);
        }

        stack.pop();
        state.set(moduleId, "done");
        order.push(moduleId);
    }

    visit(entry);
    return { order, errors };
}
