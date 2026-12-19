# AGENTS.md — Algorithm Visualizer (`ALGO YASL Studio`)

Guidance and quick reference for AI coding agents working in this repository.

## Project Overview

**Algorithm Visualizer** is a Nuxt 4 / Vue 3 / TypeScript single-page application (`ssr: false`, static export for GitHub Pages at `baseURL: '/algo/'`) that combines:
1. **YASL** (`app/lib/core/yasl/`): A custom scripting language with lexer, parser, AST, type checker, tree-walking tracer/interpreter, and native array methods.
2. **ECS Canvas Engine & Visualizer** (`app/lib/core/engine/`): A `SparseSet`-backed Entity Component System rendering onto an HTML5 `<canvas>` with camera, kinematics, transition, and layout systems.
3. **Custom MVP Code Editor** (`app/lib/core/editor/`): A character-offset-based custom code editor with syntax highlighting, line gutter, selection, word navigation/deletion, indent/outdent, and undo/redo operations.
4. **Pixel-Art Studio UI** (`app/components/`, `app/assets/css/`): Split-pane workspace pairing the visualizer canvas on the left with the editor and output terminal on the right.

## Common Commands

- `npm run dev` — Start Nuxt dev server
- `npm run build` — Build Nuxt application
- `npm run generate` — Generate static site (`nitro: { preset: 'static' }`, used in `.github/workflows/nuxtjs.yml`)
- `npm run preview` — Preview built output
- `npx eslint .` — Run ESLint (`eslint.config.mjs` wraps `./.nuxt/eslint.config.mjs`)

> Note: `@nuxt/test-utils` is listed in `package.json`, and `npm run postinstall` runs `nuxt prepare` (required if `.nuxt/` is missing).

## Codebase Map

### App Shell, Pages & UI (`app/`)
- `app/app.vue` — Root app wrapper; initializes `useThemeManager()` (`ThemeMode.AUTO`) and renders `AppLayout` + `AppHeader` + `<NuxtPage />`.
- `app/pages/index.vue` — Main studio page; wires `VisualizerPanel` + `EditorPanel` inside `PixelSplitPane`, maps `YTracer` events (`DECLARE_VARIABLE`, `ARRAY_SWAP`) to `Visualizer` calls on a 1000ms interval.
- `app/composables/useThemeManager.ts` — Reactive wrapper around `ThemeManager` with `localStorage` persistence.
- `app/composables/useVisualizerEngine.ts` — Currently empty placeholder.
- `app/components/layout/` — `AppLayout.vue`, `AppHeader.vue` (brand + light/dark theme toggle).
- `app/components/feature/visualizer/VisualizerPanel.vue` — Owns `<canvas>`, `Engine`, `World`, `ResizeObserver`, and DPR scaling.
- `app/components/feature/editor/` — `EditorPanel.vue` (mounts `EditorView`, compiles & runs YASL via `YLexer` -> `YParser` -> `TracerVisitor`), `EditorToolbar.vue`, `EditorConsole.vue`.
- `app/components/ui/` — Pixel UI primitives (`PixelButton.vue`, `PixelDivider.vue`, `PixelLoader.vue`, `PixelPanel.vue`, `PixelSplitPane.vue`).
- `app/components/base/` — Base UI wrappers (`BaseButton.vue`, `BaseCard.vue`, `BaseIcon.vue`).
- `app/assets/css/` — `theme.css` (pixel CSS tokens, `0px` radii/transitions, light/dark themes), `code.css` (editor/syntax styles), `main.css`, `default.css`.

### YASL Scripting Language (`app/lib/core/yasl/` & `app/lib/core/LineMap.ts`)
- `app/lib/core/yasl/index.ts` — Public exports (`YLexer`, `YParser`, `YAst`, `YToken`, `YNativeValueWrapper`, `YParserError`, `YHelpers`, `YTypeChecker`, `YNodeFactory`).
- `app/lib/core/yasl/language.md` — PEG grammar and operator precedence reference.
- `app/lib/core/yasl/parser/` — `YLexer.ts`, `YParser.ts`, `YParserError.ts`, `YHelpers.ts`, `BinarySearch.ts`.
- `app/lib/core/yasl/YAst.ts`, `YNode.ts`, `YNodeFactory.ts`, `YToken.ts`, `YTypeChecker.ts` — AST nodes, tokens, and static checks.
- `app/lib/core/yasl/environment/` — `environment.ts` (`YEnvironment`), `YMemPointer.ts`, `YNativeValuePointer.ts`.
- `app/lib/core/yasl/natives/` — `YArrayObj.ts`, `YNativeValueWrapper.ts`, `YNativeFunction.ts`, `YNativeMethod.ts`, `YNativeMethodRegistry.ts`, `methods/YArrayNativeMethods.ts` (`swap`, `length`).
- `app/lib/core/yasl/visitors/` — `Visitor.ts`, `TracerVisitor.ts` (executes AST and emits traces + stdout), `YRuntimeValue.ts`, `YError.ts`, `YStdIO.ts`.
- `app/lib/core/yasl/tracer/` — `YTracers.ts` (`TracerType` enum & trace interfaces), `YTraceList.ts`, `YRuntimeError.ts`.
- `app/lib/core/LineMap.ts` — Binary-search offset-to-line/column mapping used by lexer, parser, and tracer.

