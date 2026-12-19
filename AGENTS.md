# AGENTS.md

Guide for coding agents working in Algorithm Visualizer.

## Overview

Single-page Nuxt 4, Vue 3, and TypeScript app (`ssr: false`, static build for GitHub Pages at `baseURL: '/algo/'`). It connects four parts:

1. **YASL** (`app/lib/core/yasl/`): Custom scripting language with lexer, parser, AST, type checker, tree-walking tracer, and native array methods.
2. **ECS Engine** (`app/lib/core/engine/`): `SparseSet`-backed entity, component, and system runner drawing onto HTML5 `<canvas>`.
3. **Custom Editor** (`app/lib/core/editor/`): Offset-based MVP editor with syntax highlighting, line gutter, selection, word moves, indent, outdent, and undo and redo operations.
4. **Studio UI** (`app/components/`, `app/assets/css/`): Split screen pairing the canvas on the left with the code editor and output panel on the right.

## Commands

- `npm run dev` — Start local Nuxt server.
- `npm run build` — Build the app.
- `npm run generate` — Export static files (`nitro: { preset: 'static' }`, used in `.github/workflows/nuxtjs.yml`).
- `npm run preview` — Preview built output.
- `npx eslint .` — Check lint rules (`eslint.config.mjs` extends `./.nuxt/eslint.config.mjs`).
- `npx tsc -p .nuxt/tsconfig.app.json --noEmit` — Check TypeScript in app code.

Run `npm run postinstall` (`nuxt prepare`) if `.nuxt/` is missing. `@nuxt/test-utils` is installed, though no test runner scripts exist yet (tracked in `plan.md`).

## Codebase Map

### Shell and UI (`app/`)
- `app/app.vue` — Root wrapper that sets up theme mode and renders `AppLayout`, `AppHeader`, and `<NuxtPage />`.
- `app/pages/index.vue` — Main studio page wiring `VisualizerPanel`, `EditorPanel`, and trace playback on a 1000ms timer.
- `app/composables/useThemeManager.ts` — Wrapper around `ThemeManager` saving choices in `localStorage`.
- `app/composables/useVisualizerEngine.ts` — Empty file reserved for playback control.
- `app/components/layout/` — `AppLayout.vue` and `AppHeader.vue`.
- `app/components/feature/visualizer/VisualizerPanel.vue` — Owns `<canvas>`, `Engine`, `World`, `ResizeObserver`, and DPR sizing.
- `app/components/feature/editor/` — `EditorPanel.vue`, `EditorToolbar.vue`, `EditorConsole.vue`.
- `app/components/ui/` — Shared UI parts (`PixelButton.vue`, `PixelDivider.vue`, `PixelLoader.vue`, `PixelPanel.vue`, `PixelSplitPane.vue`), planned to be replaced with minimal flat parts.
- `app/components/base/` — Base wrappers (`BaseButton.vue`, `BaseCard.vue`, `BaseIcon.vue`).
- `app/assets/css/` — `theme.css`, `code.css`, `main.css`, `default.css`.

### YASL (`app/lib/core/yasl/` and `app/lib/core/LineMap.ts`)
- `app/lib/core/yasl/index.ts` — Public exports for lexer, parser, AST, tokens, wrapper, errors, helpers, checker, and factory.
- `app/lib/core/yasl/language.md` — Grammar and operator precedence notes.
- `app/lib/core/yasl/parser/` — `YLexer.ts`, `YParser.ts`, `YParserError.ts`, `YHelpers.ts`, `BinarySearch.ts`.
- `app/lib/core/yasl/YAst.ts`, `YNode.ts`, `YNodeFactory.ts`, `YToken.ts`, `YTypeChecker.ts` — Nodes, tokens, and checks.
- `app/lib/core/yasl/environment/` — `environment.ts` (`YEnvironment`), `YMemPointer.ts`, `YNativeValuePointer.ts`.
- `app/lib/core/yasl/natives/` — `YArrayObj.ts`, `YNativeValueWrapper.ts`, `YNativeFunction.ts`, `YNativeMethod.ts`, `YNativeMethodRegistry.ts`, `methods/YArrayNativeMethods.ts`.
- `app/lib/core/yasl/visitors/` — `Visitor.ts`, `TracerVisitor.ts`, `YRuntimeValue.ts`, `YError.ts`, `YStdIO.ts`.
- `app/lib/core/yasl/tracer/` — `YTracers.ts`, `YTraceList.ts`, `YRuntimeError.ts`.
- `app/lib/core/LineMap.ts` — Offset-to-line mapping with binary search.

