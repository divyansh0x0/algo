# Project History

Chronological record of milestones and major changes in **Algorithm Visualizer** (`ALGO YASL Studio`).

> **Maintenance Note (for contributors & agents):** Keep this file updated when completing meaningful features, bug fixes, architectural refactors, or documentation/tooling updates. Record only verified dates, changes, and file/module areas.

---

## 2026-12-23 — Reverse ECS Animations, Seek Bar, and Optional Tooltips
- Reverse ECS animation: updated `app/lib/core/engine/visualizer.ts` (`removeArray`, `setHighlights`, `setActiveIndices`, and optional highlight override on `swap`), exported `ECMoveTo` from `app/lib/core/engine/world/components/index.ts`, stored explicit `reverseCommand` entries in `app/lib/core/engine/visualizerAdapter.ts`, and updated `app/lib/core/playback/PlaybackController.ts` and `app/composables/useVisualizerEngine.ts` so `stepBack()` and adjacent `jumpTo()` calls reverse swaps smoothly inside the ECS with `ECStackLayout` and `ECMoveTo`.
- Always-visible controls and seek bar: removed `v-if` hiding on playback controls in `app/pages/index.vue`, disabled Step Back, Play, Pause, Step Forward, Reset, Seek Bar, and Speed controls when invalid (`canStepBack`, `hasSteps`, `canStepForward`, `canReset`), and added a `#seek` slot in `app/components/feature/editor/EditorToolbar.vue` forwarded through `app/components/feature/editor/EditorPanel.vue`.
- Custom optional tooltips: added `app/components/ui/FlatTooltip.vue` (minimal high-contrast flat bubble shown on hover and focus, hidden on leave and Escape, works over disabled controls), added optional `tooltip` and `tooltipPosition` props to `app/components/ui/FlatButton.vue`, and wired tooltips across `EditorToolbar.vue`, `EditorConsole.vue`, `AppHeader.vue`, and `app/pages/index.vue`.
- Tests and verification: added `tests/ui/FlatTooltip.test.ts` and expanded `tests/engine/PlaybackController.test.ts` to prove ECS entities animate backward via `ECMoveTo` without respawning. Verified `npm test` (23 files, 94 tests passing), `npm run typecheck` (zero errors), and `npm run lint` (zero errors, zero warnings).

## 2026-12-23 — Phase 4 Structure and Module Boundaries
- Playback controller: added pure `app/lib/core/playback/PlaybackController.ts` with play, pause, resume, step forward, step back, jump to step, reset, and speed control backed by per-step snapshots. Wired `app/composables/useVisualizerEngine.ts` and placed controls, step counter, and speed selector inside `EditorToolbar` slots in `app/pages/index.vue`.
- Visualizer separation: updated `app/lib/core/engine/visualizer.ts` to take plain arrays and snapshots without importing YASL types. Added `app/lib/core/engine/visualizerAdapter.ts` to guard trace conversion and build independent per-step scene snapshots.
- YASL and editor boundaries: added `compileAndRunYasl` in `app/lib/core/yasl/runner.ts` (exported from `app/lib/core/yasl/index.ts`), wired `YStdIO` through `app/lib/core/yasl/natives/YNativeFunction.ts` and `app/lib/core/yasl/visitors/TracerVisitor.ts`, switched `EditorPanel.vue` to emit `run-complete` and delegate execution to the runner, moved `Keymap` into `app/lib/core/editor/services/events/keys/Keymap.ts`, added `DocumentModel` line helper methods and removed direct `getLineTable()` calls in `EditorPresenter.ts`, `EOpIndent.ts`, and `EOpOutdent.ts`, and injected `EditorPresenter` and `SyntaxHighlighter` (`PlainTextHighlighter`, `YaslSyntaxHighlighter`) into `EditorView.ts` alongside active trace line highlighting (styled in `app/assets/css/code.css`).
- Shared utils and cleanup: moved `MathUtils` and added shared `binarySearch` and `findFloorIndex` in `app/lib/core/utils/` (reused by `LineMap.ts`, `EditorLineTable.ts`, `EditorPresenter.ts`, and `engine/utils/Color.ts`), removed unused stubs and legacy files (`app/lib/core/engine/events.ts`, `app/lib/core/engine/world/tags/Tags.ts`, `app/lib/core/editor/view/ReplView.ts`, `app/lib/core/engine/world/components/ECDraggable.ts`, `app/lib/core/engine/world/components/ECGroupMember.ts`, `app/lib/core/engine/graph.ts`, `app/lib/core/engine/utils/QuadTree.ts`, `app/lib/core/yasl/parser/BinarySearch.ts`, and `app/lib/core/engine/utils/MathUtils.ts`), and cleaned barrel exports in `app/lib/core/engine/index.ts`, `app/lib/core/engine/utils/index.ts`, and `app/lib/core/engine/world/components/index.ts`.
- Tests and checks: added `tests/engine/PlaybackController.test.ts` and updated `tests/engine/Visualizer.test.ts`, `tests/integration/pipeline.test.ts`, and `tests/ui/EditorView.test.ts`. Verified `npm test` (22 files, 91 tests passing), `npm run typecheck` (zero errors), `npm run lint` (zero errors, zero warnings), and client plus server Nuxt bundle build (offline `@nuxt/fonts` download failed only due to no network in this environment).

