# Agentic LinkedIn Post And Image Generation — Architecture And Implementation Plan

**Document Purpose:** Scope, architect, and sequence a production-grade agentic workflow for LinkedIn post creation with optional AI-generated grid/carousel-style visuals, LangGraph orchestration, and a fully editable frontend canvas.

**Stack Assumptions:** Existing Node/TypeScript backend, React/Next.js frontend, LangChain + LangGraph for orchestration, LLM provider(s) behind a unified interface, optional image model(s) for assets inside cards when required.

**Text-Only Phase (Minimal Inputs, LinkedIn Copy Graph):** See [TEXT_ONLY_LINKEDIN_POST_GRAPH.md](./TEXT_ONLY_LINKEDIN_POST_GRAPH.md) for the dedicated specification (user fields, enums, LangGraph nodes, schemas, API, and validation).

---

## 1. Product Goals And Success Criteria

### 1.1 User Outcomes

- A user enters a natural-language prompt (for example: “I want a LinkedIn post about launching our analytics dashboard for SMBs”).
- The system returns:
  - **Clarified intent** (structured context the product can reuse).
  - **LinkedIn-ready post copy** (hook, body, optional CTA, hashtags policy per product rules).
  - **Optional visual**: If the user requests an image/carousel/grid visual, the system produces a **structured layout** the frontend can render in a **canvas** and **edit without limits** (text, colors, delete cards, reorder, typography).

### 1.2 Non-Goals (Initial Phases)

- Fully automated LinkedIn publishing (can be a later phase).
- Pixel-perfect “designer agency” output on v1; target is **strong defaults + easy editing**.
- Guaranteed brand compliance without user confirmation (instead: **brand kit** + **guardrails** + **preview**).

### 1.3 Production Success Criteria

- **Deterministic orchestration** with explicit graph states, retries, and timeouts.
- **Streaming UX**: user sees partial progress (clarification summary, draft copy, layout structure, final HTML/CSS or JSON).
- **Auditability**: each run stores prompts, model versions, intermediate artifacts, and final exports.
- **Cost and safety controls**: token budgets, moderation, PII handling, rate limits per workspace.
- **Versioned layout contract** between backend agents and frontend canvas so edits round-trip reliably.

---

## 2. End-To-End User Journey

1. **Prompt entry** — User submits prompt and toggles “Include visual”.
2. **Context agent** — Produces structured brief: audience, angle, tone, key claims, constraints, CTA, and open questions (if any).
3. **Human-in-the-loop (optional)** — Product may ask 1–3 quick clarifiers in UI; or auto-continue with assumptions clearly labeled.
4. **Writer agent** — Produces post text variants (optional: A/B hooks) aligned to brief.
5. **Branch: no visual** — Return text + metadata; done.
6. **Branch: visual** — Image pipeline runs:
  - **Visual strategist** — Chooses visual type (single hero, grid, carousel-like multi-card), mood, metaphors, color direction, iconography level.
  - **Template designer** — Selects or synthesizes **card templates** (layout primitives, slots).
  - **Grid layout agent** — Chooses grid topology (columns/rows, gaps, responsive rules), maps content into cards.
  - **Card content agent** — Fills each card: title, subtitle, bullets, stat callouts, etc., constrained by template slots.
  - **Layout/HTML agent** — Assembles **canonical layout model** (preferred) and/or HTML/CSS snapshot for preview.
7. **Canvas** — Frontend renders from **layout model**, not fragile raw HTML-only, when possible; user edits; export snapshot for publishing workflow later.

---

## 3. High-Level System Architecture

### 3.1 Components


| Layer                     | Responsibility                                                             |
| ------------------------- | -------------------------------------------------------------------------- |
| **API Gateway**           | AuthN/Z, workspace scoping, quotas, idempotency keys.                      |
| **Orchestration Service** | LangGraph graph execution, persistence, streaming events.                  |
| **Agent Workers**         | Stateless LLM calls with strict IO schemas; tool use where needed.         |
| **Asset Service**         | Stores generated images/icons, uploads to object storage, signed URLs.     |
| **Layout Registry**       | Versioned card templates, grid presets, brand tokens.                      |
| **Canvas Editor**         | CRUD on layout tree, style tokens, element selection, undo/redo.           |
| **Run Store**             | Postgres (or existing DB) for `generation_run`, `agent_step`, `artifacts`. |


### 3.2 Why LangGraph (Not Only LangChain)

