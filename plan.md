# Project Plan

Long-term roadmap for Algorithm Visualizer. Work from top to bottom. Mark each box `[x]` once the work finishes and passes checks.

---

## Writing and Design Rules

Plain, simple language goes in every doc and reply. Keep code small, clear, and split into focused files.

- Start with minimal black and white screens plus one accent color.
- Drop borders, shadows, glows, blinking text, and noisy overlays.
- Stick to two simple fonts: one monospace font for the IDE and one other font for the rest of the UI.
- Leave line spacing (`line-height`) and character spacing (`letter-spacing`) untouched unless the user asks to change them.
- Show only the marks on the canvas that help eyes tell items apart: contrast, size, space, position, motion, and short labels.
- Follow the existing structure inside ECS, YASL, and Editor.
- Ask the user how to structure anything outside ECS, YASL, and Editor before coding it.
- For large features, write a short step list, ask for approval, then add approved checkboxes to this file.

---

## Known Problems

Every item below was checked directly in this repo.

### Testing Gaps
- `@nuxt/test-utils` sits in `package.json`, yet zero unit and zero integration tests exist for `YLexer`, `YParser`, `TracerVisitor`, `World`, `SparseSet`, `DocumentModel`, and `EditorPresenter`.
- `package.json` has no `test`, `lint`, and `typecheck` scripts.
- `.github/workflows/nuxtjs.yml` deploys straight to GitHub Pages with no lint, typecheck, and test steps.

### Slow Editor Data and Rendering
- `DocumentModel` slices and joins one flat string on every key press and rebuilds the full `EditorLineTable` each time.
- `EditorView.render()` runs a brand-new `YLexer` over every line on every key press, click, and caret move.
- `EditorPresenter` calls `renderView()` multiple times during one click and one key press.
- `EditorView` replaces `this.textLayer.innerHTML` completely even when only the caret moved.

### Tight Coupling
- `EditorView` creates both `EditorPresenter` and `YLexer` directly instead of taking them in as inputs.
- `EditorPresenter` imports `MathUtils` from `app/lib/core/engine/utils`, tying the editor to the canvas engine.
- `EditorPresenter` reaches into `model.doc.getLineTable()` directly instead of asking `DocumentModel`.
- Playback code (`setInterval` at 1000ms and `traceReceiver`) sits inside `app/pages/index.vue` instead of a controller like `app/composables/useVisualizerEngine.ts`.
- `EditorPanel.vue` runs `YLexer`, `YParser`, and `TracerVisitor` directly inside the Vue component.
- `Visualizer` in `app/lib/core/engine/visualizer.ts` imports `YNativeValueWrapper` from YASL instead of taking plain arrays.
- `EditorPanel.vue` and `VisualizerPanel.vue` take callback props (`onRunComplete`, `onInitialized`) instead of using Vue events.

### Tree-Walking Execution
- `TracerVisitor` runs AST nodes directly in one synchronous loop, so execution cannot pause inside loops, step backward, inspect the call stack, and show local variables.
- Infinite loops freeze the browser tab completely because there is no step limit and no Web Worker.
- `devlog.md` notes a plan for a register-style instruction set and VM that still does not exist.

### Unfinished Stubs and Duplicate Code
- Empty files: `app/lib/core/editor/view/ReplView.ts`, `app/composables/useVisualizerEngine.ts`, `app/lib/core/engine/events.ts`, `app/lib/core/engine/world/tags/Tags.ts`, `app/lib/core/editor/services/events/keys/Keymap.ts`, `app/assets/css/main.css`, and `contribution.md`.
- Commented-out stub: `app/lib/core/engine/GraphBuilder.ts`.
- Unused components and layouts: `app/layouts/divider.vue`, `app/components/ui/PixelDivider.vue`, `app/components/ui/PixelPanel.vue`, `app/components/base/BaseCard.vue`.
- Unused engine code: `app/lib/core/engine/graph.ts`, `app/lib/core/engine/utils/QuadTree.ts`, `ECDraggable.ts`, `ECGroupMember.ts`, and `VValue` inside `visualizer.ts`.
- Unused YASL helpers: `app/lib/core/yasl/parser/BinarySearch.ts` and `app/lib/core/yasl/visitors/YStdIO.ts`.
- Duplicate exports: `app/lib/core/yasl/index.ts` repeats `export * from "./parser/YHelpers";` seven times.
- Duplicate key entry: `YKeywords` in `app/lib/core/yasl/YToken.ts` lists `"in"` twice.
- Three separate binary search implementations live in `app/lib/core/LineMap.ts`, `app/lib/core/editor/model/EditorLineTable.ts`, and `app/lib/core/yasl/parser/BinarySearch.ts`.

### Security Bugs
- `EditorConsole.vue` renders logs with `v-html="log"`, and `EditorPanel.vue` pushes raw error strings wrapped in HTML tags, allowing script and HTML injection from `print()`.
- `EditorView.render()` drops raw `token.lexeme` text directly into `innerHTML`, so typing `<`, `>`, and HTML tags breaks the editor DOM and can inject markup.

### TypeScript and ESLint Errors
- `npx tsc -p .nuxt/tsconfig.app.json --noEmit` fails with `TS2322` in `app/lib/core/yasl/natives/YNativeFunction.ts` because `print` returns `null` instead of `YNativeValueWrapper.NULL`.
- `npx eslint .` reports 25 errors and 3 warnings across `EditorConsole.vue`, `VisualizerPanel.vue`, `EditorModel.ts`, `OperationDispatcher.ts`, `EditorPresenter.ts`, `Color.ts`, `QuadTree.ts`, `visualizer.ts`, `YRuntimeError.ts`, `TracerVisitor.ts`, and `Visitor.ts`.
- `vue-tsc` is missing from `package.json`, so Vue templates do not get typechecked.