### ECS Engine & Visualizer (`app/lib/core/engine/`)
- `app/lib/core/engine/index.ts` — Re-exports `visualizer`, `World`, `graph`, `ThemeStyle`, `Engine`.
- `app/lib/core/engine/Engine.ts` — `requestAnimationFrame` loop calling `world.update(dt_ms)`.
- `app/lib/core/engine/visualizer.ts` — `Visualizer` bridge (`setScene`, `addArray`, `swapArrayElements`, `resetScene`) managing `VArray` / `VValue` entities in `World`.
- `app/lib/core/engine/world/` — `World.ts`, `Entity.ts`, `SparseSet.ts`, `tags/Tags.ts`.
  - `components/` — `ECPosition`, `ECVelocity`, `ECDrawable` (`ECRectangle`), `ECColor` (`ECBorderColor`), `ECText`, `ECStackLayout`, `ECGroupMember`, `ECLayoutGroup`, `ECMoveTo`, `ECTransition`, `ECDraggable`, `ECAxisAlignedBoundingBox`.
  - `resources/` — `ERCamera`, `ERMouse`, `EntityResource`.
  - `systems/` — `ESRender`, `KinematicsSystem` (`ESKinematics`), `TransitionSystem` (`ESTransition`), `ESStackLayout`, `ESMoveTo`, `ESCamera`.
- `app/lib/core/engine/theme/` — `ThemeManager.ts`, `ThemeStyle.ts` (`DefaultLightTheme`, `DefaultDarkTheme`).
- `app/lib/core/engine/utils/` — `Vector2D`, `Size`, `AABB`, `QuadTree`, `Color`, `Easing`, `Lerp`, `MathUtils`.
- `app/lib/core/engine/graph.ts` — Sample `Graph` definitions (`GraphBuilder.ts` is currently commented out).

### Custom Code Editor (`app/lib/core/editor/`)
Follows an **MVP** architecture using **character offsets** (not row/column mutation):
- `model/` — `DocumentModel.ts`, `EditorLineTable.ts`, `EditorModel.ts`, `EditorSelection.ts`, `EditorPosition.ts`.
- `operations/` — `OperationDispatcher.ts` (undo/redo stacks), `EditorOperation.ts`, `EOpInsertText.ts`, `EOpDeleteText.ts`, `EOpIndent.ts`, `EOpOutdent.ts`.
- `presenter/` — `EditorPresenter.ts` (mouse/selection, caret movement, word skip/delete, `EditorIntent` dispatch).
- `services/` — `FontService.ts` (monospace metrics), `events/keys/KeybindingService.ts`, `events/keys/Keymap.ts`.
- `view/` — `EditorView.ts` (DOM text layer tokenized via `YLexer`, line gutter, caret, selection overlay, hidden input detector). `ReplView.ts` is currently empty.

## End-to-End Execution Flow

1. `VisualizerPanel.vue` creates `Engine` + `World`, starts the RAF loop, and calls `onInitialized(world, ctx)` -> `Visualizer.setScene(world, ctx)` registers systems (`ESRender`, `KinematicsSystem`, `TransitionSystem`, `ESStackLayout`, `ESMoveTo`, `ESCamera`) and resources (`ERCamera`, `ERMouse`).
2. `EditorPanel.vue` instantiates `EditorView(editorEl)` -> `EditorPresenter` -> `EditorModel(DocumentModel)`.
3. Clicking **Run Code** in `EditorToolbar.vue` calls `EditorPanel.vue:runCode()`, which runs `YLexer` -> `YParser` -> `TracerVisitor` to collect `YTracer[]` and terminal logs.
4. `index.vue:onRun(traces)` resets the scene and replays each trace every 1000ms through `traceReceiver(trace)` into `Visualizer.addArray(...)` / `Visualizer.swapArrayElements(...)`.

## Conventions & Notes

- **Static SPA constraints**: Keep `ssr: false` compatibility in mind; guard DOM/browser APIs with `import.meta.client` where needed (see `VisualizerPanel.vue`, `useThemeManager.ts`).
- **UI styling**: Follow the pixel-art design tokens in `app/assets/css/theme.css` (sharp `0px` corners, CSS custom properties for light/dark themes).
- **Editor edits**: Mutate document text via `EditorModel` / `OperationDispatcher` (`EditorOperation` subclasses) using character offsets so `EditorLineTable` and undo/redo stay consistent.
- **Keep `history.md` up to date**: Whenever you implement a feature, fix, refactor, or tooling/docs update, append/update an entry in `history.md` with the date, concise summary, and touched areas (based strictly on observed changes).

## Mandatory Final Output: Overall Commit Message

At the end of **every** task that modifies the workspace (or whenever concluding a coding session with uncommitted changes), you **MUST**:
1. Inspect the **entire** repository state using `git status` and `git diff` (including untracked files) — **not** only the files you personally edited.
2. Output a **Suggested Commit Message (Overall Changes)** covering **all** changes that would be committed if every modified, added, and deleted file in the working tree were staged and committed together — explicitly including changes made by the user or other tools/agents outside your own edits.
3. Format it clearly (e.g., a concise Conventional Commits subject line plus bullet points summarizing the overall changes across the repo).