- **Explicit state machine** for multi-agent flows with branches (visual vs no visual).
- **Checkpointing** for long runs, retries, and resume-after-failure.
- **Human-in-the-loop** nodes (interrupt → wait for UI → resume same thread).
- **Streaming** of node outputs and token streams to the client.

LangChain remains useful for: model adapters, prompt templates, structured output parsers, tool abstractions, retrievers (future: brand voice RAG).

---

## 4. Agent Design — Responsibilities, Inputs, Outputs

Each agent should be a **pure function** at the boundary: `InputSchema → OutputSchema`, even if internally it uses tools. Avoid “ambient” globals; pass workspace brand kit and policies in the input.

### 4.1 Context Agent (“Clarify And Structure”)

**Input:** Raw user prompt, locale, optional workspace profile (industry, offer, audience), prior LinkedIn examples (future).

**Output (structured JSON):**

- `goal`, `audience`, `angle`, `tone`, `key_points[]`, `avoid[]`, `cta`, `assumptions[]`, `clarifying_questions[]` (optional), `post_format` (short / long / thread-not-supported), `sensitivity_flags`.

**Operational notes:**

- Keep outputs **machine-verifiable** (enumerations, length limits).
- If questions exist, graph routes to **HITL** node; else continues.

### 4.2 Writer Agent (“LinkedIn Post Writer”)

**Input:** Context JSON, brand voice constraints, LinkedIn-specific rules (hashtag count, line breaks, emoji policy).

**Output:**

- `post_text` (final default)
- `variants[]` (optional)
- `rationale` (short, for internal UI “why this hook”)
- `spans` optional: highlight hook/body/cta for UI

**Quality gates:**

- Automated checks: max length, banned phrases, link placeholder format, readability score (optional).

### 4.3 Visual Strategist (Inside “Image Agent” Track)

**Input:** Context JSON + `post_text` summary.

**Output:**

- `visual_concept`
- `layout_family` (`hero` | `grid` | `bento` | `carousel_cards`)
- `color_system` (semantic: primary, accent, background, text)
- `imagery_mode` (`none` | `stock` | `generated` | `brand_assets`)
- `card_count`, `density` (`minimal` | `rich`)

This node decides **whether** true raster images are needed vs **vector/shapes/typography-only** cards (often better for LinkedIn clarity).

### 4.4 Card Template Designer Agent

**Input:** Visual strategist output + brand kit.

**Output:**

- `template_id` (from registry) **or** `custom_template` within strict schema
- `slots[]`: each slot has `id`, `type` (`title` | `body` | `metric` | `badge` | `media`), `constraints` (max chars, lines)

**Important architectural decision:**

- Prefer **registry-first**: agents *select* templates; only later allow *synthesis* under JSON schema validation.

### 4.5 Grid Layout Agent

**Input:** Template + strategist + key points.

**Output:**

- `grid_model`: rows/cols, responsive breakpoints, gap tokens, alignment, card order
- `card_assignments[]`: maps content chunks to `slot_id`

### 4.6 Card Content Agent

**Input:** `grid_model` + `post_text` + context.

**Output:**

- `cards[]`: `{ cardId, slotValues: Record<slotId, string | number | richText> }`

### 4.7 Layout / Assembly Agent (“HTML/CSS” Or Better: “Layout DSL”)

**Primary recommendation:** emit `**LayoutDocument` v1** (JSON) that the frontend converts to DOM.

**Secondary output:** `html_snapshot` + `css_snapshot` for export, email preview, or non-React consumers — generated deterministically from `LayoutDocument` by code, not by freeform LLM string assembly when possible.

**Why:** Full user editability + safety + consistency are much easier with a **layout tree** than with unconstrained HTML from an LLM.

If you still want LLM-generated HTML/CSS in early prototypes, treat it as **disposable** and migrate to `LayoutDocument` before production hardening.

---

## 5. LangGraph State Model

### 5.1 Suggested `AgentState` (TypeScript Pseudotype)

```ts
type AgentState = {
  runId: string;
  workspaceId: string;
  userId: string;

  userPrompt: string;
  flags: { includeVisual: boolean };

  context?: ContextBrief;          // from context agent
  hitl?: { questions: string[]; answers?: Record<string, string> };

  post?: { text: string; variants?: string[] };

  visual?: {
    strategy?: VisualStrategy;
    template?: CardTemplate;
    grid?: GridModel;
    cards?: CardContent[];
    layout?: LayoutDocumentV1;
    assets?: { id: string; kind: string; url: string }[];
  };

  errors?: { step: string; message: string; retryable: boolean }[];
  telemetry?: { tokens: number; model: string; latencyMs: number }[];
};
```