## 2026-12-20 — Phase 3 Automated Test Suite
- Setup: installed `vitest`, `@vue/test-utils`, `happy-dom`, and `@vitest/coverage-v8` in `package.json` and `package-lock.json`, added `test`, `test:watch`, and `test:coverage` scripts, ignored `coverage` in `.gitignore`, and added `vitest.config.ts` with separate `core` (`node`) and `ui` (`happy-dom`) projects.
- YASL tests: added `tests/yasl/LineMap.test.ts`, `tests/yasl/YLexer.test.ts`, `tests/yasl/YParser.test.ts`, `tests/yasl/YArrayObj.test.ts`, `tests/yasl/YEnvironment.test.ts`, and `tests/yasl/TracerVisitor.test.ts`.
- ECS tests: added `tests/engine/SparseSet.test.ts`, `tests/engine/World.test.ts`, `tests/engine/utils.test.ts`, `tests/engine/systems.test.ts`, and `tests/engine/Visualizer.test.ts`.
- Editor tests: added `tests/editor/DocumentModel.test.ts`, `tests/editor/Operations.test.ts`, `tests/editor/KeybindingService.test.ts`, and `tests/editor/EditorPresenter.test.ts`.
- Integration and UI tests: added `tests/integration/pipeline.test.ts`, `tests/ui/EditorConsole.test.ts`, `tests/ui/EditorView.test.ts`, `tests/ui/SplitPane.test.ts`, `tests/ui/ThemeManager.test.ts`, and `tests/ui/EditorToolbar.test.ts`.
- Verified `npm test` (21 files, 87 tests passing), `npm run test:coverage`, `npm run lint` (zero errors, zero warnings), and `npm run typecheck` (zero errors). Checked off all Phase 3 items in `plan.md`. Noted that `TracerVisitor.visitExpUnary` is still a stub returning `YNull` (tracked in Phase 7).

