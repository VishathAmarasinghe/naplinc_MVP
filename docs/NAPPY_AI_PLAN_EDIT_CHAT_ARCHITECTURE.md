# Nappy AI Plan Edit Chat Architecture

## Purpose

This document defines how to implement **Nappy AI chat** for content plans:

- User chats naturally for **two complementary purposes**:
  1. **Plan edits** — "change tone", "rewrite post 3 hook", "make it more founder-centric" (structured patches + Apply / Decline).
  2. **Normal discussion** — brainstorm angles, ask "why does this post fit the arc?", compare hooks, get explanations, or talk through the plan **without** changing JSON until the user asks for an edit.
- Assistant responds in chat with reasoning-friendly progress
- Backend uses tools (including Agent2-compatible tools) to safely edit plan JSON **when an edit is appropriate**; discussion turns use the same session and plan snapshot for grounding but **do not** require a patch proposal
- UI updates in real time and reflects final persisted state **only after Apply** on edit turns

Primary outcome: a reliable, auditable, real-time chat workflow that can **discuss** the user’s content, **explain** choices, and **apply** edits when the user wants them.

---

## Product Goals

1. Let user edit plan content through conversation, not manual JSON edits.
2. Let user have **normal discussion** about their plan and related content in the same panel (Q&A, critique, alternatives, strategy talk) **without** being forced into a patch-and-Apply loop on every message.
3. Keep every **edit** grounded in the current plan + knowledge docs; keep **discussion** grounded in the same snapshot (and optional retrieval) so answers refer to *this* plan, not generic advice only.
4. Stream progress in real time (tool calls, partial responses, patch previews when applicable).
5. Persist authoritative updated plan JSON + derived item rows **when the user applies** a proposal (discussion-only turns persist chat transcript only; see [Discussion vs edit turns](#discussion-vs-edit-turns)).
6. Make actions reversible and observable (audit trail + versioning).

---

## User Experience Flow

1. User opens `Edit with Nappy AI` panel in `PlanDetailView`.
2. User sends a message in chat (within a **chat session**; a plan may have **multiple independent sessions** over time—see [Resolved architecture decisions](#resolved-architecture-decisions)).
3. Backend classifies the turn (see [Discussion vs edit turns](#discussion-vs-edit-turns)), starts a run, and streams events.
4. UI shows:
   - assistant thinking / progress
   - tool activity (when used)
   - **If edit turn:** proposed change / patch preview **in the chat** (draft only; the authoritative plan is **not** updated yet) + **Apply** / **Decline**
   - **If discussion turn:** assistant reply only; **no** Apply / Decline (nothing to persist to the plan for that message)
5. On **edit** turns only, user chooses **Apply** or **Decline**:
   - **Apply** → backend validates and **persists** `final` / `strategy` / items (and emits `plan_updated` / `done` as appropriate).
   - **Decline** → draft is discarded; no plan mutation.
6. After a successful Apply, frontend refreshes plan detail state and rerenders:
   - strategy panel
   - post accordions
   - post rows/workflow

Discussion turns still append to the session transcript and may use retrieval for grounding; they simply skip the patch proposal UI and the confirm/decline endpoints for that run.

---

## Discussion vs edit turns

**Requirement:** The same Nappy panel must support **normal discussion** about the user’s plan and content (grounded in the current snapshot and optional knowledge retrieval), **and** structured **edits** with explicit human approval. Users must not be forced to produce or dismiss a patch on every message.

| Aspect | **Discuss** turn | **Edit** turn |
| --- | --- | --- |
| User intent | Explain, critique, brainstorm, compare options, ask questions | Change `final` / `strategy` (or add/remove posts) via allow-listed patches |
| Plan JSON | Authoritative plan unchanged; no draft required for the user to “accept” | Draft JSON + `patch_proposed`; authoritative plan unchanged until **Apply** |
| UI | Assistant message(s) + optional tool trace; **no** Apply / Decline | Patch preview + **Apply** / **Decline** |
| APIs | Stream completes with `done`; **no** `confirm` / `decline` for that run | User may call `confirm` or `decline` for the run that emitted `patch_proposed` |
| Persistence | Persist run + assistant transcript (and optional retrieval metadata) for the session | Same, plus patch row; **Apply** triggers transactional plan persist |

**Router behavior (normative):**

- Prefer **`discuss`** when the user is exploring (“what if…”, “is post 2 too similar to 3?”, “explain the narrative arc”) even if they mention possible edits—answer first; offer to apply changes in a follow-up or ask “Want me to update the plan?”
- Prefer **`edit`** when the user gives an imperative tied to fields or posts (“rewrite the hook for post 2”, “swap posts 1 and 3”, “add a fifth post about X”).
- **Mixed** messages (“here are two hooks—which is better? use B in the plan”) may either: (a) respond in **discuss** with both hooks and a **separate** short edit proposal in the same run if product allows, or (b) **discuss** first with empty patch, nudging the user to confirm before a second **edit** message—pick one product rule and test it; do not silently persist without Apply.

**Run metadata:** Each chat run should record `turnKind` (`discuss` | `edit`) for analytics, UI replay, and evals.

---

## Data Model (High Level)

Use `ContentPlanRun` as the main edit-run container and add chat-edit specific artifacts:

- **Input**
  - `planId`, `workspaceId`, `userId`
  - current plan snapshot (`strategy`, `final/posts`, `items`)
  - user message + conversation history
  - optional selected scope (`postId`, `section`)
- **Output**
  - **Edit turn:** updated `final` JSON (draft until Apply), optional updated `strategy` JSON, derived `ContentPlanItem` upserts on Apply, assistant chat response
  - **Discussion turn:** assistant chat response only (optional tool traces); no draft plan mutation unless the user later requests an explicit edit in a follow-up message

Recommended additions:

- `content_plan_chat_sessions` (session metadata; **many sessions per plan** are allowed—each is an independent conversation thread)
- `content_plan_chat_messages` (user/assistant/tool messages; see [Resolved architecture decisions](#resolved-architecture-decisions) for assistant payload shape)
- `content_plan_chat_patches` (JSON patch history, including declined drafts if useful for analytics)

---

## Backend Architecture

## 1) API Endpoints

Suggested endpoints:

- `POST /workspaces/:workspaceId/content-plans/:planId/chat/runs/stream`
  - starts a chat edit run + streams SSE
- `GET /workspaces/:workspaceId/content-plans/:planId/chat/sessions/:sessionId`
  - load conversation history
- `GET /workspaces/:workspaceId/content-plans/:planId/chat/sessions` (optional)
  - list independent sessions for the plan (e.g. for session picker / history)
- `POST /workspaces/:workspaceId/content-plans/:planId/chat/runs/:runId/confirm`
  - **Apply path (required):** user accepted the in-chat proposal; validate and persist draft to authoritative plan state
- (Optional) `POST .../runs/:runId/decline` or equivalent
  - **Decline path:** discard draft for this run without persisting plan changes

Keep existing `GET .../content-plans/:planId` as source of truth for refreshed UI.

## 2) Orchestrator Layer

Create a dedicated orchestrator (can reuse LangGraph pattern used in Agent2):

- **Turn router node (required)**
  - classify each user message into at least:
    - **`discuss`** — Q&A, explanation, brainstorming, critique, comparisons; assistant responds in natural language; **no** JSON patch proposal (or empty patch set) unless the user clearly bundles “and update the plan” in the same turn (prefer splitting: discuss first, confirm edit intent, then patch).
    - **`edit`** — user wants the structured plan changed; proceed to scope + patch flow below.
  - ambiguous messages: assistant may ask one clarifying question in a **discuss**-style reply before proposing patches.
- **Intent parser node** (edit path)
  - classify request (rewrite, restructure, regenerate, factual update, status update)
- **Scope resolver node** (edit path)
  - detect target (whole plan, strategy, one post, one field)
- **Tool router node**
  - chooses tools based on gaps and requested operation (retrieval is valid on **both** discuss and edit paths)
- **Patch planner node** (edit path only)
  - generate safe JSON patch plan
- **Apply node (draft)** (edit path only)
  - mutates **in-memory / run-scoped draft** JSON only; streams `patch_proposed` (and related events) to the client
- **Persist node**
  - runs **only after the user clicks Apply** (e.g. `confirm` endpoint or graph resume): writes `final/strategy/items` transactionally to the database

High-impact edits use the same rule as small edits: **nothing authoritative is written until Apply.** Discussion does not bypass that rule.

## 3) Tooling Strategy

Reuse existing Agent2 tools where relevant:

- retrieval tools for knowledge grounding
- document/list/query tools for plan knowledge
- format decision / structured extraction helpers

Add chat-edit specific tools:

- `get_plan_snapshot(planId)`
- `get_post_by_index(index)`
- `propose_json_patch(path, op, value, reason)`
- `validate_post_schema(post)`
- `apply_plan_patch(patchSet)`
- `persist_plan_update(runId, final, strategy)`

Rule: tools return structured JSON only; LLM never writes DB directly.

## 4) Persistence Rules

During streaming, the orchestrator may update **draft** state attached to the run (patch proposal, in-memory plan copy) on **edit** runs only. **Authoritative** plan rows change only on **Apply** (`confirm`).

**Discussion runs:** persist transcript and run status as usual; **do not** create a pending patch that requires `confirm`/`decline`. Optional: store `turnKind: discuss` and empty `patchOps` for uniformity.

For each **user-confirmed (Apply)** run (**edit** path):

1. validate updated JSON against post-plan schema
2. update `ContentPlanRun.final` / `ContentPlanRun.strategy`
3. rebuild or upsert `ContentPlanItem` rows from new posts
4. append chat message + patch audit records
5. set run status (`COMPLETED` or `FAILED`)

Use DB transaction for steps 2-4.

For **Decline**, skip steps 2–3; optionally record the declined proposal for audit only.

---

## Realtime Streaming Contract (SSE)

Use same streaming style as existing plan runs.

Event types:

- `chat_run_started` (recommended: include `turnKind: "discuss" | "edit"` so the client can skip patch UI for discuss runs)
- `assistant_delta` (token/text chunks)
- `tool_call_started`
- `tool_call_completed`
- `patch_proposed`
- `patch_applied`
- `plan_updated`
- `done`
- `error`

Example payloads:

```json
{ "type": "chat_run_started", "turnKind": "discuss", "runId": "...", "timestamp": "..." }
```

```json
{ "type": "tool_call_started", "toolName": "get_plan_snapshot", "timestamp": "..." }
```

```json
{ "type": "patch_proposed", "summary": "Rewrite post 2 hook", "ops": [{ "op": "replace", "path": "/posts/1/hook", "value": "..." }] }
```

```json
{ "type": "plan_updated", "planId": "...", "runId": "...", "changedPaths": ["/posts/1/hook"] }
```

Frontend should show stream details and the in-chat Apply/Decline affordance **only when** `turnKind === "edit"` (or when a non-empty `patch_proposed` arrives—**edit** runs should be consistent). On **discuss** runs, treat the stream as a normal chat completion: no Apply/Decline. Hard-refresh plan data on `plan_updated` or terminal `done` **after** a successful Apply (not on Decline, not on discuss-only `done`).

---

## Frontend Integration Plan

## 1) Chat Panel State

In `PlanDetailView` Nappy panel:

- `sessionId` (one of **multiple** sessions the user may create for the same plan)
- `messages[]`
- `streamState` (idle/running/error)
- `activeTurnKind` (`discuss` | `edit` | null) derived from stream metadata
- `pendingPatchPreview` (or equivalent) with **Apply** / **Decline** — shown **only** for **edit** runs that emitted a proposal

## 2) Send Message

`onSubmit`:

1. append user message locally
2. call streaming endpoint
3. consume SSE and append assistant/tool events (including token deltas for replay)
4. for **edit** runs: when the user clicks **Apply** and persistence succeeds, on `plan_updated` (or equivalent success signal), refetch `getContentPlan`; for **discuss** runs, no refetch unless a later edit Apply occurs

## 3) Rendering Alignment

Map backend event types to UI blocks:

- `assistant_delta` -> assistant bubble
- `tool_call_*` -> tool timeline rows
- `patch_proposed` -> compact diff preview **in-chat** + Apply / Decline controls (**edit** only)
- `plan_updated` -> success badge + refresh (post-Apply only)
- discuss-only completion -> assistant bubble closes normally; no patch block

---

## Safety and Guardrails

1. **Schema-first:** every edited post must pass post schema validation.
2. **Scope limits:** user cannot edit outside their workspace/plan.
3. **Patch constraints:** allow-listed JSON paths only.
4. **Tool governance:** no dangerous tool without policy checks.
5. **Prompt controls:** require explicit target when ambiguous **on edit**; on **discuss**, clarifying questions are allowed without patches.
6. **Fallback:** if invalid patch, return corrective assistant reply instead of partial write.
7. **Human gate:** Decline must never persist plan mutations; Apply must re-validate immediately before write.
8. **Discuss path:** the model must not imply the plan was updated unless the user Applied; never persist plan JSON on discuss-only classification.

---

## Versioning and Audit

Store per-run:

- `turnKind` (`discuss` | `edit`)
- user prompt
- selected tools + params summary
- patch operations
- before/after hashes
- assistant **token stream** (ordered deltas / chunks for replay and debugging) **and** the **final consolidated assistant message** for the turn

This enables:

- rollback
- debugging wrong edits
- future quality evals

---

## Rollout Plan

### Phase 1 (MVP)

- single-turn edits (per run), **in-chat Apply / Decline** before authoritative persist
- basic tool use (`get_plan_snapshot`, `apply_plan_patch`, `persist_plan_update`)
- SSE text + tool status + `patch_proposed`; persist only on Apply; `done`
- *Interim note:* an early build may treat every message as **edit**-shaped (always offering patch flow). The **target** UX requires the **discuss | edit** split below—land it by Phase 2 at latest.

### Phase 2

- multi-turn session memory (still **multiple independent sessions** per plan as a product choice)
- **turn router** (`discuss` | `edit`) wired end-to-end: discuss streams complete without Apply/Decline; edit retains patch gate
- richer patch previews and post-level targeted edits with robust scope routing

### Phase 3

- deeper Agent2 tool integration
- quality scoring/evals for edit accuracy
- automated regression dataset for chat edits

---

## Test Strategy

1. **Unit tests**
   - turn router (`discuss` vs `edit`) on representative prompts
   - intent parsing (edit path)
   - path-scoped patch generation
   - schema validation failures
2. **Integration tests**
   - stream lifecycle
   - tool orchestration path
   - persistence + item sync
3. **E2E tests**
   - user chat -> plan visibly updated in UI (edit + Apply)
   - user discuss-only messages -> no patch UI, no plan mutation
   - dark/light theme readability in panel
   - retry and error handling paths

---

## Resolved architecture decisions

1. **Apply vs auto-persist:** Updates are **not** auto-applied to the authoritative plan. **Edit** runs produce a **draft** proposal shown **in the chat** with **Apply** and **Decline**. Only **Apply** triggers validation and transactional persist (including high-impact edits). **Discuss** runs never require Apply/Decline for plan changes because they do not propose authoritative mutations.
2. **Discussion + edits in one panel:** Normal Q&A and brainstorming about the same plan live in the same session UX as structured edits; routing decides whether a patch gate applies for that message.
3. **Assistant message storage:** Persist both the **assistant token stream** (for replay, UI reconstruction, and debugging) **and** the **final consolidated assistant message** for the turn.
4. **Sessions per plan:** A plan supports **multiple independent chat sessions** (not a single forced long-lived thread). Users can start fresh threads without coupling history across sessions.

---

## Summary

The recommended architecture is:

- conversational UI in Nappy panel (multiple sessions per plan) supporting **both** grounded discussion and structured edits
- SSE-driven orchestrator backend with an explicit **turn router** (`discuss` | `edit`)
- tool-based, schema-safe JSON patching with **in-chat Apply / Decline** before authoritative writes (**edit** turns only)
- transactionally persisted plan updates **only on Apply**
- stored assistant **token stream plus final message** and **turnKind**; immediate frontend refresh for authoritative state after Apply

This gives users natural-language collaboration on their content—**talk through the plan** and **apply edits** when ready—with reliability and auditability.