### YASL Bugs
- `YNodeFactory.getIndexOperation` swaps `operand` and `index`, breaking `arr[0]`.
- `YNodeFactory.getTernaryExpression` sets `endIndex` to `condition.endIndex` instead of `false_statement.endIndex`.
- `YNodeFactory.getCallNode` sets `endIndex` to `callee.endIndex` instead of the closing parenthesis.
- `TracerVisitor.visitExpBinary` uses `<<` for `BIT_SHIFT_RIGHT` instead of `>>`.
- `TracerVisitor.visitExpBinary` uses `&&` for logical `OR` and checks `isBoolean()` with `||` instead of `&&`.
- `TracerVisitor.visitExpIdentifier` resets `currScope = this.currentScope.parent` instead of `currScope.parent`, causing an infinite loop once nested scopes exist.
- `TracerVisitor.visitStmtDeclaration` and `expectValue` reject variable references, so `let b = a`, `[a, b]`, and `arr.swap(i, j)` crash with `TypeError`.
- `TracerVisitor.visitExpCall` throws away native method return values like `arr.length()` and re-evaluates `node.qualifiedName` at the end.
- `TracerVisitor` leaves 17 AST visitors as silent no-ops returning `YNull`, including `if`, `else`, `while`, `for`, `switch`, `case`, `fn`, `return`, `break`, `continue`, unary, indexing, postfix, ternary, and property access.
- `YParser.parseStatement` discards the operator for `+=`, `-=`, `*=`, `/=`, `%=`, and `**=`, treating every one like plain `=`.
- `YParser.parseStatement` does not parse `if`, `else`, `while`, `for`, `switch`, `case`, `fn`, `return`, `break`, `continue`, and `{ ... }` blocks.
- `YParser.parseExpression` rejects strings, booleans, `null`, array literals, and unary expressions at statement level.
- `YParser.nud` calls `consumeExpression(0)` for prefix `-` and `not`, so `-1 + 2` parses as `-(1 + 2)`.
- `YParser.nud` misses `null`, `!`, and `~`.
- `YParser.nud` for array literals prints `"Expected ) at the end of function call"` on syntax errors and decrements `parenthesis_count` without incrementing it.
- `YParser.led` for `.` allows any expression on the right side instead of requiring an identifier.
- `YParser.expect` prints `[object Object]` because it stringifies the whole token object.
- `YHelpers.getBindingPower` misses comparisons (`==`, `!=`, `<`, `<=`, `>`, `>=`), bitwise ops, and `not`, and puts `and` and `or` at binding power 80 above arithmetic (10 and 20).
- `YHelpers.isExpressionTerminator` lists `+`, `-`, `*`, `/`, `%`, and `**` as terminators.
- `YLexer` pushes `;` into `LineMap`, mixes up 0-based and 1-based line numbers, and misses an entry for line 0.
- `YLexer` misses `\r` handling for Windows CRLF lines, block comments (`/* */`), `&&`, `||`, and `#` comments.
- `YLexer.consume_number` eats the dot before identifiers and ranges (`1.foo`, `1..10`) and checks `.` instead of the digit after `.` for bad underscores.
- `YLexer.consume_string` silently emits an empty string when input is just one quote, and reads `undefined` on a trailing backslash.
- `YLexer.consume_identifier` passes `identifier` as token type instead of looking up `YKeywords.get(identifier)`, blocking keyword aliases.
- `YArrayObj.toString` uses `|| "null"`, printing `0`, `false`, and `""` as `"null"`.
- `YArrayObj.assertIndex` and `swap` accept floats and `NaN` because they skip `Number.isInteger`.
- `YNativeMethodRegistry.call` silently returns `YNativeValueWrapper.NULL` for unknown methods instead of raising an error.
- `YEnvironment` has `parent` yet never walks it during `get` and `mutate`.
- `YTracers.ts` and `YTraceList.ts` type `operand` as `YTokenUnaryOp`, `operator` in `emitUnaryOperation` as `YTokenBinaryOp`, and `array_name` on array read and write events as `YArrayObj` instead of `string`.
- `YTraceList` copies mutable values on declaration only, letting later swaps mutate earlier trace snapshots.
- `YAst.ts` leaves `StmtAssignNode`, `StmtForNode`, `StmtWhileNode`, `StmtReturnNode`, `StmtSwitchNode`, and `DefFunctionNode` out of `YStatement`.
- `YTypeChecker.isExpression` leaves out `EXP_CALL`, `OP_POSTFIX`, and `DEF_ARRAY`.
- `YRuntimeContext.raiseMethodNotFound` is empty, `YRuntimeError` does not extend `Error`, and `YError` duplicates it.
- `StringifyTokenType` throws a raw string instead of an `Error`.
- `EditorPanel.vue` forgets to return after `code === ""`, hides parse errors inside `console.error`, and still executes ASTs that failed parsing.

### ECS and Canvas Bugs
- `Engine.detachScene` sets `this.world = scene` instead of clearing `this.world = null`.
- `Engine.loop` passes raw `t2 - t1` with no upper clamp, so switching tabs jumps animations far ahead.
- `SparseSet.add` checks `id > this.sparse.length` instead of `id >= this.sparse.length` and has a fixed cap of 10,000 IDs.
- `World.clearAll` and `World.clearAllEntities` never clear `entityComponentMap`, and `clearAll` never clears `resourceMap`.
- `World.deleteEntity` has no guard against deleting the same entity twice, corrupting live entities.
- `World.addSystem` calls `system.start()` before checking if the system is already registered.
- `VArray.children` in `visualizer.ts` is never initialized to `[]`, so `children?.push(...)` drops every element and `kill()` leaks them.
- `VValue.kill` is empty.
- `VArray` hardcodes `new Color("#00f")` and mismatches `ECRectangle(100, 100)` with `ECAxisAlignedBoundingBox(50, 50)`.
- `ESRender` draws debug `Camera` coordinates, `FPS` text, and background grid lines onto the minimal canvas, and cannot both fill and stroke a rectangle.
- `ESRender` allocates a new `Vector2D` per entity per frame and skips DPR scaling for text and line widths.
- `ESRender.updateFps` ignores elapsed overshoot beyond 1000ms.
- `ESMoveTo` drops the entity without snapping to `finalPos` and ignores `ECMoveTo.easingFunction`.
- `ESStackLayout` animates horizontal arrays only, snaps vertical arrays, and drops new swap targets when `ECMoveTo` is still running.
- `TransitionSystem.end()` throws `"Method not implemented."`, never removes finished `ECColorTransition` components, and uses the misspelled field `elaspedTimeMs`.
- `ERMouse` attaches `window` and canvas listeners with no cleanup, uses `clientLeft` and `clientTop` instead of `getBoundingClientRect()` plus DPR scaling, never resets `mouseClicked`, and disagrees with `ERCamera` on the Y-axis sign.
- `AABB.intersectsAABB` misses `Math.abs(...)`, causing false hits whenever `other` is right and below `this`.
- `Vector2D.scale` and `scale_self` check `if (!scale_y)` so passing `0` copies `scale` instead.
- `Easings.easeInOutCubic` and `Easings.easeInOutQuad` jump at `t = 0.5` because they omit the `(-2 * t + 2)` term and `/ 2`.
- `Color.set a` clamps alpha to `0..255` integer instead of `0..1`, breaking transparent fades.
- `Color.getHex` drops alpha `0` and appends `ff` when alpha is `1`.
- `ForceQuadTree.insert` recurses forever when two nodes share one position, and `getForceDueToRegions` divides by zero when `l === 0`.
- `ThemeManager.applySystemTheme` leaks a `matchMedia` listener on every call and lets old listeners overwrite manual light and dark choices.
- `ThemeManager` accesses bare `document` and `window`, throwing `ReferenceError` outside browsers, and leaves `currentTheme` undefined until `setThemeMode` runs.
- `ESTransition.ts`, `Color.ts`, and `QuadTree.ts` use `~/lib/...` alias imports while sibling files use relative imports, and `ESCamera.ts` appends `.ts` extensions.
- `Color.ts` forms a circular import with `app/lib/core/engine/utils/index.ts`.
- `ECText` defaults to `"serif"` instead of matching the studio font.
- `ECAxisAlignedBoundingBox.containsPoint` uses strict `<` and `>` while `AABB.containsPoint` uses `<=` and `>=`.
- `ECLayoutGroup` keeps an unused `nextMemberIndex` field.
- `graph.ts` joins every line in `toString()` with no newline.