## 2026-12-20 — Phase 2 Critical Fixes and Cleanups
- Compiler and tooling: fixed `print` return value in `app/lib/core/yasl/natives/YNativeFunction.ts`, added `lint` and `typecheck` scripts in `package.json`, moved dev-only packages into `devDependencies`, removed unused `@nuxt/image`, `@nuxt/scripts`, and duplicate `@nuxtjs/tailwindcss` from `package.json` and `nuxt.config.ts`, removed all runtime `console.*` calls, and cleared dead commented code including `app/lib/core/engine/GraphBuilder.ts` and unused `VValue` in `app/lib/core/engine/visualizer.ts`.
- YASL fixes: cleaned duplicate exports in `app/lib/core/yasl/index.ts`, duplicate `"in"` in `YToken.ts`, `StringifyTokenType` error type, `YNodeFactory.ts` spans and argument order, `YArrayObj.ts` `??` and integer checks, `YArrayNativeMethods.ts` integer checks, `YNativeMethodRegistry.ts` unknown method errors, `environment.ts` parent chain lookup, `LineMap.ts` 0-based indexing, `YLexer.ts` CRLF, strings, numbers, and keywords, `YHelpers.ts` precedence and terminators, `YParser.ts` errors, unary binding power, `null`, and property access checks, `YTracers.ts` and `YTraceList.ts` types and deep copies, `YRuntimeError.ts` and `YError.ts` unification, `TracerVisitor.ts` operators, dereferencing, scope traversal, call return values, and unused params, and formatted lexer and parser errors with line and column in `app/components/feature/editor/EditorPanel.vue`.
- ECS fixes (preserving grid, camera, FPS, and thin border look): fixed `Engine.ts` `detachScene` and `dt_ms` clamping, `SparseSet.ts` dynamic growth and bounds checks, `World.ts` map cleanup, double-delete guard, and duplicate system start guard, `ESMoveTo.ts` snapping and easing, `ESStackLayout.ts` rapid swap overwrite and vertical animation, `ECTransition.ts` and `ESTransition.ts` typo, cleanup, and relative imports, `ERMouse.ts` DPR coordinates, Y sign, click reset, passive wheel, and `dispose()` wired in `VisualizerPanel.vue`, `ESCamera.ts` import extensions, `AABB.ts`, `Vector2D.ts`, `Easing.ts`, `Color.ts` alpha and circular import, `QuadTree.ts` depth and zero-length guard, `ECAxisAlignedBoundingBox.ts` inclusive bounds, `ECLayoutGroup.ts` unused field, and `graph.ts` newline formatting.
- Editor fixes: escaped all editor text via DOM `textContent` and synced scroll offsets in `EditorView.ts` with `dispose()` and `aria-label`, fixed `DocumentModel.ts`, `EditorLineTable.ts`, `EditorSelection.ts`, `OperationDispatcher.ts` `clear()`, reverse-order lossless `EOpIndent.ts` and `EOpOutdent.ts`, multi-caret `EditorModel.ts`, `FontService.ts` typo, webfont re-measure, and `dispose()`, `KeybindingService.ts` shortcuts and AltGr, and `EditorPresenter.ts` clamping, undoable selection delete, `setCode` reset, word moves, clipboard, undo, redo, select all, and exact outdent shifts.
- Verified `npx eslint .` exits cleanly with zero errors and zero warnings, `npx tsc -p .nuxt/tsconfig.app.json --noEmit` exits with zero errors, and `grep` finds zero `console.*` calls in `app/`. Left `vue-tsc` installation unchecked in `plan.md` because this environment has no network access.

## 2026-12-20 — Phase 1 Minimal Canvas Visuals (Thin Borders, Grid Kept)
- Updated `app/lib/core/engine/world/components/ECDrawable.ts` to add `ECDrawableStyle.FillAndStroke`.
- Updated `app/lib/core/engine/world/components/ECColor.ts` to accept an optional `themeKey` so canvas colors stay synced with `ThemeManager`.
- Updated `app/lib/core/engine/world/components/ECText.ts` to default `fontFamily` to `"JetBrains Mono", monospace` (`DEFAULT_CANVAS_FONT_FAMILY`).
- Updated `app/lib/core/engine/world/systems/ESRender.ts` to add `FillAndStroke`, DPR scaling, thin `1px` strokes, and optional `showGrid` and `showDebugHud` flags (both kept `true` by default per user request so the grid, camera, and FPS overlays stay visible).
- Updated `app/lib/core/engine/visualizer.ts` (`VArray`): kept `100x100` boxes with `CELL_SPACING = 10`, matched `ECAxisAlignedBoundingBox` using `fromRectangle`, removed hardcoded `#00f`, pulled colors from `ThemeManager`, added muted index labels underneath each slot, fixed `children` cleanup, and highlighted active swapped items using only a thin `1px` accent border and accent value text (no underlines, shadows, thick borders, status text clutter, and vertical lift).
- Added a plain empty-canvas HTML hint in `app/components/feature/visualizer/VisualizerPanel.vue` wired to `hasVisuals` in `app/pages/index.vue`.
- Updated and checked off Phase 1 subsection 3 in `plan.md`. Verified zero new ESLint errors (pre-existing unused `VValue` in `visualizer.ts` remains) and zero new TypeScript errors (only pre-existing `YNativeFunction.ts:6` remains).

