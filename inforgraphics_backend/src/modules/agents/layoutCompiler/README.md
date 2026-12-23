# Agent 2 — Layout Compiler

Compiles **Strategist Handoff** → **LayoutDocument** for the frontend `compileLayoutDocument()` pipeline.

## Default: LLM stepwise (one part per episode)

The orchestrator builds layout **part by part** (nested sections first, then top-level sections). Each part is one ReAct agent run with a narrow tool set. The server merges and validates after every `submit_part_layout`.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/layout-compiler/run` | Blocking stepwise LLM compile |
| `POST` | `/api/layout-compiler/run/stream` | **SSE**: scaffold → parts → `layout_complete` |
| `POST` | `/api/layout-compiler/compile` | Deterministic one-shot (no LLM, tests only) |

**Body:** `{ "handoff": { ... } }` — use `fixtures/postman-layout-compiler-compile.json`.

**Cancel:** disconnect client — aborts between parts.

## Part tools (per episode)

- `get_part_brief` — required first call; active part spec + handoff slice
- Icons pre-resolved once per run (in task message; `resolve_handoff_icons` is idempotent)
- `submit_part_layout` — `partId` is a `z.literal` for the active episode; wrong ids like `hero-stats` vs `nested:hero-stats` are normalized when unambiguous
- `get_layout_schema_rules` / `get_pattern_template` — optional
- `submit_part_layout` — merge one section node + validate full document
- `validate_layout_document` — optional check before submit

## SSE event types

- `run_started` — `mode: "llm_stepwise"`
- `layout_scaffold` — empty root, planned unit count
- `unit_started` — card / nested / section hints
- `section_patch` — partial `layoutDocument` + validation
- `assistant_delta` / `tool_call_*` — per-part agent stream
- `layout_complete` — final document
- `run_finished`

## Fallback

If a part fails after retries, that part is built deterministically (`compileHandoffToLayout` helpers) and the run continues. `usedFallback: true` and `fallbackPartIds` are returned on `/run`.

## Icons

Icons come from `handoff.blocks[].iconSemantic` and `iconCollectionLock.prefix`. Call `resolve_handoff_icons` once per part; do not search unless a name is missing.
