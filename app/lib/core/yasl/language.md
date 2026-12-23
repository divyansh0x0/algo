# YASL (Yet Another Scripting Language)

Plain reference for the real YASL syntax supported by the lexer, parser, compiler, and VM.

## Statements

```text
Program          <- Statement*
Statement        <- ImportStmt
                  | DeclarationStmt
                  | FunctionStmt
                  | BlockStmt
                  | IfStmt
                  | WhileStmt
                  | ForStmt
                  | ForInStmt
                  | SwitchStmt
                  | ReturnStmt
                  | BreakStmt
                  | ContinueStmt
                  | AssignStmt
                  | ExpressionStmt

ImportStmt       <- "import" ModulePath ("as" Identifier)?
                  | "from" RelativeDots? ModulePath? "import" ImportSpec ("," ImportSpec)*
DeclarationStmt  <- ("let" | "const") Identifier (":" Type)? ("=" Expression)?
FunctionStmt     <- "fn" Identifier "(" ParamList? ")" (":" Type)? BlockStmt
BlockStmt        <- "{" Statement* "}"
IfStmt           <- "if" Condition Statement ("else" "if" Condition Statement)* ("else" Statement)?
WhileStmt        <- "while" Condition Statement
ForStmt          <- "for" "(" Init? ";" Expression? ";" Update? ")" Statement
ForInStmt        <- "for" "("? Identifier "in" Expression ")"? Statement
SwitchStmt       <- "switch" Condition "{" CaseClause* "}"
CaseClause       <- ("case" Expression ":" Statement*) | ("default" ":" Statement*)
ReturnStmt       <- "return" Expression?
BreakStmt        <- "break"
ContinueStmt     <- "continue"
AssignStmt       <- LValue ("=" | "+=" | "-=" | "*=" | "/=" | "%=" | "**=") Expression
```

`const` bindings must have an initializer and cannot be reassigned.

Statements end on newlines and semicolons.

## Comments

- Line comments start with `//` and run to the end of the line.
- Block comments start with `/*` and end with `*/`.

## Expressions

```text
LValue           <- Identifier | IndexExpr | PropertyAccess
Primary          <- Number | String | "true" | "false" | "null" | Identifier
                  | "(" Expression ")" | ArrayLiteral
ArrayLiteral     <- "[" (Expression ("," Expression)* ","?)? "]"
```

## Operator Precedence

Highest to lowest binding power:

| Power | Operators | Side |
| --- | --- | --- |
| 100 | `.` | Left |
| 90 | `()` call, `[]` index | Left |
| 80 | `++`, `--` postfix | Postfix |
| 70 | `-`, `!`, `~`, `not` | Prefix |
| 60 | `**` | Right |
| 50 | `*`, `/`, `%` | Left |
| 40 | `+`, `-` | Left |
| 35 | `<<`, `>>` | Left |
| 30 | `<`, `<=`, `>`, `>=` | Left |
| 25 | `==`, `!=` | Left |
| 20 | `&` | Left |
| 18 | `^` | Left |
| 16 | `\|` | Left |
| 12 | `and`, `&&` | Left (short-circuit) |
| 10 | `or`, `\|\|` | Left (short-circuit) |
| 5 | `? :` ternary | Right |
| 2 | `:=` inline assign | Right |

## Built-in Functions

- `print(...args)` and `println(...args)` — write values joined with spaces.
- `input(prompt?)` — read a line through `YStdIO`.
- `range(stop)`, `range(start, stop)`, `range(start, stop, step)` — return an array of numbers.
- `floor(x)`, `ceil(x)`, `abs(x)` — math helpers.
- `min(...args)` and `max(...args)` — work with numbers and one array.
- `random()`, `random(max)`, `random(min, max)` — random numbers.

## Array Methods

- `length()`
- `swap(i, j)`
- `push(...values)`
- `pop()`
- `insert(index, value)`
- `remove(index)`
- `slice(start?, end?)`
- `reverse()`
- `clear()`
- `indexOf(value)`

## Graph and Tree

- `Graph(startNode?, bidirectional?)` — create an undirected graph by default, and pass `false` for a directed graph.
  - `addNode(id)`
  - `addEdge(from, to, weight?)`
  - `attach(from, neighborsArray, weightsArray?)`
  - `removeNode(id)`
  - `removeEdge(from, to)`
  - `getNeighbors(id)`
  - `getNodes()`
  - `hasNode(id)`
  - `hasEdge(from, to)`
  - `getWeight(from, to)`
  - `traverse(from, to, label?)`
  - `length()`
- `Tree(root?)` — create a directed tree built on top of `Graph` with its root kept on top.
  - `setRoot(id)`
  - `getRoot()`
  - `addChild(parent, child, weight?)`
  - `attach(parent, childrenArray, weightsArray?)`
  - `removeNode(id)`
  - `getChildren(id)`
  - `getParent(id)`
  - `getNodes()`
  - `hasNode(id)`
  - `traverse(from, to, label?)`
  - `length()`