## 2026-12-20 — Phase 1 Borderless Layout and Components
- Added local inline SVG icons in `app/components/base/BaseIcon.vue` so every UI icon renders offline with zero CDN fetch. Added minimal `public/favicon.svg` and wired `favicon.svg` and `favicon.ico` under `baseURL` in `nuxt.config.ts`.
- Replaced `PixelButton.vue`, `PixelSplitPane.vue`, and `PixelLoader.vue` with flat minimal components: `app/components/ui/FlatButton.vue`, `app/components/ui/SplitPane.vue` (fixed resize math, `flex-basis`, `onUnmounted` cleanup, mouse and touch support, keyboard `role="separator"` controls, vertical stacking on narrow screens, and vertical split support), and `app/components/ui/LoadingState.vue`.
- Removed unused `PixelDivider.vue`, `PixelPanel.vue`, `BaseCard.vue`, and `app/layouts/divider.vue`.
- Updated `app/components/layout/AppHeader.vue` to a slim flat header (`Algo`, theme toggle, slots for controls and settings) and removed the broken favicon CSS path.
- Updated `app/components/feature/editor/EditorToolbar.vue` with flat Run control and playback, speed, and settings slots.
- Updated `app/components/feature/editor/EditorConsole.vue` to plain `Output` heading, empty hint (`Run code to see output.`), Clear button, and structured `{ text, level, time }` logs rendered safely without `v-html`.
- Updated `app/components/feature/editor/EditorPanel.vue` with resizable vertical split for editor and output, `:focus-within` accent ring, static `EditorView` import, early return on empty code and parse errors, and plain error logging.
- Updated `app/components/feature/visualizer/VisualizerPanel.vue` to remove inset shadow and empty toolbar placeholder, fix `onBeforeUnmount` cleanup, resize smoothly without engine stop and start churn, and emit `initialized`.
- Updated `app/pages/index.vue` to wire `SplitPane`, `LoadingState`, `@initialized`, and `ReturnType<typeof setInterval>`.
- Kept the original ECS canvas UI, grid, camera, and FPS overlays unchanged in `app/lib/core/engine/` per user request, and left Phase 1 subsection 3 unchecked in `plan.md`.
- Checked off Phase 1 subsection 2 in `plan.md`. Verified zero ESLint errors on all changed UI files and zero new TypeScript errors (only pre-existing `YNativeFunction.ts:6` remains).

