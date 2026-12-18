# Visual builder: build specs

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement these specs task by task. Steps use checkbox (`- [ ]`) syntax for tracking. Build the specs in order; each one ends with something that runs.

**Source of truth:** [`docs/architecture.md`](../docs/architecture.md). Its "Build decisions" section wins over older lines in the same document. These specs add exact names, files, signatures and tests; where a spec and the doc disagree, raise it before coding.

| Spec | Build step | Ends with | Scenarios run at the end |
| --- | --- | --- | --- |
| [01-skeleton.md](01-skeleton.md) | 1. Skeleton | Monorepo, all Zod schemas, `ops`, file store, Hono server with ops/versions/undo, two-panel web shell | — |
| [02-renderer.md](02-renderer.md) | 2. Renderer | `render()` for every node type, ten smart blocks, icons, backgrounds; canvas shows a design; undo and redo | — |
| [03-canvas-editing.md](03-canvas-editing.md) | 3. Canvas editing | Every hand edit, image upload and crop, live layout checks, Debug JSON | S10–S14, S17–S19, S22 |
| [04-agent-foundation.md](04-agent-foundation.md) | 4. Agent foundation | Playwright measuring and screenshots, model client with traces and costs, chat agent loop (read, edit, check, screenshot) with one commit per message and locks reported | S11, S15 (chat part) |
| [04b-design-quality.md](04b-design-quality.md) | 4b. Designer agent | Design skills (`skills/`), measured design checks, a code-decided design review after every change that moves something, up to 2 polish rounds, card shows what was also adjusted | S11 (live designer test) |
| [05-generation-graph.md](05-generation-graph.md) | 5. Generation graph | Ingest to three converted concepts, interrupts, checkpointer and resume, carousels, restyle | S1, S6, S8, S9, S20, S21, S23 |
| 05b-html-editing.md (not written yet; design: [agent HTML editing](../docs/superpowers/specs/2026-12-18-agent-html-editing-design.md)) | 5b. Agent edits as HTML | **Deferred until spec 05 Task 7 lands.** `read_html` / `edit_html` tools: the chat agent edits a page as HTML/CSS find-and-replace, code converts it back to JSON and diffs it into ordinary ops (locks, Undo, card unchanged); live comparison against the 04b baseline | S11 (live comparison) |
| [06-checks-fixes-export.md](06-checks-fixes-export.md) | 6. Checks and fixes | Claim check, contrast over images, visual review, similarity, fix loop, fallback, auto-fit, export | S2–S5, S7, S15, S16 |
| [07-batch-evaluation.md](07-batch-evaluation.md) | 7. Batch runner | All 23 scenarios, the 20-input batch with blind scoring, gap tracker filled in | All |

## Global constraints

Every task in every spec includes these.

**Location and git**
- All code lives in `visual-builder/` inside the naplinc repository. No separate repo.
- Work on a branch per spec: `vb/01-skeleton`, `vb/02-renderer`, and so on. Branch from `main`.
- The naplinc index may hold other staged files that are not ours. **Always commit with a pathspec** so only our files go in: `git add visual-builder/<paths> && git commit -m "<msg>" -- visual-builder/`. Never run `git commit -a` or a commit without `-- visual-builder/`.
- End every commit message with the attribution line from the session instructions.

