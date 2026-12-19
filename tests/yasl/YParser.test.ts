import { describe, expect, it } from 'vitest';
import { YLexer, YNodeType, YParser, YTokenType } from '../../app/lib/core/yasl';
import type {
    DefArrayNode,
    ExpBinaryNode,
    ExpCallNode,
    ExpUnaryNode,
    OpIndexingNode,
    StmtAssignNode,
    StmtDeclarationNode,
    StmtExpressionNode,
} from '../../app/lib/core/yasl/YNode';

function parse(source: string) {
    const lexer = new YLexer(source);
    const tokens = lexer.getTokens();
    const parser = new YParser(tokens, lexer.getLineMap());
    const program = parser.getProgram();
    return { program, errors: parser.getErrors() };
}

describe('YParser', () => {
    it('parses arithmetic and logical precedence correctly', () => {
        const { program, errors } = parse('1 + 2 * 3 == 7 and 4 < 5');
        expect(errors).toEqual([]);

        const stmt = program.statements[0] as StmtExpressionNode;
        const andNode = stmt.exp as ExpBinaryNode;
        expect(andNode.op).toBe(YTokenType.AND);

        const eqNode = andNode.expLeft as ExpBinaryNode;
        expect(eqNode.op).toBe(YTokenType.EQUAL_EQUAL);

        const addNode = eqNode.expLeft as ExpBinaryNode;
        expect(addNode.op).toBe(YTokenType.PLUS);

        const mulNode = addNode.expRight as ExpBinaryNode;
        expect(mulNode.op).toBe(YTokenType.MULTIPLY);
    });

    it('parses power operator as right associative', () => {
        const { program, errors } = parse('2 ** 3 ** 2');
        expect(errors).toEqual([]);

        const stmt = program.statements[0] as StmtExpressionNode;
        const root = stmt.exp as ExpBinaryNode;
        expect(root.op).toBe(YTokenType.POWER);
        expect((root.expRight as ExpBinaryNode).op).toBe(YTokenType.POWER);
    });

    it('binds prefix unary operators tighter than addition', () => {
        const { program, errors } = parse('-1 + 2');
        expect(errors).toEqual([]);

        const stmt = program.statements[0] as StmtExpressionNode;
        const addNode = stmt.exp as ExpBinaryNode;
        expect(addNode.op).toBe(YTokenType.PLUS);
        expect(addNode.expLeft.type).toBe(YNodeType.EXP_UNARY);
        expect((addNode.expLeft as ExpUnaryNode).op).toBe(YTokenType.MINUS);
    });

    it('parses null, booleans, strings, and array literals at statement level', () => {
        const { program, errors } = parse('null\ntrue\n"hi"\n[1, 2, 3]');
        expect(errors).toEqual([]);
        expect(program.statements.length).toBe(4);

        const arrStmt = program.statements[3] as StmtExpressionNode;
        expect(arrStmt.exp.type).toBe(YNodeType.DEF_ARRAY);
        expect((arrStmt.exp as DefArrayNode).elements.length).toBe(3);
    });

    it('parses indexing with operand and index in the right order', () => {
        const { program, errors } = parse('arr[0]');
        expect(errors).toEqual([]);

        const stmt = program.statements[0] as StmtExpressionNode;
        const idxNode = stmt.exp as OpIndexingNode;
        expect(idxNode.type).toBe(YNodeType.OP_INDEXING);
        expect(idxNode.operand.type).toBe(YNodeType.EXP_IDENTIFIER);
        expect(idxNode.index.type).toBe(YNodeType.EXP_LITERAL);
    });

    it('parses function calls and sets endIndex to closing paren', () => {
        const source = 'arr.swap(0, 1)';
        const { program, errors } = parse(source);
        expect(errors).toEqual([]);

        const stmt = program.statements[0] as StmtExpressionNode;
        const callNode = stmt.exp as ExpCallNode;
        expect(callNode.type).toBe(YNodeType.EXP_CALL);
        expect(callNode.args.length).toBe(2);
        expect(callNode.endIndex).toBe(source.length);
    });

    it('parses declarations with and without initializer', () => {
        const { program, errors } = parse('let x\nlet y = 10');
        expect(errors).toEqual([]);
        expect(program.statements.length).toBe(2);

        const decl1 = program.statements[0] as StmtDeclarationNode;
        const decl2 = program.statements[1] as StmtDeclarationNode;
        expect(decl1.lvalue).toBe('x');
        expect(decl1.rvalue).toBeNull();
        expect(decl2.lvalue).toBe('y');
        expect(decl2.rvalue).not.toBeNull();
    });

    it('parses assignment statements and compound assignment operators', () => {
        const { program, errors } = parse('a = 1\na += 2');
        expect(errors).toEqual([]);
        expect(program.statements.length).toBe(2);
        expect((program.statements[0] as StmtAssignNode).type).toBe(YNodeType.STMT_ASSIGN);
        expect((program.statements[1] as StmtAssignNode).type).toBe(YNodeType.STMT_ASSIGN);
    });

    it('reports readable errors for bad array literals, dot access, and unexpected tokens', () => {
        const badArray = parse('let a = [1 2]');
        expect(badArray.errors.length).toBeGreaterThan(0);
        expect(badArray.errors[0]?.message).toContain("']'");

        const badDot = parse('arr.123');
        expect(badDot.errors.length).toBeGreaterThan(0);
        expect(badDot.errors[0]?.message).toContain('identifier');

        const badExpect = parse('let = 1');
        expect(badExpect.errors.length).toBeGreaterThan(0);
        expect(badExpect.errors[0]?.message).not.toContain('[object Object]');
    });

    it('recovers after a bad line and keeps parsing later statements', () => {
        const { program, errors } = parse('let = 1\nlet ok = 42');
        expect(errors.length).toBe(1);
        expect(program.statements.length).toBe(1);
        expect((program.statements[0] as StmtDeclarationNode).lvalue).toBe('ok');
    });
});