## 2026-12-20 — Phase 1 Design Tokens and Theme Reset
- Replaced `app/assets/css/theme.css` with minimal light and dark black-and-white tokens, one `--accent` variable, two font variables (`--font-sans` set to `Noto Sans` and `--font-mono` set to `JetBrains Mono`), and short transitions turned off under `prefers-reduced-motion: reduce`. Removed pixel border width, drop shadow, and `--debug-color` variables.
- Set explicit stylesheet load order in `nuxt.config.ts` (`theme.css`, `default.css`, `code.css`), removed `fs.readdirSync`, and deleted empty `app/assets/css/main.css`.
- Replaced `app/assets/css/default.css` to drop the global margin, padding, and border reset, remove `position: absolute; width: 100vw;` on `body`, simplify scrollbars with `scrollbar-width` and `scrollbar-color`, add short color transitions, and respect `prefers-reduced-motion: reduce`.
- Cleaned `app/assets/css/code.css`: fixed the `"JetBrains \Mono"` typo to use `var(--font-mono)`, switched to high-contrast light and dark syntax colors, added `.number` and `.error` token styles, made light-mode whitespace dots visible, changed `.yl-text-layer` to `overflow: auto`, set `opacity: 0` on `.yl-editor-input-detector`, removed unused `--yasl-*` variables, and removed caret blinking.
- Updated `app/lib/core/engine/theme/ThemeManager.ts` to guard `document` and `window` with `typeof`, initialize `currentTheme` safely, detach stale `matchMedia` listeners, and add `subscribe` and `unsubscribe` callbacks.
- Updated `app/lib/core/engine/theme/ThemeStyle.ts` to use neutral black, white, gray, and one accent color for canvas light and dark themes.
- Unified theme state across `app/composables/useThemeManager.ts`, `app/app.vue`, and `app/components/layout/AppHeader.vue`: shared state via `useState`, validated and saved all modes including `ThemeMode.AUTO` inside `try/catch`, removed `$colorMode.value` and forced `AUTO` on load, and fixed toggling from `AUTO` to flip the active theme.
- Checked off Phase 1 subsection 1 in `plan.md`. Verified zero lint errors on touched files with ESLint and zero new TypeScript errors with `tsc` (only the pre-existing `YNativeFunction.ts:6` error remains).

## 2026-12-20 — Detailed Roadmap and Agent Rules
- Added `plan.md` at the repo root listing verified bugs across YASL, ECS, Editor, UI, security, config, and docs, plus a phased checkbox roadmap starting with minimal black and white UI first, the two-font rule (one monospace font for the IDE, one other font for the rest of the UI), and keeping line spacing and character spacing untouched.
- Updated `AGENTS.md` to enforce checking off `plan.md` boxes, asking approval before adding large features to `plan.md`, asking how to design features outside ECS, YASL, and Editor, minimal borderless UI rules, the two-font rule, untouched line and character spacing, and plain-English writing rules.

## 2026-12-20 — Agent Access & Project History Documentation
- Added `AGENTS.md` at the repository root as a compact codebase map, architecture/runtime guide, and workflow rulebook (including the requirement to output a commit message covering overall working-tree changes, even for files not edited by the agent).
- Added `history.md` summarizing project evolution from initial prototype through the current Nuxt 4 / ECS / YASL / MVP editor implementation.

## 2026-04 to 2026-05 — Editor Polish, Indentation & Word Deletion
- **`4d7e58a` (2026-05-17)**: Added word deletion (`Ctrl+Backspace` / `Ctrl+Delete`) across `KeybindingService.ts`, `EditorPresenter.ts`, `EditorView.ts`, and `code.css`.
- **`79b2075` (2026-04-23)**: Fixed rendering bug in the IDE while typing (`EditorPresenter.ts`, `EditorView.ts`).
- **`95244b6`, `799496d` (2026-04-07)**: Added `EOpIndent.ts`, `EOpOutdent.ts`, selection helpers in `EditorSelection.ts`, and presenter/keybinding fixes.

## 2026-02 to 2026-03 — Pixel UI Overhaul, Offset-Based Editor & Selection/Navigation
- **`aca06d1`, `e149f73` (2026-03-07)**: Merged PR #1 (`frontend/fix/ui`) overhauling the frontend UI and updated `readme.md` screenshot.
- **`44265ef`, `53684a8`, `e82fb1e` (2026-03-06 – 2026-03-07)**: Added selection mode, selection-aware delete/backspace/caret movement, and word skipping (`Ctrl+ArrowLeft/Right`, `Ctrl+Shift+ArrowLeft/Right`).
- **`1ae9a5f` (2026-03-06)**: Added line number gutter and fixed caret positioning bugs.
- **`1d48214`, `5569991`, `fea1e4c`, `6220636` (2026-03-05 – 2026-03-06)**: Integrated `ThemeManager` with engine/UI, switched UI to the pixel-art theme (`PixelButton`, `PixelSplitPane`, `PixelLoader`, `AppHeader`, `AppLayout`, `VisualizerPanel`, `EditorPanel`, `EditorToolbar`, `EditorConsole`), added canvas grid rendering and pivot scaling, and resolved ESLint warnings.
- **`e3bd517`, `900575b`, `241d508` (2026-03-05)**: Switched the custom editor to character-offset-based editing (`DocumentModel`, `EditorLineTable`) and cleaned up ECS engine imports.
- **`990d7a9`, `6b7a44b` (2026-02-25)**: Fixed imports and revised `readme.md`.