### 5.2 Graph Topology (Logical)

1. `ingest` → validate prompt, load workspace policies
2. `context_agent`
3. conditional: `needs_hitl` → `hitl_interrupt` → `merge_answers`
4. `writer_agent`
5. conditional: `includeVisual`
  - false → `finalize_text_only`
  - true → `visual_strategist` → `template_designer` → `grid_layout` → `card_content` → `assemble_layout` → `asset_pipeline_optional`
6. `persist_artifacts` → `emit_completion`

### 5.3 Checkpointing, Idempotency, And Retries

- Persist graph checkpoints per `runId` after each node boundary.
- Retry policy:
  - Transient provider errors: exponential backoff, max 3.
  - Schema validation failures: automatic “repair” pass with a smaller model or a dedicated **JSON repair** node.
- **Idempotency:** client sends `Idempotency-Key` for “create run”; server returns same `runId` if duplicated within TTL.

---

## 6. Layout Contract: `LayoutDocumentV1` (Canonical)

This is the **most important cross-team contract**. It should be versioned (`version: 1`) and backward compatible via additive fields.

### 6.1 Conceptual Structure

- **Document**: metadata, theme tokens, fonts (workspace-level), dimensions (e.g., 1080×1080, 1080×1350).
- **Tree nodes**: container, grid, stack, text, image, shape, icon.
- **Styles**: references to tokens (`color.textPrimary`) rather than raw hex where possible (users can still override hex in editor).
- **Bindings**: optional mapping from `cards[i].slotId` to node ids for agent updates without destroying user edits.

### 6.2 Editing Features Mapped To Model


| User action   | Model operation                                                    |
| ------------- | ------------------------------------------------------------------ |
| Edit text     | Update text node `content`                                         |
| Change color  | Update style token override map                                    |
| Delete card   | Remove subtree; reindex `cards` bindings                           |
| Reorder cards | Reorder children in grid node + reorder bindings                   |
| Add card      | Duplicate template subtree with new ids                            |
| Undo/redo     | Editor history stack (client); optionally sync snapshots to server |


### 6.3 Export

- **PNG export** (later): render canvas headlessly (server-side Chromium or canvas renderer) for download.
- **HTML/CSS export**: deterministic serializer from `LayoutDocumentV1`.

---

## 7. API And Streaming Design

### 7.1 REST (Or Existing Pattern)

- `POST /api/workspaces/:ws/generation-runs` → `{ runId }`
- `GET /api/workspaces/:ws/generation-runs/:runId` → status + artifacts
- `PATCH /api/workspaces/:ws/generation-runs/:runId/hitl` → answer clarifiers

### 7.2 Streaming (SSE Or WebSocket)

Stream **typed events**, for example:

- `context.partial`, `context.final`
- `post.partial`, `post.final`
- `visual.strategy.final`
- `layout.document.delta` (JSON patch) **or** `layout.document.final`
- `error`, `done`

**Recommendation:** prefer **JSON Patch** or **CRDT-friendly** patches if collaborative editing becomes a requirement later.

---

## 8. Frontend Canvas Plan

### 8.1 Rendering Approach

- Render from `LayoutDocumentV1` using React components (`Grid`, `Card`, `Text`, `Image`).
- Keep a **normalized editor model** in Zustand/Redux (match existing app patterns).
- Provide:
  - Selection + inspector (typography, colors, spacing)
  - Layers list
  - Keyboard shortcuts, undo/redo
  - Snap lines (optional)

### 8.2 Separation Of Concerns

- **Agents propose** structure and defaults.
- **Users finalize** truth for publishing.
- **Server stores** both `layout_document` and optional `published_snapshot` when user clicks save/export.

### 8.3 MUI And Design System

Follow existing MUI usage and spacing scales for **editor chrome**; the canvas itself may use CSS variables for artboard fidelity.

---

## 9. Image And Asset Pipeline

### 9.1 When To Generate Raster Images

Use images inside cards when:

- Visual strategist selects `imagery_mode = generated` or user uploads reference.
- A card slot is `media` type.

### 9.2 Storage And Delivery

- Upload to object storage with virus scanning hook (if applicable).
- Serve via signed URLs; never expose provider keys to browser.

### 9.3 Safety

- NSFW / policy checks on generated images.
- Watermarking optional for free tier.

---

## 10. Data Model And Persistence

### 10.1 Tables (Conceptual)

