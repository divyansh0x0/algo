import type {
    DefArrayNode,
    DefFunctionNode,
    ExpAssignNode,
    ExpBinaryNode,
    ExpCallNode,
    ExpIdentifierNode,
    ExpLiteralNode,
    ExpPropertyAccessNode,
    ExpTernaryNode,
    ExpUnaryNode,
    OpIndexingNode,
    OpPostfixNode,
    StmtAssignNode,
    ExpBlockNode,
    StmtBreakNode,
    StmtCaseNode,
    StmtContinueNode,
    StmtDeclarationNode,
    StmtElseIfNode,
    StmtElseNode,
    StmtExpressionNode,
    StmtForInNode,
    StmtForNode,
    StmtIfNode,
    StmtImportNode,
    StmtReturnNode,
    StmtSwitchNode,
    StmtThenNode,
    StmtWhileNode
} from "../YNode";

export interface Visitor<T> {
    visitDefArray(node: DefArrayNode): T;

    visitDefFunction(node: DefFunctionNode): T;

    visitExpAssign(node: ExpAssignNode): T;

    visitExpBinary(node: ExpBinaryNode): T;

    visitExpCall(node: ExpCallNode): T;

    visitExpLiteral(node: ExpLiteralNode): T;

    visitExpPropertyAccess(node: ExpPropertyAccessNode): T;

    visitExpTernary(node: ExpTernaryNode): T;

    visitExpUnary(node: ExpUnaryNode): T;

    visitExpIdentifier(node: ExpIdentifierNode): T;

    visitOpIndexing(node: OpIndexingNode): T;

    visitOpPostfix(node: OpPostfixNode): T;

    visitStmtAssign(node: StmtAssignNode):T;
    expBlockNode(node: ExpBlockNode): T;

    visitStmtBreak(node: StmtBreakNode): T;

    visitStmtCase(node: StmtCaseNode): T;

    visitStmtContinue(node: StmtContinueNode): T;

    visitStmtDeclaration(node: StmtDeclarationNode): T;
    visitStmtExpression(node:StmtExpressionNode):T;
    visitStmtElse(node: StmtElseNode): T;

    visitStmtFor(node: StmtForNode): T;

    visitStmtForIn(node: StmtForInNode): T;

    visitStmtIf(node: StmtIfNode): T;

    visitStmtImport(node: StmtImportNode): T;

    visitStmtIfElse(node: StmtElseIfNode): T;

    visitStmtReturn(node: StmtReturnNode): T;

    visitStmtSwitch(node: StmtSwitchNode): T;

    visitStmtThen(node: StmtThenNode): T;

    visitStmtWhile(node: StmtWhileNode): T;
}