### Editor Bugs
- `EditorLineTable.getCharacterOffset` calls `this.getLineEnd(line + 1)` instead of `this.getLineEnd(line)`, clamping to the next line.
- `EditorLineTable.findLineNumber` returns `-1` for negative offsets instead of clamping to `0`.
- `EditorModel` hardcodes `tabSize: 6`, corrupts later carets when multiple carets edit, and skips bounds checks on `deleteChars`.
- `EOpIndent` and `EOpOutdent` loop forward over rows instead of reverse, shifting later line-start offsets.
- `EOpOutdent.invert` reinserts a full `tabSize` of spaces even when fewer spaces were removed.
- `OperationDispatcher` has no history cap, no grouped typing batches, and never restores carets and selections on undo and redo.
- `EditorPresenter.deleteSelection` skips `OperationDispatcher`, so deleting a selection cannot be undone.
- `EditorPresenter.setCode` skips `OperationDispatcher`, keeps stale undo history, and leaves out-of-bounds carets.
- `EditorPresenter.clampEditorPosition` allows `line === maxLines` instead of `maxLines - 1`.
- `EditorPresenter.handlers` never wires `selectAll`, `copy`, `cut`, `paste`, `undo`, and `redo` even though `KeybindingService` defines them.
- `EditorPresenter.deleteWord` and `moveCaretByWord` loop over carets while calling helpers that loop over all carets again.
- `EditorPresenter.outdent` shifts selections and carets by full `tabSize` even when fewer spaces were removed.
- `EditorPresenter` keeps a dead `jumpSelection` method and ~40 lines of commented-out old `indent` code.
- `EditorView` ignores scroll offsets for caret, active row, selection, and gutter, uses `Math.round` instead of `Math.floor` in hit-testing, and breaks multiline comments and strings because it lexes one line at a time.
- `EditorView` uses `tabIndex = 1`, an `<input>` with no IME composition events, and has no `dispose()` method.
- `FontService` appends a hidden `<span>` with no `dispose()`, has `"ABCDEFGHIZKLMNOPQRSTUVWXYZ"` (`Z` instead of `J`), and never re-measures when webfonts load and font size changes.
- `KeybindingService` misses `Ctrl+A`, `Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Ctrl+Shift+Z`, `Home`, `End`, `PageUp`, `PageDown`, and macOS `Meta` shortcuts, and breaks `AltGr` characters.
- `EditorSelection` comments say `active` while the field is named `head`.

### UI, Theme, and Accessibility Bugs
- Two theme systems fight each other: `app/app.vue` binds `$colorMode.value` while also calling `useThemeManager()`.
- `app/app.vue` forces `ThemeMode.AUTO` on every load, wiping out any saved light and dark choice.
- `useThemeManager` stores state inside a local `ref` per caller instead of shared state, wraps no `try/catch` around `localStorage`, does not validate saved values, and skips saving `ThemeMode.AUTO`.
- `AppHeader.vue` checks `themeMode === 'light'`, so toggling from `AUTO` while already in light mode stays light.
- `AppHeader.vue` sets `background-image: url("./favicon.ico")`, a broken relative CSS path that ignores `baseURL: '/algo/'`.
- `app/assets/css/code.css` has the typo `font-family: "JetBrains \Mono", monospace;`, breaking the monospace font on all editor children.
- `app/assets/css/code.css` uses `#a6a6a6` text, `#fff` whitespace dots, `#ff0000` symbols, and `rgba(255,255,255,0.03)` background in light theme, making code faint and dots invisible.
- `app/assets/css/code.css` uses `overflow: scroll` (forcing permanent scrollbars) and `user-select: none` on `.yl-editor-wrapper *`.
- `app/assets/css/theme.css` asks for `Inter` while `nuxt.config.ts` loads `Noto Sans`.
- `app/assets/css/default.css` resets `* { margin: 0; padding: 0; border: none; }` globally (clashing with Tailwind and `@nuxt/ui`) and sets `body { position: absolute; width: 100vw; }`.
- `PixelSplitPane.vue` leaks four `window` listeners on unmount, clamps drag against `rect.width` instead of `rect.left + rect.width`, mixes `width: 50%` with `style.flex`, has no keyboard support, and stays side-by-side on narrow phone screens.
- `VisualizerPanel.vue` checks `if (!container.value) return;` before stopping the engine on unmount, stops and restarts the engine on every resize tick, and binds `window` as `this` in `onInitialized?.call(window, ...)`.
- `PixelLoader.vue` renders a dark overlay even in light mode, blinking text, and heavy borders.
- `app/pages/index.vue` uses `NodeJS.Timeout` inside browser code instead of `ReturnType<typeof setInterval>`, hardcodes one sample snippet, assumes any object trace has `.getArray()`, and hides runtime failures.
- `EditorConsole.vue` shows techy `"TERMINAL"` chrome and `> Ready.` text with no clear button and no error styling.
- `EditorView` hidden input has no `aria-label`, no `opacity: 0`, and no focus outline on the wrapper.
- Across `app/`, 34 `console.log`, `console.warn`, `console.error`, and `console.assert` calls remain in production paths.

### Config, Build, and Docs Issues
- `nuxt.config.ts` loads CSS files via `fs.readdirSync`, so stylesheet order depends on the filesystem.
- `nuxt.config.ts` sets `href: '/favicon.ico'`, ignoring `baseURL: '/algo/'` on GitHub Pages.
- `nuxt.config.ts` leaves `devtools: { enabled: true }` in production config.
- `package.json` ships `@nuxt/ui`, `@nuxtjs/tailwindcss`, `@tailwindcss/vite`, `@nuxt/image`, `@nuxt/scripts`, `sass-embedded`, `@nuxt/eslint`, and `@nuxt/test-utils` all in `dependencies` when several are unused dev tools and Tailwind is installed twice.
- `.github/workflows/nuxtjs.yml` keys its cache on `hashFiles('dist')` before building, so the cache misses cleanly every run.
- `app/lib/core/yasl/language.md` has typos (`langugae`, `Paramater`), wrong precedence (`and` and `or` above arithmetic), a stray `| * %` line, and describes grammar features the parser does not build.
- `devlog.md` has a broken `![img.png](img.png)` image link and spelling errors.
- `readme.md` uses a pixel screenshot and says nothing about how to install, test, and run locally.

---

## Phase 1: Minimal UI First

Visual simplicity comes before everything else. Plain black and white surfaces, one accent color, no borders, no glows, no techy clutter.