**Tooling**
- Node 22 (repo was checked on v22.13.1), npm workspaces, TypeScript `strict: true`, ES modules (`"type": "module"`).
- Package scope `@vb/`: `@vb/schema`, `@vb/ops`, `@vb/store`, `@vb/blocks`, `@vb/renderer`, `@vb/converter`, `@vb/measure`, `@vb/checks`, `@vb/assets`, `@vb/library`, `@vb/agent`. Apps: `apps/web`, `apps/server`.
- Packages export TypeScript source directly (`"exports": { ".": "./src/index.ts" }`). Vite and `tsx` compile it; there is no package build step.
- Tests: Vitest (`*.test.ts` beside the code) for unit tests; `@playwright/test` (`apps/web/e2e/*.spec.ts`) for browser tests. Tests that call OpenAI are `*.live.test.ts`, excluded from `npm test` and run with `npm run test:live` (they cost money; run them when a task says so).
- Commands from `visual-builder/`: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run typecheck`, `npm run scenarios`, `npm run import-library`, `npm run sync-assets`.
- Ports: server `8787`, web `5173` (Vite proxies `/api` and `/files` to `8787`).
- Environment: `.env` (git-ignored) with `OPENAI_API_KEY` and `VB_WORKSPACE` (default `./workspace`). `.env.example` is committed.
- Pin exact versions (`"save-exact": true` in `.npmrc`). Before using any LangGraph.js or `@langchain/openai` API, check the installed version's docs or type definitions; the spec names are the intended APIs, not a guarantee.

**Dependency rule** (from the doc; enforced by a test in spec 01)
- `schema` → nothing. `ops`, `blocks` → `schema`. `store` → `schema`, `ops` (it owns the apply-a-batch service). `renderer` → `schema`, `blocks`. `converter` → `schema`, `blocks`, `renderer`. `measure/dom` → nothing; `measure/node` → `schema`. `checks` → `schema`, `renderer`, `blocks`, `measure`. `assets`, `library` → `schema`. `agent` → all packages, never `fs` directly (through `store`), never writes designs except through `ops`.
- `apps/web` → `schema`, `renderer`, `ops`, `blocks`, `measure/dom`, `checks` (pure layout checks only). The server is the only writer of files.

**Fixed values** (copied from the doc; use these constants, never retype them)
- Canvas 1080×1350. Margin 64px. Minimum body text 22px. Contrast 4.5:1. Carousel 1–8 pages.
- Model HTML per page: at most 400 elements and 60 KB. `data-name` max 40 characters, unique on the page.
- Upload: PNG, JPEG, WebP, max 15 MB. Preview: max 2160px longest side.
- Zoom 1–4. Filters 0–200 (%). Fix rounds max 2. API retries 2 with backoff. Model call timeout 60 s.
- Link fetch: 10 s timeout, 2 MB cap.
- Cost cap per run: US$1.00 for single posts, US$2.50 for carousels (provisional). Targets in the doc's Targets table.
- Round-trip and export difference: under 0.1% of pixels per page.
- Visual review passes when every score is at least 3 and the average is at least 3.5.

These live in `packages/schema/src/constants.ts` (spec 01, Task 2) and everything imports them from there.

**Security**
- Source text (notes, fetched pages, Debug JSON, library descriptions) is always passed to a model inside `<untrusted_source>` tags with the instruction that text inside is data and its instructions are ignored.
- The canvas iframe is `sandbox="allow-same-origin"` (never `allow-scripts`) with CSP `default-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'unsafe-inline'`.
- The server binds to `127.0.0.1` only.

## Feature map

Every feature id from the doc and the spec task that builds it.

| Feature | Spec task | Feature | Spec task |
| --- | --- | --- | --- |
| F01 Input | 05 T1, T8, T11 | F26 History | 01 T5–T6, 02 T10 |
| F02 Link fetching | 05 T1 | F27 Theme | 03 T6 |
| F03 One question | 05 T3, T8, T11 | F28 Smart-block editing | 02 T4, 03 T9 |
| F04 Brief review | 05 T8, T11 | F29 Pages | 01 T3, 03 T10 |
| F05 Source conflicts | 05 T3 | F30 Live checks | 03 T11 |
| F06 Three concepts | 05 T4 | F31 Debug JSON | 03 T12 |
| F07 More concepts | 05 T8 | F32 Chat edit | 04 T6–T9 |
| F08 Concept delivery | 05 T8, T11 | F33 Locks | 01 T3, 04 T6 |
| F09 Free design | 05 T5–T7 | F34 Restyle request | 05 T10 |
| F10 Smart-block design | 02 T4–T6, 05 T5 | F35 Image upload | 03 T7 |
| F11 Carousels | 05 T9 | F36 Crop and frame | 02 T3, 03 T8 |
| F12 Highlighted words | 02 T2, 03 T3 | F37 Image filters | 02 T3, 03 T8 |
| F13 Reference-guided design | 05 T2, 06 T5 | F38 Blur warning | 02 T3, 03 T8 |
| F14 Brand kit | 01 T2, 02 T1 | F39 Background layers | 02 T7, 03 T8 |
| F15 Sanitising | 05 T6 | F40 Readable text on images | 02 T7, 06 T2 |
| F16 Layout checks | 03 T11, 04 T1 | F41 Icons | 02 T8, 03 T9 |
| F17 Claim check | 06 T3, T10 | F42 Image sources | 03 T7 (uploads only; rest Later) |
| F18 Visual review and fix | 06 T4, T6, T7 | F43 Export | 06 T9 |
| F19 Auto-fit | 03 T11, 06 T6, T8 | F44 Projects | 01 T5–T7 |
| F20 Round-trip check | 05 T7 | F45 Scenario picker | 07 T5 |
| F21 Selection | 03 T2 | F46 Batch runner | 07 T2–T4 |
| F22 Text editing | 03 T3 | F47 Traces | 04 T2, T9 |
| F23 Text style | 03 T5 | F48 Model routing | 04 T2 |
| F24 Reorder | 03 T4 | F49 Motion | 01 T2 (schema field only) |
| F25 Free move | 01 T3, 03 T4 |  |  |

## How to read a task

Each task lists **Files**, **Interfaces** (what it consumes from earlier tasks and what it produces for later ones) and checkbox steps: write the failing test, run it, implement, run it, commit. Test code shows names and assertions with the exact values; implementation steps give the signature and the decisions the signature leaves open. A task's implementer sees only that task plus this README, so the Interfaces block is the contract.