- `generation_run`: id, workspace_id, user_id, status, flags, created_at, completed_at, cost_estimate
- `generation_step`: run_id, step_key, status, input_ref, output_ref, latency_ms, token_usage
- `artifact`: run_id, kind (`context` | `post` | `layout_document` | `html_snapshot` | `image`), json_payload or storage_pointer
- `layout_revision`: run_id, revision_no, layout_json, created_by

### 10.2 Artifact Immutability

Store **immutable** step outputs; if user edits layout, write new `layout_revision` rows rather than mutating agent outputs in place.

---

## 11. Security, Privacy, Compliance

- **Workspace isolation** on every query and graph invocation.
- **PII minimization** in logs; redact emails/phones from stored prompts when detected.
- **Prompt injection defenses**: system policy layer + tool allowlists + “only structured JSON” outputs validated by Zod/JSON Schema.
- **Model data handling:** enterprise option to disable training retention per provider agreements.

---

## 12. Observability And Evaluation

### 12.1 Observability

- Trace each node with OpenTelemetry spans: `langgraph.node`, model name, latency, tokens.
- Attach `runId` to all logs.

### 12.2 Evaluations (Offline)

- Golden prompts suite for: clarity, writer quality, layout validity (schema), accessibility checks (contrast), and “edit survival” tests (user edits should not be overwritten by accidental re-runs).

### 12.3 Online Metrics

- Time-to-first-token, time-to-preview, completion rate, edit distance before publish (proxy for agent usefulness).

---

## 13. Implementation Phases

### Phase 0 — Foundations (1–2 Weeks)

- Define `LayoutDocumentV1` JSON Schema + Zod types (shared package if monorepo).
- Implement `generation_run` persistence and minimal REST endpoints.
- Add SSE skeleton with fake streaming to validate UI plumbing.

### Phase 1 — Text-Only Graph (1–2 Weeks)

- LangGraph: `context_agent` → `writer_agent` → finalize.
- Structured outputs with validation + repair loop.
- Frontend: run detail view, copy-to-clipboard, variant picker.

### Phase 2 — Visual Track MVP (2–4 Weeks)

- Template registry with 3–5 grid templates.
- Agents: strategist → pick template → grid assign → card content → assemble `LayoutDocument`.
- Frontend canvas: render + text edits + color tokens + delete/reorder cards.

### Phase 3 — Production Hardening (2–3 Weeks)

- Checkpointer + resume, quotas, moderation, cost accounting.
- HTML/CSS deterministic export from layout tree.
- PNG export (optional).

### Phase 4 — Advanced Creative (Ongoing)

- True image generation slots, brand asset library RAG, carousel multi-page export, collaborative editing.

---

## 14. Key Engineering Decisions (Record And Align)

1. **Canonical layout representation** is JSON (`LayoutDocumentV1`), not LLM-produced raw HTML, for editability and safety.
2. **Template registry-first** before freeform template synthesis.
3. **LangGraph** owns branching, HITL, retries; **LangChain** owns primitives.
4. **Immutable artifacts** per agent step; user edits create new revisions.
5. **Streaming** is event-typed and schema-validated on the client.

---

## 15. Risks And Mitigations


| Risk                             | Mitigation                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| LLM outputs invalid JSON         | Schema validation + repair node; constrain with tool calling                       |
| Layout looks generic             | Strong templates + brand tokens + strategist diversity controls                    |
| Users break layout while editing | Schema validation in editor; soft constraints; “reset card” action                 |
| Cost spikes                      | Token budgets; cache context embeddings later; smaller models for mechanical tasks |
| Provider outages                 | Multi-provider fallback; degrade to text-only                                      |


---

## 16. Open Questions For Stakeholders

- LinkedIn post types supported first: single image, document PDF, or multi-image carousel — affects export dimensions and paging.
- Brand kit source of truth: workspace settings vs per-run upload.
- Publishing integration timeline vs generation-only MVP.

---

## 17. Appendix — Suggested Repository Layout

```text
backend/
  src/modules/generation/
    generation.routes.ts
    generation.controller.ts
    generation.service.ts
    graph/
      linkedinPostGraph.ts
      nodes/
        contextNode.ts
        writerNode.ts
        visualStrategistNode.ts
        templateDesignerNode.ts
        gridLayoutNode.ts
        cardContentNode.ts
        assembleLayoutNode.ts
      state.ts
      schemas/        # zod/json schema
packages/             # optional shared
  layout-document/
    v1.ts
frontend/
  components/canvas/
    CanvasEditor.tsx
    nodes/
    state/
```

---

**Next Step:** Review this plan with the team, lock `LayoutDocumentV1`, then implement Phase 0–1 before expanding the visual graph.