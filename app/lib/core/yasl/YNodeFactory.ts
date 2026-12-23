import {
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
    type ImportSpecifier,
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
    StmtThenNode,
    StmtWhileNode,
} from "./YNode";
import type { YNativeValueWrapper } from "./natives/YNativeValueWrapper";
import type { YExpression, YStatement, YValueType } from "./YAst";
import { type YToken, type YTokenBinaryOp, YTokenType, type YTokenUnaryOp } from "./YToken";

export class YNodeFactory {
    private node_index = 0;

    getBinaryExpression(
        op: YTokenBinaryOp,
        expression_left: YExpression,
        expression_right: YExpression,
    ): ExpBinaryNode {
        return new ExpBinaryNode(
            op,
            expression_left,
            expression_right,
            this.getDebugId(),
            expression_left.startIndex,
            expression_right.endIndex,
        );
    }

    getUnaryExpression(
        op: YTokenUnaryOp,
        expression: YExpression,
        start: number,
        end: number,
    ): ExpUnaryNode {
        return new ExpUnaryNode(op, expression, this.getDebugId(), start, end);
    }

    getTernaryExpression(
        condition: YExpression,
        true_statement: YExpression,
        false_statement: YExpression,
    ): ExpTernaryNode {
        return new ExpTernaryNode(
            condition,
            true_statement,
            false_statement,
            this.getDebugId(),
            condition.startIndex,
            false_statement.endIndex,
        );
    }

    getBlockStatement(statements: YStatement[], startIndex: number, endIndex: number): ExpBlockNode {
        return new ExpBlockNode(statements, this.getDebugId(), startIndex, endIndex);
    }

    getArrayLiteral(elements: YExpression[], startIndex?: number, endIndex?: number): DefArrayNode {
        const start = startIndex ?? elements[0]?.startIndex ?? 0;
        const end = endIndex ?? elements[elements.length - 1]?.endIndex ?? start;
        return new DefArrayNode(
            elements,
            this.getDebugId(),
            start,
            end,
        );
    }

    getIndexOperation(
        operand: YExpression,
        index: YExpression,
        endIndex: number = index.endIndex,
    ): OpIndexingNode {
        return new OpIndexingNode(
            operand,
            index,
            this.getDebugId(),
            operand.startIndex,
            endIndex,
        );
    }