## 2026-01 — YASL Restructure, MVP Editor Rewrite & End-to-End Trace Connection
- **`f14edc9` (2026-01-30)**: Restructured YASL directories, file names, and class names (`YAst`, `YNode`, `YLexer`, `YParser`, `TracerVisitor`, `YArrayNativeMethods`, etc.).
- **`0455ea4`, `f9c319c`, `25c7b99`, `ab6c0aa`, `da5fbf9` (2026-01-25)**: Added YASL stdout output and code execution, converted to resizable split/overlay layout, and connected YASL tracer output to the ECS `Visualizer` (`addArray`, `swapArrayElements`).
- **`8c9e8ba` – `a72e405` (2026-01-10 – 2026-01-24)**: Rewrote the custom IDE using the MVP pattern (`EditorModel`, `DocumentModel`, `EditorPresenter`, `EditorView`), added `FontService`, `KeybindingService`/`Keymap`, syntax highlighting via `YLexer`, caret movement, and multiline editing.
- **`039db05` – `82a8459` (2026-01-06 – 2026-01-09)**: Introduced the `Visitor` pattern and `TracerVisitor`, added `LineMap.ts`, fixed array statement storage, and wired native array method calls to tracers.
- **`36c991e`, `80b92a3`, `d0b3bf4` (2026-01-01)**: Implemented lvalue/rvalue evaluation, native array methods, and the run/play trigger.

## 2025-11 to 2025-12 — Nuxt 4 / Vue 3 Migration & ECS Engine Rewrite
- **`1b3bcaa`, `8dc2234`, `0d5f0ef`, `17bcd8f` (2025-12-01 – 2025-12-07)**: Ported the application to Vue 3 / Nuxt 4 static generation and configured GitHub Pages deployment (`.github/workflows/nuxtjs.yml`).
- **`18b2fbd` (2025-12-17)**: Updated theme styling.
- **`76867fa` – `0ffae6d`, `c4d29fe` (2025-12-26 – 2025-12-29)**: Built a new `SparseSet`-backed ECS (`World`, `Entity`, components, resources, `ESRender`, `ESStackLayout`, `ESMoveTo`, `ESKinematics`, `ESTransition`, `ESCamera`) enabling animated horizontal/vertical array rendering and swaps (also documented in `devlog.md`).
- **`b42a062`, `27950db` (2025-12-31)**: Added array support in YASL AST/parser and initial tracer definitions.

## 2025-05 to 2025-08 — Initial Graph Visualizer, QuadTree & Early YASL/IDE Prototypes
- **`678cabb` – `3fd9b1b` (2025-05-07)**: Initial Canvas scene, DFS visualization, and node dragging.
- **`9ab1bf6` – `8fa1587` (2025-05-26 – 2025-07-11)**: Force-directed graph simulation, color easing, `ThemeManager`, `QuadTree` spatial indexing, responsive layout, TypeScript migration (`f47d721`), panning/zooming, and viewport culling.
- **`0aea3e2` – `c9ae7f0` (2025-07-17 – 2025-08-24)**: Initial YASL grammar/lexer/parser/interpreter, basic syntax highlighting, early selection/copy/indentation IDE prototype, and Piece Table exploration.