### Design Tokens and Theme Reset
- [x] Replace `app/assets/css/theme.css` with plain light and dark black-and-white tokens plus one `--accent` variable (no border widths, no drop shadows, no `--debug-color`).
- [x] Pick just two simple fonts: one monospace font for the IDE (editor and output) and one other font for the rest of the UI; load only those two in `nuxt.config.ts` and match CSS variables to them.
- [x] Fix CSS load order explicitly in `nuxt.config.ts` instead of `fs.readdirSync`.
- [x] Replace `app/assets/css/default.css` so it removes `position: absolute; width: 100vw;` on `body`, drops heavy scrollbar borders, adds standard `scrollbar-width` and `scrollbar-color`, and stops fighting utility resets.
- [x] Remove unused `app/assets/css/main.css` and move any shared rules into explicit files.
- [x] Add smooth, short subtle state transitions (zero bounce, zero glow) that turn off under `prefers-reduced-motion: reduce`.
- [x] Fix `app/assets/css/code.css`: fix `"JetBrains \Mono"` typo, readable high-contrast light and dark syntax colors, visible whitespace dot color in light mode, `overflow: auto`, `opacity: 0` on hidden input, and remove unused variables.
- [x] Unify theme handling into one manager: remove `$colorMode.value` conflict from `app/app.vue`, stop forcing `ThemeMode.AUTO` on load, share state via `useState` in `useThemeManager.ts`, validate `localStorage` inside `try/catch`, save `AUTO` when picked, and fix `AppHeader.vue` toggling from `AUTO`.
- [x] Fix `ThemeManager.ts` listener leak, guard `document` and `window` with `typeof`, initialize `currentTheme` safely, and add subscribe and unsubscribe callbacks.
- [x] Remove pixel color palette from `app/lib/core/engine/theme/ThemeStyle.ts` and switch to black, white, soft neutral gray, and one accent color.

### Borderless Layout and Components
- [x] Replace `AppHeader.vue` pixel bar with a slim flat header: short plain title (`Algo`), theme toggle, and slot for settings and run controls; fix broken `url("./favicon.ico")`.
- [x] Replace `PixelButton.vue`, `PixelSplitPane.vue`, and `PixelLoader.vue` with plain minimal components (for example `FlatButton`, `SplitPane`, `LoadingState`) using flat spacing and soft background contrast instead of borders and box shadows.
- [x] Fix `SplitPane` math (`rect.left + rect.width`, proper `flex-basis`), clean up `window` listeners in `onUnmounted`, add touch handling, add keyboard resize (`role="separator"`, `aria-orientation`, `aria-valuenow`, arrow keys), and stack panels vertically on narrow screens.
- [x] Remove unused `PixelDivider.vue`, `PixelPanel.vue`, `BaseCard.vue`, and `app/layouts/divider.vue` after checking references.
- [x] Update `EditorToolbar.vue` to plain flat controls: Run, Pause, Step Back, Step Forward, Reset, Speed, and Settings slots.
- [x] Update `EditorConsole.vue` to plain `"Output"` heading, clean empty hint (`Run code to see output.`), plain text lines with error tone using accent and muted danger color, and a Clear button.
- [x] Replace `v-html` in `EditorConsole.vue` with structured log entries `{ text, level, time }` rendered with plain interpolation `{{ log.text }}`.
- [x] Fix `EditorPanel.vue` layout: clean flat divider space between editor and output, resizable output height, proper focus outline on the editor frame, no dynamic import of an already-imported class.
- [x] Fix `VisualizerPanel.vue`: remove inset shadow, remove empty toolbar placeholder until playback controls land, fix `onBeforeUnmount` cleanup order, keep engine running smoothly on resize without stop and start churn, and emit `initialized` instead of `call(window, ...)`.
- [x] Verify icons render offline in static build without runtime CDN stalls (bundle used icons locally).
- [x] Add crisp favicon using Nuxt `baseURL` so it loads under `/algo/`.

### Minimal Canvas Visuals
- [x] Keep background grid lines, `Camera` coordinate text, and `FPS` overlay enabled by default behind optional `showGrid` and `showDebugHud` flags in `ESRender.ts` (per user preference).
- [x] Redesign array elements in `visualizer.ts` to use the minimum needed for clear distinction by eye: flat background fill, thin `1px` contrast stroke, clear value text in the matching studio font, small index label underneath, and thin accent highlight only on active and swapped elements.
- [x] Add `FillAndStroke` draw support in `ESRender.ts` and scale stroke width and text cleanly for `devicePixelRatio`.
- [x] Keep highlight distinction minimal without underlines, shadows, thick borders, and extra lift clutter (thin `1px` accent border and accent value text only, per user preference).
- [x] Match `ECText` default font family to the chosen studio monospace font.
- [x] Remove hardcoded `#00f` border from `VArray` and pull every color from `ThemeManager`.
- [x] Fix `ECRectangle` and `ECAxisAlignedBoundingBox` size mismatch so layout spacing matches drawn boxes.
- [x] Add a clean empty-canvas hint in HTML (not canvas) when no data structure is active yet.

---

## Phase 2: Critical Fixes and Cleanups

Fix real bugs, security holes, type errors, and lint issues before adding big features.

### Compiler and Type Checks
- [x] Fix `TS2322` in `app/lib/core/yasl/natives/YNativeFunction.ts` so `print` returns `YNativeValueWrapper.NULL`.
- [ ] Install `vue-tsc` as a dev dependency and add `lint`, `typecheck`, and `build` scripts to `package.json` (`lint`, `typecheck`, and `build` scripts added; `vue-tsc` install awaits network access).
- [x] Move dev-only packages (`@nuxt/eslint`, `@nuxt/test-utils`, `@tailwindcss/vite`, `@nuxtjs/tailwindcss`, `sass-embedded`) to `devDependencies`, remove unused packages (`@nuxt/image`, `@nuxt/scripts`, duplicate Tailwind package), and drop removed modules from `nuxt.config.ts`.
- [x] Clear all 25 ESLint errors and 3 ESLint warnings so `npx eslint .` exits cleanly with zero errors.
- [x] Remove all 34 stray `console.log`, `console.warn`, `console.error`, and `console.assert` calls from runtime modules (keep one small logger helper if needed).
- [x] Remove commented-out dead code blocks in `EditorPresenter.ts`, `TracerVisitor.ts`, `EOpIndent.ts`, `graph.ts`, and `GraphBuilder.ts`.