    getLiteralNode(
        value: YNativeValueWrapper,
        startIndex: number,
        endIndex: number,
    ): ExpLiteralNode {
        return new ExpLiteralNode(
            value,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getIdentifierNode(name: YToken): ExpIdentifierNode {
        return new ExpIdentifierNode(
            name.lexeme,
            this.getDebugId(),
            name.start,
            name.end,
        );
    }

    getCallNode(
        callee: YExpression,
        args: YExpression[],
        endIndex: number = args[args.length - 1]?.endIndex ?? callee.endIndex,
    ): ExpCallNode {
        return new ExpCallNode(
            callee,
            args,
            this.getDebugId(),
            callee.startIndex,
            endIndex,
        );
    }

    getBreakStatement(token: YToken): StmtBreakNode {
        return new StmtBreakNode(this.getDebugId(), token.start, token.end);
    }

    getContinueStatement(token: YToken): StmtContinueNode {
        return new StmtContinueNode(this.getDebugId(), token.start, token.end);
    }

    getReturnStatement(token: YToken, value: YExpression | null = null, endIndex: number = token.end): StmtReturnNode {
        return new StmtReturnNode(value, this.getDebugId(), token.start, endIndex);
    }

    getDeclarationStatement(
        identifier_name: string,
        value: YExpression | null,
        types: Set<YValueType> | null,
        startIndex: number,
        endIndex: number,
        isConst: boolean = false,
    ): StmtDeclarationNode {
        return new StmtDeclarationNode(
            identifier_name,
            value,
            types,
            this.getDebugId(),
            startIndex,
            endIndex,
            isConst,
        );
    }

    getAssignmentExpression(
        lvalue: YExpression,
        rvalue: YExpression,
    ): ExpAssignNode {
        return new ExpAssignNode(
            lvalue,
            rvalue,
            this.getDebugId(),
            lvalue.startIndex,
            rvalue.endIndex,
        );
    }

    getAssignmentStatement(
        lvalue: YExpression,
        rvalue: YExpression,
        operator: YTokenType = YTokenType.ASSIGN,
    ): StmtAssignNode {
        return new StmtAssignNode(
            lvalue,
            rvalue,
            this.getDebugId(),
            lvalue.startIndex,
            rvalue.endIndex,
            operator,
        );
    }

    getFunctionDefinition(
        identifier_name: string,
        params: string[],
        body: ExpBlockNode,
        startIndex: number,
        endIndex: number,
    ): DefFunctionNode {
        return new DefFunctionNode(
            identifier_name,
            params,
            body,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getForStatement(
        init: YStatement | null,
        condition: YExpression | null,
        update: YStatement | null,
        body: YStatement,
        startIndex: number,
        endIndex: number,
    ): StmtForNode {
        return new StmtForNode(
            init,
            condition,
            update,
            body,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getForInStatement(
        variable: string,
        iterable: YExpression,
        body: YStatement,
        startIndex: number,
        endIndex: number,
    ): StmtForInNode {
        return new StmtForInNode(
            variable,
            iterable,
            body,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getWhileStatement(
        condition: YExpression,
        body: YStatement,
        startIndex: number,
        endIndex: number,
    ): StmtWhileNode {
        return new StmtWhileNode(
            condition,
            body,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getIfStatement(
        condition: YExpression,
        consequent: YStatement,
        elseIfs: StmtElseIfNode[],
        alternate: StmtElseNode | null,
        startIndex: number,
        endIndex: number,
    ): StmtIfNode {
        return new StmtIfNode(
            condition,
            consequent,
            elseIfs,
            alternate,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getElseIfStatement(
        condition: YExpression,
        consequent: YStatement,
        startIndex: number,
        endIndex: number,
    ): StmtElseIfNode {
        return new StmtElseIfNode(
            condition,
            consequent,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getElseStatement(body: YStatement, startIndex: number, endIndex: number): StmtElseNode {
        return new StmtElseNode(body, this.getDebugId(), startIndex, endIndex);
    }

    getThenStatement(startIndex: number, endIndex: number): StmtThenNode {
        return new StmtThenNode(this.getDebugId(), startIndex, endIndex);
    }

    getSwitchStatement(
        discriminant: YExpression,
        cases: StmtCaseNode[],
        startIndex: number,
        endIndex: number,
    ): StmtSwitchNode {
        return new StmtSwitchNode(
            discriminant,
            cases,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getSwitchCaseStatement(
        test: YExpression | null,
        consequent: YStatement[],
        startIndex: number,
        endIndex: number,
    ): StmtCaseNode {
        return new StmtCaseNode(
            test,
            consequent,
            this.getDebugId(),
            startIndex,
            endIndex,
        );
    }

    getImportStatement(
        kind: "module" | "from",
        relativeDepth: number,
        modulePath: string,
        moduleAlias: string | null,
        specifiers: ImportSpecifier[],
        startIndex: number,
        endIndex: number,
        moduleStartIndex: number = startIndex,
        moduleEndIndex: number = endIndex,
    ): StmtImportNode {
        return new StmtImportNode(
            kind,
            relativeDepth,
            modulePath,
            moduleAlias,
            specifiers,
            this.getDebugId(),
            startIndex,
            endIndex,
            moduleStartIndex,
            moduleEndIndex,
        );
    }

    getPropertyAccessExpression(
        curr: YExpression,
        child?: YExpression,
    ): ExpPropertyAccessNode {
        return new ExpPropertyAccessNode(
            curr,
            child,
            this.getDebugId(),
            curr.startIndex,
            child ? child.endIndex : curr.endIndex,
        );
    }

    getPostfixOperation(
        operatorToken: YToken,
        operandNode: YExpression,
    ): OpPostfixNode {
        return new OpPostfixNode(
            operatorToken,
            operandNode,
            this.getDebugId(),
            operandNode.startIndex,
            operatorToken.end,
        );
    }

    getStatementExpression(exp: YExpression): StmtExpressionNode {
        return new StmtExpressionNode(exp, this.getDebugId(), exp.startIndex, exp.endIndex);
    }

    private getDebugId() {
        return ++this.node_index;
    }
}