### ECS Engine (`app/lib/core/engine/`)
- `app/lib/core/engine/index.ts` — Re-exports `visualizer`, `World`, `graph`, `ThemeStyle`, and `Engine`.
- `app/lib/core/engine/Engine.ts` — `requestAnimationFrame` loop calling `world.update(dt_ms)`.
- `app/lib/core/engine/visualizer.ts` — `Visualizer` bridge (`setScene`, `addArray`, `swapArrayElements`, `resetScene`) creating `VArray` and `VValue` entities.
- `app/lib/core/engine/world/` — `World.ts`, `Entity.ts`, `SparseSet.ts`, `tags/Tags.ts`.
  - `components/` — `ECPosition`, `ECVelocity`, `ECDrawable`, `ECColor`, `ECText`, `ECStackLayout`, `ECGroupMember`, `ECLayoutGroup`, `ECMoveTo`, `ECTransition`, `ECDraggable`, `ECAxisAlignedBoundingBox`.
  - `resources/` — `ERCamera`, `ERMouse`, `EntityResource`.
  - `systems/` — `ESRender`, `KinematicsSystem`, `TransitionSystem`, `ESStackLayout`, `ESMoveTo`, `ESCamera`.
- `app/lib/core/engine/theme/` — `ThemeManager.ts`, `ThemeStyle.ts`.
- `app/lib/core/engine/utils/` — `Vector2D`, `Size`, `AABB`, `QuadTree`, `Color`, `Easing`, `Lerp`, `MathUtils`.
- `app/lib/core/engine/graph.ts` — Sample `Graph` data (`GraphBuilder.ts` is commented out).

### Custom Editor (`app/lib/core/editor/`)
Uses **MVP** with **character offsets**:
- `model/` — `DocumentModel.ts`, `EditorLineTable.ts`, `EditorModel.ts`, `EditorSelection.ts`, `EditorPosition.ts`.
- `operations/` — `OperationDispatcher.ts`, `EditorOperation.ts`, `EOpInsertText.ts`, `EOpDeleteText.ts`, `EOpIndent.ts`, `EOpOutdent.ts`.
- `presenter/` — `EditorPresenter.ts`.
- `services/` — `FontService.ts`, `events/keys/KeybindingService.ts`, `events/keys/Keymap.ts`.
- `view/` — `EditorView.ts` (and empty `ReplView.ts`).

## Execution Flow

1. `VisualizerPanel.vue` builds `Engine` and `World`, starts the frame loop, and passes `world` and `ctx` to `Visualizer.setScene(world, ctx)`.
2. `EditorPanel.vue` creates `EditorView`, which currently creates `EditorPresenter` and `EditorModel(DocumentModel)`.
3. Clicking Run runs `YLexer` -> `YParser` -> `TracerVisitor` to collect `YTracer[]` and output lines.
4. `app/pages/index.vue` resets the scene and replays each trace every 1000ms through `traceReceiver` into `Visualizer`.

## Required Rules

### Track Tasks in `plan.md`
- Read `plan.md` before starting work on planned tasks.
- Whenever you complete and verify a checkbox item in `plan.md`, update that box from `- [ ]` to `- [x]` in the same session.
- Never check a box unless the code and tests prove it is done.

### Big Features Need Approval First
- If a requested feature is large, do not jump straight into coding.
- Write a short plain-English summary of the planned steps first.
- Ask the user if those steps look right.
- After the user approves, add those steps as `- [ ]` checkboxes inside `plan.md`, then start building them.

### Design Decisions and Boundaries
- Features inside **ECS**, **YASL**, and **Editor** must follow the existing pattern for that area (components and systems in ECS; lexer, parser, AST, and visitor inside YASL; model, operations, presenter, and view in Editor).
- Features outside **ECS**, **YASL**, and **Editor** (for example settings, themes, playback controllers, layout chrome, storage, and cross-compile export UI) must be paused until you ask the user how to design them and get an answer.

### Clean Modular Code
- Top priority is clean, small, readable code.
- Give each file and function one clear job.
- Split growing code into small focused modules instead of dumping everything into Vue pages and large classes.
- Mutate editor text through `EditorModel` and `OperationDispatcher` using character offsets.
- Guard browser-only APIs with `import.meta.client` and `typeof` checks for `ssr: false` and standalone unit tests.

### Minimal UI Style
- Keep every screen minimal: plain black and white with one accent color.
- No borders, no drop shadows, no glows, no blinking animations, and no techy clutter.
- Use just two simple fonts: one monospace font for the IDE and one other font for the rest of the UI.
- Do not change line spacing (`line-height`) and character spacing (`letter-spacing`) anywhere unless the user asks for it directly.
- On the `<canvas>`, render only the minimum marks needed for eyes to tell items apart: contrast, size, space, motion, and short labels.

### Writing Style
- Write docs, comments, plans, and replies in plain, direct English that even a kid can understand.
- Avoid the standalone word `or` in prose.
- Avoid slash characters inside prose (keep slashes strictly for file paths and code tokens inside backticks).
- Avoid buzzwords and fluffy jargon.
- Never repeat a section heading as the first word right beneath that heading.

### Keep `history.md` Updated
- After finishing any feature, fix, cleanup, doc edit, and config change, append a dated entry in `history.md` listing only verified changes and touched paths.

## Final Output Rule

At the end of every task that changes the working tree:
1. Run `git status` and `git diff` (check untracked files too). Inspect every change across the whole repo, including edits made outside your own work.
2. Output a **Suggested Commit Message (Overall Changes)** covering every modified, added, and deleted file in the working tree.
3. Use a short Conventional Commits subject line followed by plain bullet points describing all changes together.