### YASL Bug Fixes
- [x] Remove the 6 duplicate `YHelpers` re-exports in `app/lib/core/yasl/index.ts`.
- [x] Remove duplicate `"in"` entry in `YKeywords` inside `app/lib/core/yasl/YToken.ts`.
- [x] Fix `StringifyTokenType` to throw `new Error(...)` instead of a string.
- [x] Fix `YNodeFactory.getIndexOperation` argument order (`operand`, `index`), `getTernaryExpression` `endIndex`, and `getCallNode` `endIndex`.
- [x] Fix `YArrayObj.toString` to use `??` instead of `||` so `0`, `false`, and `""` print properly.
- [x] Add `Number.isInteger` checks to `YArrayObj.assertIndex` and `YArrayNativeMethods` `swap`.
- [x] Fix `YNativeMethodRegistry.call` to raise a clear error when a method does not exist.
- [x] Fix `TracerVisitor.visitExpBinary`: `>>` for `BIT_SHIFT_RIGHT`, `||` with `&&` guard for `OR`, divide-by-zero check, negative repeat count guard.
- [x] Fix `TracerVisitor.visitExpIdentifier` scope loop to walk `currScope.parent`, and wire `YEnvironment.get` and `mutate` to walk `parent`.
- [x] Fix `TracerVisitor.expectValue` to dereference `ref` values so `let b = a`, `[a, b]`, and `arr.swap(i, j)` work.
- [x] Fix `TracerVisitor.visitExpCall` to return actual call results (like `arr.length()`) and raise an error on unknown functions.
- [x] Fix `YParser.nud` array literal error message and `parenthesis_count` mismatch.
- [x] Fix `YParser.nud` prefix binding power for `-`, `!`, `~`, and `not`, and add `null`.
- [x] Fix `YParser.expect` to print readable token text instead of `[object Object]`.
- [x] Fix `YParser.led` for `.` to require an identifier on the right side.
- [x] Fix `YHelpers.getBindingPower` precedence table for logical, comparison, bitwise, arithmetic, and power ops.
- [x] Fix `YHelpers.isExpressionTerminator` to stop treating arithmetic ops as terminators.
- [x] Fix `YLexer` `\r\n` handling, trailing quote EOF check, trailing backslash check, dot lookahead in numbers, underscore check after dot, and `YKeywords.get(identifier)` lookup.
- [x] Fix `LineMap` so line 0 starts at offset `0`, line numbers stay consistent, and `;` never increments line count.
- [x] Fix `YTracers.ts` and `YTraceList.ts` wrong types and deep-copy mutable values on every trace event.
- [x] Fix `EditorPanel.vue` empty-code early return, show lexer and parser errors with line and column in the output panel, and skip running programs with parse errors.
- [x] Merge `YError` and `YRuntimeError` into one `Error` subclass and implement `raiseMethodNotFound`.

### ECS Bug Fixes
- [x] Fix `Engine.detachScene` to set `this.world = null` when matching `scene`.
- [x] Clamp `dt_ms` inside `Engine.loop` (for example max `50ms`) so hidden tabs never explode motion.
- [x] Fix `SparseSet.add` bounds check (`id >= this.sparse.length || id < 0`) and let `sparse` grow dynamically when capacity runs out.
- [x] Fix `World.clearAll` and `World.clearAllEntities` to clear `entityComponentMap`, and clear `resourceMap` in `clearAll`.
- [x] Guard `World.deleteEntity` against double delete and call `system.start()` only when adding a new system.
- [x] Initialize `VArray.children = []` and save and delete the entity in `VValue.kill` (remove `VValue` if unused).
- [x] Fix `ESMoveTo` to snap `pos` to `finalPos` on finish and honor `moveTo.easingFunction`.
- [x] Fix `ESStackLayout` so rapid swaps overwrite running `ECMoveTo` smoothly and vertical layout animates just like horizontal.
- [x] Fix `TransitionSystem`: rename `elaspedTimeMs` to `elapsedTimeMs`, remove `ECColorTransition` when done, and make `end()` a clean no-op.
- [x] Fix `ERMouse` coordinates (`getBoundingClientRect()` plus DPR), Y-axis sign consistency with `ERCamera`, click reset after read, `{ passive: false }` on `wheel`, and add `dispose()`.
- [x] Fix `AABB.intersectsAABB` (`Math.abs`), `Vector2D.scale` and `scale_self` (`scale_y === undefined`), `Easings.easeInOutCubic` and `easeInOutQuad`, `Color.set a` (`0..1`), and `Color.getHex` (alpha `0` and `1`).
- [x] Remove circular import in `Color.ts` and switch `ESTransition.ts`, `Color.ts`, `QuadTree.ts`, and `ESCamera.ts` to consistent relative imports without `.ts`.
- [x] Fix `ESRender` to avoid per-entity `new Vector2D` allocations and compute FPS with actual elapsed time (component sparse-set iteration remains optional for larger scenes).
- [x] Fix `ECAxisAlignedBoundingBox.containsPoint` boundary consistency with `AABB.containsPoint`.
- [x] Remove unused `nextMemberIndex` field in `ECLayoutGroup`.
- [x] Guard `ForceQuadTree.insert` max depth and `l === 0` division if keeping `QuadTree.ts`.

### Editor Bug Fixes
- [x] Escape all text inside `EditorView.render()` using `textContent` and safe DOM node creation (zero raw `innerHTML` injection).
- [x] Fix `EditorLineTable.getCharacterOffset` to call `getLineEnd(line)` instead of `getLineEnd(line + 1)`.
- [x] Clamp `EditorLineTable.findLineNumber` so negative offsets return `0`.
- [x] Fix `EditorPresenter.clampEditorPosition` to clamp `line` to `0..maxLines - 1`.
- [x] Route `EditorPresenter.deleteSelection` through `OperationDispatcher` so deleting selected text supports undo.
- [x] Fix `EditorPresenter.setCode` to reset carets, selections, and undo history cleanly.
- [x] Fix `EOpIndent` and `EOpOutdent` to process rows from highest index to lowest index.
- [x] Record exact removed space counts per row in `EOpOutdent` so `invert()` restores the exact spaces removed.
- [x] Fix `EditorPresenter.outdent` to shift carets and selections by exact removed counts.
- [x] Fix `EditorPresenter.deleteWord` and `moveCaretByWord` nested multi-caret loop bugs.
- [x] Fix `EditorModel.deleteChars` bounds clamping and multi-caret offset adjustment.
- [x] Wire `undo`, `redo`, `selectAll`, `copy`, `cut`, and `paste` handlers inside `EditorPresenter`.
- [x] Fix `EditorView` scroll sync (caret, selection, active row, gutter) and `getEditorPosition` (`Math.floor` plus scroll offsets).
- [x] Replace `tabIndex = 1` with proper focus handling, add `aria-label`, and add `dispose()` to `EditorView`, `EditorPresenter`, and `FontService`.
- [x] Fix `FontService` alphabet typo (`J`) and re-measure after `document.fonts.ready`.
- [x] Fix `KeybindingService` shortcuts (`Home`, `End`, `PageUp`, `PageDown`, `Ctrl+Shift+Z`, macOS `Meta`, `AltGr`, missing ignored keys).
- [x] Fix `EditorSelection` comment to say `head` instead of `active`.
- [x] Replace `NodeJS.Timeout` in `app/pages/index.vue` with `ReturnType<typeof setInterval>`.

---

## Phase 3: Automated Test Suite

Build safety nets before rewriting data structures and adding a VM.

### Test Runner Setup
- [x] Install `vitest` (and `@vue/test-utils` with `happy-dom` for component tests) using existing `@nuxt/test-utils` setup.
- [x] Add `vitest.config.ts` supporting standalone tests for `app/lib/core/` with zero browser boot overhead.
- [x] Add `test`, `test:watch`, and `test:coverage` scripts to `package.json`.
- [x] Create `tests/` folder mirroring `yasl/`, `engine/`, `editor/`, and `ui/`.

