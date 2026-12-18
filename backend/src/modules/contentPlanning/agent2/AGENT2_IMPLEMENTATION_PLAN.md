# Agent2 — Simple content-planning agent (implementation plan)

## Scope

- **Existing planner** (`contentPlanning.agents.ts`, `contentPlanning.knowledgeTools.ts`, etc.) stays **unchanged**.
- **Agent2** is a **parallel, simpler** runtime under `contentPlanning/agent2/`: fewer tools, one implementation file per tool, explicit contracts.
- This document defines **mandatory tools only** for v1. Everything else is out of scope until Agent2 proves stable.

## Design principles (v1)

1. **Metadata-first planner input** — no raw corpus in the initial LLM payload; all knowledge via tools.
2. **One tool = one file** — `*.tool.ts` (or `*.ts` under `tools/`) containing the DynamicTool factory + pure helpers for that tool only.
3. **Narrow surface** — fewer tools beats many overlapping ones; combine behavior inside a tool only when it stays one logical capability (e.g. bounded read with cursor).
4. **Single finalize path** — one tool produces the **canonical planning artifact JSON** (schema-aligned). Optional: deterministic fallback in the **same** finalize module later; not a separate mandatory tool for v1 if the graph always post-validates.

---

## Mandatory tools (v1 only)

These four are **required** for Agent2 to operate end-to-end. Each gets its **own file**.

| # | Tool name (logical) | File (proposed) | Responsibility |
|---|----------------------|-------------------|----------------|
| 1 | **Plan knowledge inventory** | `tools/inventory.tool.ts` | Return **metadata only** for the current plan/run: source count, `documentId`s, labels/types, chunk counts, optional quality hints. No `rawText`, no full notes body. Answers “what exists?” |
| 2 | **Retrieve plan knowledge** | `tools/retrieve.tool.ts` | **Semantic / lexical retrieval** over plan-scoped chunks: query + limits → ranked chunk previews (`chunkId`, `documentId`, score, short `textPreview`). Primary way to gather evidence without full reads. |
| 3 | **Read document (bounded)** | `tools/readDocument.tool.ts` | **Progressive, bounded** access to one document: stats/slice/page/range modes, `maxChars`, `truncated` + `nextCursor` when applicable. Enforces context-window safety. Answers “what does this source say in this slice?” |
| 4 | **Finalize plan artifact** | `tools/finalizePlan.tool.ts` | Produce **one JSON object** matching the agreed planning artifact schema (`requestedPostCount`, `primaryPosts`, `contentPillarsBreakdown`, `qualityNotes`, etc.). May be **LLM-authored content** validated in code, or a **deterministic builder** from accumulated tool results when the model fails — implementation detail inside this module, still **one exported tool** for the agent graph. |

No other tools are **mandatory** for v1.

---

## Explicitly non-mandatory (defer)

Do **not** add these to Agent2 v1 unless a future iteration proves need:

- Separate stats-only tool (can live **inside** `readDocument.tool.ts` as a mode or helper).
- Coverage-gap analyzer, uniqueness scorer, citation enforcement as **standalone** tools — can remain **post-processing in TypeScript** after finalize, like today’s service layer.
- Multiple overlapping retrieval variants (e.g. separate “by chunk id” vs “by query”) — start with **one** retrieve tool; extend later if needed.
- `getIntakeNotesTool`-style tool — optional follow-up: either fold **note counts + fetch policy** into **inventory** or add a fifth tool later; **not** mandatory for the first Agent2 cut if intake is already normalized upstream.

---

## File layout (target)

```
contentPlanning/agent2/
  AGENT2_IMPLEMENTATION_PLAN.md    ← this file
  README.md                         ← optional: how to run / feature flag (later)
  tools/
    inventory.tool.ts
    retrieve.tool.ts
    readDocument.tool.ts
    finalizePlan.tool.ts
  index.ts                          ← optional: registry `createAgent2ToolRegistry(ctx)`
  graph.ts                          ← optional: minimal LangGraph after tools exist
```

---

## Shared context (all tools)

Each tool receives a **small context object** (inject via closure when creating the registry), e.g.:

- `workspaceId`, `planId`, `runId`
- Optional: Prisma delegates / existing knowledge helpers **imported from existing modules** (reuse DB access; do not duplicate ingestion logic).

Keep tool files **thin**: call existing repositories or `contentPlanning.knowledgeTools`-style queries where appropriate, without coupling Agent2 to the old agent’s graph.

---

## Artifact & validation

- **finalizePlan** output must pass the **same** (or stricter) validation used by the product today (`contentPlanning.validation.ts` or equivalent).
- Inventory / retrieve / read **never** return unbounded full corpora to the LLM in one shot.

---

## Next steps (implementation order)

1. Add `tools/inventory.tool.ts` + wire to plan-scoped documents/chunks metadata.
2. Add `tools/retrieve.tool.ts` (reuse ranking logic from existing retrieval where possible).
3. Add `tools/readDocument.tool.ts` (reuse `readDocument` / stats patterns from `contentPlanning.knowledgeTools.ts`).
4. Add `tools/finalizePlan.tool.ts` (schema + validation hook).
5. Add `createAgent2ToolRegistry(ctx)` and a **minimal** single-node or two-node LangGraph that only uses these four tools + one LLM — behind a feature flag if desired.

---

## Summary

**Mandatory tools (4):** inventory · retrieve · readDocument (bounded) · finalizePlan.  
**One file per tool.** Existing content-planning agent remains as-is; Agent2 builds alongside it.
