import type { YMemPointer } from "./environment/YMemPointer";
import type { YNativeValueWrapper } from "./natives/YNativeValueWrapper";
import type {
    DefArrayNode,
    DefFunctionNode,
    ExpAssignNode,
    ExpBinaryNode,
    ExpBlockNode,
    ExpCallNode,
    ExpIdentifierNode,
    ExpLiteralNode,
    ExpPropertyAccessNode,
    ExpTernaryNode,
    ExpUnaryNode,
    OpIndexingNode,
    OpPostfixNode,
    StmtAssignNode,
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
    StmtWhileNode,
} from "./YNode";

export type YExpression =
    | ExpUnaryNode
    | ExpBinaryNode
    | ExpAssignNode
    | ExpLiteralNode
    | ExpCallNode
    | ExpIdentifierNode
    | ExpPropertyAccessNode
    | ExpTernaryNode
    | OpPostfixNode
    | OpIndexingNode
    | DefArrayNode;

export type YLValue =
    | ExpIdentifierNode
    | ExpPropertyAccessNode
    | OpIndexingNode;

export enum YNodeType {
    EXP_IDENTIFIER,
    EXP_LITERAL,
    EXP_CALL,
    STMT_BREAK,
    STMT_CONTINUE,
    STMT_DECLARATION,
    EXP_ASSIGN,
    STMT_RETURN,
    STMT_FOR,
    STMT_FOR_IN,
    STMT_WHILE,
    STMT_THEN,
    STMT_IF,
    STMT_ELSE,
    STMT_ELSE_IF,
    STMT_SWITCH,
    STMT_CASE,
    STMT_BLOCK,
    STMT_EXPRESSION,
    STMT_IMPORT,
    EXP_BINARY,
    EXP_UNARY,
    EXP_PROPERTY_ACCESS,
    OP_TERNARY,
    OP_POSTFIX,
    OP_INDEXING,
    DEF_ARRAY,
    DEF_FUNCTION,
    STMT_ASSIGN,
}

export enum YValueType {
    string,
    number,
    boolean,
    queue,
    set,
    array,
    function_signature,
    unset,
}

export interface YReturnValue {
    value: YNativeValueWrapper | YMemPointer;
}

export type YStatement =
    | StmtExpressionNode
    | ExpBlockNode
    | StmtDeclarationNode
    | StmtAssignNode
    | StmtBreakNode
    | StmtCaseNode
    | StmtContinueNode
    | StmtElseIfNode
    | StmtIfNode
    | StmtElseNode
    | StmtForNode
    | StmtForInNode
    | StmtWhileNode
    | StmtSwitchNode
    | StmtReturnNode
    | DefFunctionNode
    | StmtImportNode;

export class YProgram {
    private statements: YStatement[] = [];

    getStatements() {
        return this.statements;
    }

    addStatement(node: YStatement) {
        this.statements.push(node);
    }
}