### YASL Tests
- [x] Unit tests for `LineMap`: line 0, multi-line, CRLF, end of file, out-of-range offsets.
- [x] Unit tests for `YLexer`: keywords, identifiers, numbers, underscores, floats, strings, escapes, comments, errors, empty input, trailing quote, trailing backslash, CRLF.
- [x] Unit tests for `YParser`: precedence, associativity, unary, arrays, indexing, calls, declarations, compound assignments, error recovery, control flow once added.
- [x] Unit tests for `YArrayObj` and `YArrayNativeMethods`: `0`, `false`, `""`, bounds checks, float index rejection, `swap`, `length`, unknown method errors.
- [x] Unit tests for `YEnvironment`: define, duplicate define, mutate, nested parent lookup, shadowing.
- [x] Unit tests for `TracerVisitor`: arithmetic, shifts, logical ops, variable-to-variable assignment, array swaps, stdout capture, trace snapshot immutability, error handling.

### ECS Tests
- [x] Unit tests for `SparseSet`: add, overwrite, remove last, remove middle, contains, dynamic growth, negative IDs.
- [x] Unit tests for `World`: create, double delete, swap-and-pop integrity, components, resources, duplicate systems, `clearAll`, `clearAllEntities`.
- [x] Unit tests for `Vector2D`, `AABB`, `Color`, `Easings`, `Lerp`, `MathUtils`.
- [x] Unit tests for `ESMoveTo`, `ESStackLayout`, `TransitionSystem`, `KinematicsSystem`, and `Engine` `dt` clamping and `detachScene`.
- [x] Unit tests for `Visualizer`: spawning arrays, overwriting variables without leaks, swapping, resetting scene.

### Editor Tests
- [x] Unit tests for `DocumentModel` and `EditorLineTable`: insert, delete, line lookup, offset clamping, empty doc, trailing newline.
- [x] Unit tests for `OperationDispatcher`, `EOpInsertText`, `EOpDeleteText`, `EOpIndent`, `EOpOutdent`: lossless undo and redo across multi-line mixed-indent text.
- [x] Unit tests for `KeybindingService` and `Keymap`: printable keys, `Ctrl`, `Shift`, `Meta`, `AltGr`, ignored keys.
- [x] Unit tests for `EditorPresenter`: typing, selection delete undo, indent, outdent, word move, word delete, `setCode`, clamping, copy, cut, paste, select all.

### Integration and UI Tests
- [x] End-to-end headless test: YASL source string -> lexer -> parser -> runtime -> traces -> `Visualizer` state updates.
- [x] Security test: HTML tags printed via `print()` render as plain text in `EditorConsole.vue`.
- [x] Security test: `<script>` and `x < y` inside editor stay escaped text nodes in `EditorView`.
- [x] Component test for `SplitPane`, `ThemeManager`, and playback controls.

---

## Phase 4: Complete Structure and Separate Boundaries

Clean module boundaries make every later feature small and easy to test.

### Playback Controller
- [x] Ask the user how to structure `app/composables/useVisualizerEngine.ts` since it coordinates the UI side outside ECS, YASL, and Editor.
- [x] Move trace replay state and timer out of `app/pages/index.vue` into `app/composables/useVisualizerEngine.ts`.
- [x] Support Play, Pause, Resume, Step Forward, Step Back, Jump to Step, Reset, and Speed control.
- [x] Show current step number, total steps, and highlight the active line in the editor while stepping.
- [x] Guard `traceReceiver` against non-array object values and unknown trace types.

### Clear Module Boundaries
- [x] Inject `EditorPresenter` and a pluggable `SyntaxHighlighter` interface into `EditorView` instead of constructing `EditorPresenter` and `YLexer` inside the view.
- [x] Move `MathUtils` (and shared `binarySearch`) into `app/lib/core/utils/` so Editor and YASL stop importing from Engine.
- [x] Add `DocumentModel` helper methods so `EditorPresenter` never calls `getLineTable()` directly.
- [x] Extract a small `app/lib/core/engine/visualizerAdapter.ts` (outside pure ECS) so `Visualizer` only receives plain visual commands and data arrays, never `YNativeValueWrapper`.
- [x] Create a single `compileAndRunYasl` service so `EditorPanel.vue` only displays text and output.
- [x] Wire `YStdIO` interface into `TracerVisitor` and `YNativeFunctions` so stdout and future stdin share one contract.

### Decide and Finish Stubs
- [x] Move `Keymap` class out of `KeybindingService.ts` into `app/lib/core/editor/services/events/keys/Keymap.ts`.
- [x] Wire `app/lib/core/engine/events.ts` with a tiny typed event emitter for scene and playback events (delete if unnecessary).
- [x] Build ECS tag helpers in `app/lib/core/engine/world/tags/Tags.ts` when tags are needed; delete the empty file until then.
- [x] Build `app/lib/core/editor/view/ReplView.ts` on top of the runner when REPL mode starts; delete the empty file until then.
- [x] Move legacy graph code (`graph.ts`, `GraphBuilder.ts`, `QuadTree.ts`) into an experimental folder; delete unused parts until graph visuals start.
- [x] Remove unused `app/lib/core/yasl/parser/BinarySearch.ts` once shared binary search lives in `app/lib/core/utils/`.
- [x] Remove unused `ECDraggable.ts` and `ECGroupMember.ts` until dragging and grouping systems need them.
- [x] Standardize import paths across `app/lib/core/` (relative paths inside core so standalone tests never need Nuxt aliases).
- [x] Check `app/lib/core/yasl/index.ts` exports so callers get one clean public entry point.

---

## Phase 5: Fast Editor Data and Editing Features

Make typing feel instant even on large files.

### Faster Document Storage
- [x] Benchmark current `DocumentModel` on a 10,000-line file as a baseline.
- [x] Replace the flat string inside `DocumentModel` with a Piece Table (preserving the same public interface so callers barely change).
- [x] Update line starts incrementally inside `EditorLineTable` using the edited range instead of rescanning the whole file.
- [x] Add transaction grouping in `OperationDispatcher` so continuous typing undoes by word and pauses, with a max history cap (for example 200 entries).
- [x] Store caret and selection snapshots with each operation so undo and redo put the cursor back in the right spot.

### Dirty-Line Lexing and Rendering
- [x] Track edited line range in `DocumentModel` and return dirty line numbers to `EditorView`.
- [x] Lex incrementally with tokenizer state carried across lines so multiline comments and multiline strings highlight accurately.
- [x] Update only changed row DOM elements instead of rebuilding `this.textLayer.innerHTML`.
- [x] Skip text DOM work completely when only caret position and selection changed.
- [x] Batch edits inside one `requestAnimationFrame` so one keypress renders at most once.
- [x] Add basic viewport virtualization so huge files only keep visible rows in the DOM.

### Everyday Editing Comfort
- [x] Switch hidden input detector to `<textarea>` with `compositionstart` and `compositionend` for IME languages and mobile keyboards.
- [x] Support full mouse selection (double-click word, triple-click line, drag auto-scroll).
- [x] Support bracket matching, auto-closing pairs, and auto-indent on `Enter`.
- [x] Support line comment toggle (`Ctrl+/`).
- [x] Support find and replace inside the editor.
- [x] Show inline squiggle marks and hover message for lexer, parser, and runtime errors.
- [x] Support configurable tab size and soft tabs (default `4` instead of `6`, user editable).
- [x] Keep code in `localStorage` safely (autosave draft) with a quick Reset Example button.

---

## Phase 6: Settings and Customizable IDE

Ask the user how to structure the Settings feature first because it sits outside ECS, YASL, and Editor.

### Core Settings System
- [ ] Ask the user for preferred structure: store module, drawer, modal, full page, and preset format.
- [ ] Create one typed settings schema with sensible defaults, version number, and validation on load.
- [ ] Persist settings safely in `localStorage` with `try/catch` and fallback to defaults if corrupt.
- [ ] Sync settings live to CSS variables, `EditorModel`, `FontService`, `KeybindingService`, `ThemeManager`, and playback speed.
- [ ] Add Reset to Defaults, Export JSON, and Import JSON (validated) actions.

### Theme Customization
- [ ] Built-in minimal themes: Pure Light (black text on white), Pure Dark (white text on black), and Follow System.
- [ ] Accent color picker with a few calm high-contrast presets plus custom hex input and contrast check warning.
- [ ] Editable syntax token colors for keywords, strings, numbers, comments, identifiers, and errors.
- [ ] Custom canvas colors derived from theme (background, box fill, stroke, text, active accent, muted label).
- [ ] Save and rename custom user theme presets locally.

### Editor and Visualizer Options
- [ ] Text editing controls: IDE monospace font choice, UI font choice, font size, tab size, line numbers toggle, active line highlight toggle, whitespace dots toggle, word wrap toggle. Keep line spacing and character spacing untouched.
- [ ] Visualizer controls: animation speed, reduced motion toggle, show array indices toggle, optional debug HUD (FPS and camera coords off by default).
- [ ] Keybinding editor: view every shortcut, rebind keys, detect conflicts, switch presets (Default, VS Code, Vim basics later).
- [ ] Syntax style selector (connects to Phase 9) and target language selector (connects to Phase 10).

---

## Phase 7: YASL Virtual Machine and Full Language

Move from tree-walking AST execution to clean instructions and a steppable VM, as planned in `devlog.md`.

### Full Parser and Runtime Language Support
- [ ] Keep `app/lib/core/yasl/language.md` matched to real parser rules as each feature ships.
- [ ] Parse and execute block statements `{ ... }` with real lexical scopes (`YEnvironment.parent`).
- [ ] Parse and execute `if`, `else if`, `else`.
- [ ] Parse and execute `while` loops, `for` loops, `break`, and `continue`.
- [ ] Parse and execute `switch`, `case`, and `default`.
- [ ] Parse and execute function definitions (`fn`), parameters, recursion, `return`, and local scope frames.
- [ ] Parse and execute unary ops (`-`, `!`, `~`, `not`), ternary (`? :`), comparisons (`==`, `!=`, `<`, `<=`, `>`, `>=`), logical ops with short-circuiting (`and`, `or`), and `**` power.
- [ ] Parse and execute compound assignments (`+=`, `-=`, `*=`, `/=`, `%=`, `**=`) and postfix `++` and `--`.
- [ ] Parse and execute array read and write indexing (`arr[i]`, `arr[i] = val`) with array read and write traces.
- [ ] Add `const` bindings (cannot reassign after creation).
- [ ] Expand array native methods: `push`, `pop`, `insert`, `remove`, `slice`, `reverse`, `clear`, `indexOf`, `length`, `swap`.
- [ ] Add data structure types and minimal ECS visuals one by one: `Stack`, `Queue`, `Set`, `Map`, `LinkedList`, `Tree`, `Graph`.
- [ ] Add `print`, `println`, `range`, `floor`, `ceil`, `abs`, `min`, `max`, `random`, and simple input support via `YStdIO`.
- [ ] Add built-in starter algorithm examples (Bubble Sort, Selection Sort, Insertion Sort, Binary Search, Quick Sort, Merge Sort, BFS, DFS).

### IR, Bytecode, and Steppable VM
- [ ] Define small instruction objects (JS objects like `LOAD_CONST`, `LOAD_VAR`, `STORE_VAR`, `ADD`, `CMP`, `JUMP`, `JUMP_IF_FALSE`, `CALL`, `RET`, `ARRAY_GET`, `ARRAY_SET`, `ARRAY_SWAP`, `PRINT`, `HALT`).
- [ ] Build a VM state object with registers (instruction pointer, stack pointer, flags), operand stack, call stack, heap, and scope frames.
- [ ] Compile AST to bytecode instructions in a new `compiler/` module inside `app/lib/core/yasl/`.
- [ ] Attach source map entries linking each instruction back to source line and column.
- [ ] Record compact undo deltas per instruction so stepping backward restores exact state without re-running from scratch.
- [ ] Emit visualization events from the VM so playback, variable watch panel, and call-stack panel read directly from VM snapshots.
- [ ] Run the VM inside a Web Worker with a configurable max-step guard and Cancel button so infinite loops never freeze the tab.
- [ ] Add a minimal Variables and Call Stack view (hidden behind a toggle so the default screen stays calm and uncluttered).
- [ ] Keep `TracerVisitor` only until the VM passes all YASL tests, then retire the duplicate execution path.

### Module Import Hooks
- [ ] Add Python-like module tokens and keywords (`import`, `from`, `as`) in `app/lib/core/yasl/YToken.ts`.
- [ ] Add `StmtImportNode` in `app/lib/core/yasl/YAst.ts` and `app/lib/core/yasl/YNode.ts` covering `import helpers`, `from helpers import swap`, `from helpers import swap as s`, and relative dots (`.`, `..`).
- [ ] Parse top-level imports in `app/lib/core/yasl/parser/YParser.ts` with full source spans for diagnostics and future go-to-definition.
- [ ] Add `app/lib/core/yasl/modules/ModuleResolver.ts` defining pure `ModuleSource` and `ModuleResolver` contracts, cycle detection with the full import chain, and topological module ordering for the compiler and VM.
- [ ] Add `list()` on `YNativeMethodRegistry` so IDE suggestions and checks read live registered names from `YArrayNativeMethods` instead of hardcoded lists.

---

## Phase 8: Multi-File Workspace and Real-Time IDE Support

Build multi-file projects, module imports, live code analysis, basic smart suggestions, and redundant code checks on clean interfaces so heavy IDE features can plug in later without rewrites.

### Multi-File Workspace and Storage
- [ ] Add `app/lib/core/workspace/ProjectWorkspace.ts` holding normalized file paths (such as `main.yasl` and `helpers.yasl`), each with its own `DocumentModel` (Piece Table plus version counter), carets, selections, scroll position, and undo stack.
- [ ] Implement `ModuleResolver` directly on `ProjectWorkspace` so both live analysis and the VM read unsaved buffers.
- [ ] Emit typed workspace events (`file-created`, `file-renamed`, `file-deleted`, `file-changed`, `active-file-changed`).
- [ ] Define a pluggable `WorkspaceStorage` interface (`load()`, `save()`) with an IndexedDB adapter as the primary browser store and an in-memory adapter for unit tests and restricted browser modes.
- [ ] Add a minimal flat collapsible file list sidebar (closed by default to keep screens calm) with create, rename, delete (keeping at least one file), and small dirty and error indicator dots.
- [ ] Allow clicking any diagnostic in `EditorConsole.vue` to open the matching file and jump to its line and column.

### Real-Time Language Service
- [ ] Add `app/lib/core/yasl/analysis/types.ts` with `SourceSpan`, `AnalysisDiagnostic` (`error`, `warning`, `hint`), `SymbolInfo` (with `references`), `CompletionItem`, `AnalysisPass`, and reserved provider contracts (`HoverProvider`, `DefinitionProvider`, `QuickFixProvider`, `RenameProvider`) ready for a future Web Worker client.
- [ ] Add `app/lib/core/yasl/analysis/SymbolTableBuilder.ts` to build nested lexical scopes, declarations, reads, writes, top-level exports, resolved Python-like imports across files, and basic literal value hints (tolerant of partial syntax errors).
- [ ] Add `app/lib/core/yasl/analysis/AnalysisPasses.ts` with modular redundant code checks: `unused-variable`, `unused-import`, `unreachable-code`, `duplicate-declaration`, `self-assignment`, `constant-condition`, `shadowed-variable`, and `empty-block`.
- [ ] Add `app/lib/core/yasl/analysis/CompletionProvider.ts` suggesting keywords from `YKeywords`, visible variables, parameters, functions, imported symbols, registered native methods after `.`, and workspace module names inside `from` and `import` statements.
- [ ] Add `app/lib/core/yasl/analysis/YaslLanguageService.ts` caching tokens, AST, line map, symbols, and diagnostics per file version, invalidating reverse dependents when an imported file changes, running on a short debounce (around `150ms`), with zero DOM imports.

### Editor Integration
- [ ] Allow `EditorPresenter` and `EditorView` to swap the active `DocumentModel` and restore saved carets, selections, scroll offset, and undo history when changing files.
- [ ] Add `Ctrl+Space` completion intent in `Keymap.ts` plus automatic triggers after `.` and identifier typing.
- [ ] Render a minimal flat completion popup near the caret using plain text nodes and keyboard controls (`ArrowUp`, `ArrowDown`, `Enter`, `Tab`, `Escape`).
- [ ] Extend `EditorView` squiggle overlays to display `error`, `warning`, and `hint` severities with working hover tooltips above `textLayer`.

### Deferred Heavy IDE Features
- [ ] Run `YaslLanguageService` inside a Web Worker so large multi-file projects stay off the main thread.
- [ ] Full static type checker and type inference across modules.
- [ ] Hover cards showing signatures, inferred types, and short descriptions.
- [ ] Go to Definition (`F12` and `Ctrl+Click`) and Find All References across files.
- [ ] Cross-file Rename Symbol (`F2`) powered by `SymbolInfo.references`.
- [ ] Quick Fix actions (remove unused variable, remove unused import, add missing import).
- [ ] Semantic token highlighting and outline view (document symbols).
- [ ] Extra redundant expression checks (`x + 0`, `x * 1`, constant folding hints).

---

## Phase 9: Flexible YASL Syntax Styles

Let users write algorithms in a style that already feels familiar, compiling down to the same AST and VM.

### Shared Token and Grammar Layer
- [ ] Separate token definitions (`YTokenType`) from keyword and symbol spelling tables so multiple spellings map to one token type.
- [ ] Make `YLexer` accept a `SyntaxProfile` table for keywords, comments, operators, and optional semicolons.
- [ ] Keep one single AST (`YAst`, `YNode`) for every syntax style so the compiler, VM, visualizer, and cross-compiler never duplicate logic.

### Syntax Presets
- [ ] Default YASL style: clean, short, beginner friendly (`let`, `fn`, `and`, `or`, `not`, `//` comments, optional `;`).
- [ ] JavaScript style: `const`, `let`, `var`, `function`, `===`, `!==`, `&&`, `||`, `!`, `//` and `/* */` comments, `.length`, arrow helpers.
- [ ] Python style: `def`, `elif`, `True`, `False`, `None`, `#` comments, colon plus indentation blocks (`INDENT` and `DEDENT` tokens), `for i in range(n)`, `len(arr)`.
- [ ] C and Java style: optional type annotations (`int`, `float`, `string`, `bool`, `void`), `for (int i = 0; i < n; i++)`, `++`, `--`.
- [ ] Plain Pseudocode style: `set x to 1`, `if x > 0 then`, `end`, `swap arr[i] and arr[j]`.
- [ ] Auto-detect hint plus manual switcher in Settings and starter templates.
- [ ] Write matching parser tests confirming different syntax styles produce the exact same AST.

---

## Phase 10: Cross Compilation to Other Languages

Convert YASL AST into clean, runnable source files in popular languages. Ask the user how to structure the export UI since that UI sits outside ECS, YASL, and Editor.

### Code Generator Foundation
- [ ] Add `app/lib/core/yasl/codegen/` with a shared `CodeGenerator` interface (`generate(program, options) -> { code, warnings, sourceMap }`).
- [ ] Handle indentation, naming rules, operator precedence parentheses, and clear unsupported-feature warnings.
- [ ] Emit a source line map linking each generated line back to its YASL line.
- [ ] Keep generated code free of visualization helper noise (with an optional flag for standalone helper functions like `swap`).

### Language Targets
- [ ] JavaScript target generator (ES2020 clean output).
- [ ] Python target generator (PEP 8 spacing, `range` loops, swap tuple unpacking).
- [ ] C++ target generator (`std::vector`, `std::swap`, clean `main`).
- [ ] Java target generator (`class Solution`, `int[]` helpers).
- [ ] TypeScript target generator (uses YASL type annotations when present).

### Cross Compilation Verification and UI
- [ ] Snapshot tests for each target generator covering variables, arrays, swaps, loops, conditions, functions, recursion, and strings.
- [ ] Behavior tests that execute generated JavaScript and compare stdout against YASL VM stdout.
- [ ] Ask the user how to present converted code in the UI (side panel, tab, modal) plus Copy and Download buttons.

---

## Phase 11: Docs, CI, and Polish

Keep the project easy to open, understand, and ship.

### Docs
- [ ] Rewrite `readme.md` in plain English: what it does, how to install, test, build, and use, with a fresh minimal UI screenshot.
- [ ] Fix `app/lib/core/yasl/language.md` typos, wrong precedence table, stray line, and match grammar to the real parser.
- [ ] Fix broken `img.png` link and typos in `devlog.md`.
- [ ] Fill `contribution.md` with plain setup steps, commit style, test expectations, and UI rules.
- [ ] Add a short beginner guide with syntax examples and keyboard shortcuts inside the app.

### CI and Deployment
- [ ] Fix `.github/workflows/nuxtjs.yml` cache key (stop hashing `dist` before build; cache npm properly).
- [ ] Add lint, typecheck, and test jobs before the static build and deploy job.
- [ ] Test generated static build locally under `/algo/` base URL so CSS, JS, fonts, icons, and favicon all resolve with zero 404 errors.
- [ ] Check mobile layout, keyboard-only navigation, screen reader labels, and color contrast across both light and dark themes.
