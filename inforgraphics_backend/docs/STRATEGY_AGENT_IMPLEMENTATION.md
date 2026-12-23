# Strategy Agent (Agents V2) — Implementation Plan

This document defines **what to implement** to evolve the current “strategy” layer into a **decision-rich, deterministic-ready** system aligned with `inforgraphic_agent_overview.txt`.

Scope: `inforgraphics_backend/` (Agents V2 pipeline).

---

## 1) Current State (What Exists Today)

### 1.1 Agents V2 pipeline entrypoints

- **Routes**
  - `POST /api/agents-v2/strategy/run`
  - `POST /api/agents-v2/strategy/run/stream`
  - File: `src/modules/agentsV2/routes/agentsV2.routes.ts`

### 1.2 Pipeline graph (actual execution path)

The compiled pipeline currently runs:

`normalizeBrief → intentRouter → contentStrategist → validateSpec → fallbackSpec → layoutPlanner → spatialCompiler...`

- File: `src/modules/agentsV2/pipeline/graph.ts`
- Strategy-ish node actually used today: `src/modules/agentsV2/strategyAgent/nodes/contentStrategistPipeline.node.ts`

### 1.3 Strategy agent implementation exists, but is not the graph’s default

You already have:

- `src/modules/agentsV2/strategyAgent/nodes/strategyAgent.node.ts`
- `src/modules/agentsV2/strategyAgent/agent/createStrategyAgent.ts`
- Tools: `emit_section_draft`, `finalize_semantic_spec`
  - `src/modules/agentsV2/strategyAgent/tools/*`

However, the graph currently uses the **content strategist pipeline node**, which produces a `ContentPlan` and then bridges it to `SemanticLayoutSpec`.

### 1.4 Output contract currently used downstream

Downstream uses:

- `SemanticLayoutSpec` schema
  - File: `src/modules/agentsV2/shared/contracts/semanticLayoutSpec.schema.ts`

This spec is useful, but **insufficiently decision-rich** for “infographic-grade” results because it still allows downstream stages to infer/guess visual patterns, hierarchy, and density.

---

## 2) Root Problem (As Identified In The Review)

The system is missing a **design decision layer** between “content meaning” and “layout/template execution”.

Symptoms:

- Template selection happens too early (or with insufficient constraints).
- Content is treated as equal importance; no explicit hierarchy.
- Visual patterns (comparison, timeline, process, catalog, hero-stat) are not explicitly contracted.
- No explicit density/space budgeting ownership.
- No strategy interview / co-design / approval loop before execution.

Key principle:

> **Earlier agents decide; later agents execute.**  
> Decisions must be passed as **structured contracts**, not prose.

---

## 3) Target Architecture (Minimal, Production-Oriented)

### 3.1 Agents

Implement (minimum):

1. **Strategy Interview Architect (LLM)** — *Phase 3*
   - Runs a **chat interview** (dynamic questions, not hardcoded forms)
   - Negotiates structure with the user in the existing chat UI
   - Outputs a **locked Blueprint Contract** only after user approval
2. **Blueprint Generator (LLM)**
   - Fills section content under the locked blueprint constraints
3. **Composer / Compiler (LLM + tools + deterministic code)**
   - Pattern → template filtering
   - Slot binding
   - HTML/CSS generation
   - Validation + repair loop (mostly deterministic)

Optional (only when quality is below threshold):

4. **Critic (LLM)**
   - Produces issues + score; triggers revision

### 3.2 Artifacts (Contracts)

Introduce a new intermediate artifact:

- **Design Blueprint (aka “Design Agreement / Blueprint Contract”)**
  - Machine-executable intent + constraints
  - Explicit visual patterns, hierarchy, density targets, and enforceable rules
  - User approval metadata (iterations, overrides, locked status)

Downstream compatibility:

- Provide a deterministic transformer:
  - `DesignBlueprint → SemanticLayoutSpec`
  - This allows the existing `layoutPlannerNode` and spatial compiler to keep working while you incrementally upgrade.

---

## 4) Implementation Plan (Phased)

### Phase 0 — Baseline instrumentation (1–2 days) ✅ Implemented

Goal: make failures observable before changing contracts.

**Status:** Artifact recorder + validation/fallback logging. Enable with `AGENTS_V2_ARTIFACTS_ENABLED=true`.

Implement:

- Persist (or log) run artifacts:
  - brief → intent route → strategy output → semantic spec → layout plan → compile output
- Add counters for:
  - validation failures (spec / blueprint)
  - variety failures (`validateSpecVariety`)
  - fallback usage

Files involved:

- `src/modules/agentsV2/strategyAgent/tools/finalizeSemanticSpec.tool.ts`
- `src/modules/agentsV2/layoutPlanner/*`
- `src/modules/agentsV2/shared/events/pipeline.events.ts`

---

### Phase 1 — Add Design Blueprint contract (2–4 days) ✅ Implemented

Goal: stop passing prose-based “intent” and start passing structured decisions.

**Status:** Implemented in codebase. Pipeline path: `ContentPlan → DesignBlueprint → SemanticLayoutSpec`.

#### 1) Add a new schema

Create:

- `src/modules/agentsV2/shared/contracts/designBlueprint.schema.ts`

Minimum fields:

- `version`
- `title`
- `intent`:
  - `goal` (educate | viral | authority | conversion)
  - `audience`
  - `depth` (overview | tactical | deep)
  - `style` (minimal_clean | dense_information_rich | bold_viral)
- `narrativeFlow`: ordered list of section IDs/roles
- `sections[]`: **Section Design Contract**
  - `id`
  - `role` (hook | problem | comparison | process | framework | catalog | proof | cta | closing)
  - `purpose` (1 sentence)
  - `visualPattern` (enum; see below)
  - `priority` (critical | high | medium | low)
  - `densityTarget` (low | medium | high | controlled_high)
  - `components[]`:
    - `type` (hero_statement | kpi | list | feature | steps | comparison | grid | timeline | footer_cta ...)
    - `count` (number)
    - `structure` (array of strings)
  - `layoutRules[]` (enforceable constraints; no prose)
  - `constraints`:
    - `maxLines?`, `maxItems?`
    - `mustInclude[]`, `mustAvoid[]`
- `budget`:
  - `canvasPreset`
  - `distribution` (hook/body/cta percentages OR section height weights)
  - `densityStrategy` (balanced | top_heavy | bottom_heavy)
- `approval`:
  - `status`: draft | needs_user_input | locked
  - `iterations`
  - `userOverrides[]`

Visual pattern enum (start small, expand):

- `hero_statement`
- `stat_highlight`
- `two_column_comparison`
- `step_by_step_vertical`
- `timeline_flow`
- `grid_cards`
- `framework_blocks`
- `grouped_catalog`
- `footer_cta`

#### 2) Add a deterministic transformer (compatibility bridge)

Create:

- `src/modules/agentsV2/strategyAgent/services/blueprintToSemanticSpec.ts`

Rules:

- Map blueprint sections → `SemanticLayoutSpec.sections`
- Use `visualPattern` to produce blocks in a predictable way (or pass blocks as structured hints via `notesForAgent2`)
- Preserve:
  - ordering (`priorityOrder`)
  - meta (`canvasPreset`, `chatSummary` if present)

Deliverable:

- Pipeline still outputs `SemanticLayoutSpec`, but it is now **derived from a stricter blueprint**.

---

### Phase 2 — Wire strategy agent node into the pipeline graph (1–2 days) ✅ Implemented

Goal: graph uses “strategy” as the decision layer (not content-plan proxy).

**Status:** Graph node `strategyAgent` replaces `contentStrategist`. Tools: `emit_blueprint_section_draft`, `finalize_design_blueprint`. Prompt: `strategyArchitect.system.md`.

#### 1) Update pipeline state

Update:

- `src/modules/agentsV2/shared/state/pipelineState.ts`

Add:

- `designBlueprint: DesignBlueprint | null`

#### 2) Update graph execution

Update:

- `src/modules/agentsV2/pipeline/graph.ts`

Replace:

- `.addNode("contentStrategist", contentStrategistPipelineNode)`

With:

- `.addNode("strategyAgent", strategyAgentNode)` (or a new `strategyBlueprintNode`)

And edges:

- `intentRouter → strategyAgent → validateSpec` (validate blueprint and/or derived semantic spec)

#### 3) Update `strategyAgentNode` to finalize blueprint (not semantic spec)

Update:

- `src/modules/agentsV2/strategyAgent/nodes/strategyAgent.node.ts`

Changes:

- Replace tool workflow:
  - from `emit_section_draft` + `finalize_semantic_spec`
  - to `emit_blueprint_draft` + `finalize_design_blueprint`
- After final blueprint is accepted:
  - compute `semanticSpec = blueprintToSemanticSpec(blueprint, intentRoute, brief)`
  - store both in state

Deliverable:

- `layoutPlannerNode` receives a semantic spec backed by explicit blueprint decisions.

---

### Phase 3 — Strategy Interview Chat (conversational co-design) (3–7 days)

**Status:** Implemented. Chat interview → draft blueprint → user approval → lock → compile via existing post-design pipeline.

#### Product intent (what you asked for)

Phase 3 is **not** a form with hardcoded multiple-choice questions. It is a **natural chat interview**:

1. User sends a prompt (topic, bullets, optional context).
2. The **Strategy Architect** (LLM) **analyzes** whether that input is enough to design a strong infographic.
3. If anything important is missing or ambiguous, the AI **thinks** and asks **its own** clarifying questions (dynamic, contextual — not a fixed questionnaire).
4. When it has enough signal, the AI **proposes** what the infographic should include: sections, narrative flow, visual patterns, density — as a **draft plan** the user can react to.
5. The user can **keep talking**: ask “why this order?”, “can we add stats?”, “remove section 4”, “make it more viral”, etc. The AI updates the draft blueprint in the background while conversing in plain language.
6. Only when the user is satisfied (e.g. “looks good”, “finalize”, “generate it”) does the system **lock** the blueprint and start layout / compose / render.

Think of it as: **the AI is interviewing the user until it has enough to build a Design Blueprint**, using the **same chat UI** you already have for infographics.

#### What this is NOT

- Not hardcoded intake forms (`goal` / `audience` enums only in the **stored** blueprint, not as the only UI).
- Not single-shot `POST /strategy/run` for the strategy step.
- Not the user editing JSON; they edit through **conversation**.
- Not template or HTML discussion in this phase.

#### What this IS (aligned with overview doc)

- **Design Agreement System**: structure is negotiated in chat, then locked.
- **Earlier agent decides; later agents execute** (locked blueprint → semantic spec → layout).
- Reuses **LangChain** agent loop + **existing chat components** (`inforgraphics_frontend/components/ai/chatbot.tsx`, `assistant_delta` streaming).

Reference pattern: `docs/NAPPY_AI_PLAN_EDIT_CHAT_ARCHITECTURE.md` (session + stream + transcript), adapted for infographic strategy instead of plan JSON patches.

---

#### User experience (chat-first)

**Surface:** Existing infographic chat (`ChatbotDemo` / generation session store) — strategy phase runs **before** full pipeline compile.

| Step | User | Assistant (chat) | System (background) |
|------|------|------------------|---------------------|
| 1 | “Claude Skills every founder needs” | Analyzes prompt; may ask 1–3 **specific** questions (“Who is this for — founders or engineers?”, “Do you want a step-by-step setup or a high-level overview?”) | Session created; `approval.status = draft` or `needs_user_input` |
| 2 | Answers in free text | Confirms understanding; may ask **one** follow-up if still unclear | Merges answers into session `gatheredContext` |
| 3 | “recommend structure for LinkedIn” | Proposes numbered sections + why each exists + suggested visual pattern per section | Updates `draftBlueprint` via tool; optional side panel shows blueprint summary |
| 4 | “remove the library section, punchier hook” | Acknowledges; shows revised outline in chat | Patches blueprint sections / `narrativeFlow` |
| 5 | User asks “why comparison before process?” | Explains narrative reasoning (discussion — no blueprint change required) | — |
| 6 | “ok finalize” | “Blueprint locked. Generating your infographic…” | `finalize_design_blueprint` → `lockedBlueprint` → pipeline compile stream |

**User freedom:**

- Ask clarifying questions back to the AI.
- Challenge or reorder sections in natural language.
- Say “recommend for me” and let the AI decide defaults (must **state** assumptions in chat).
- Abort or start a new session.

**Generate button behavior:**

- Disabled (or shows “Continue strategy chat”) until `draftBlueprint.approval.status === "locked"`.
- After lock, same compile/progress UI as today (`PipelineAssistantMessage`, layout events).

---

#### Conversational behaviors (LLM-driven, not hardcoded flows)

The agent follows **behaviors** enforced by system prompt + tools, not fixed question lists:

| Behavior | Rule |
|----------|------|
| **Sufficiency check** | On every turn, assess: Do I know goal, audience, depth, scope, and constraints? If not, ask the **minimum** questions needed (wording chosen by the model). |
| **No premature lock** | Do not call `finalize_design_blueprint` until the user clearly approves the structure. |
| **Propose when ready** | When sufficient, present a clear **outline** (sections + patterns + canvas budget) before asking for approval. |
| **Bidirectional** | User questions (“what if we only use 4 sections?”) get answers; only apply blueprint changes when the user wants structural changes. |
| **Transparency** | When recommending defaults, explain tradeoffs (e.g. viral vs educational). |
| **English in chat, JSON in tools** | User sees prose; blueprint updates happen through tools (`update_draft_blueprint`, `finalize_design_blueprint`). |

There is **no** requirement that the AI always asks exactly four questions about goal/audience/depth/style — those dimensions are **goals**, not a script.

---

#### Architecture (LangChain + session)

**Single SSE for Postman / full-flow testing:**  
`POST /api/agents-v2/strategy/session/run/stream` — see `docs/STRATEGY_AGENT_SSE_FULL_FLOW.md`.

```text
Frontend chat (existing)
  → POST /api/agents-v2/strategy/session/start     (optional: seed topic from first message)
  → POST /api/agents-v2/strategy/session/:id/message/stream   (SSE: assistant_delta, blueprint.updated, …)
  → POST /api/agents-v2/strategy/session/run/stream   (one connection: all messages + lock + optional ?compile=true)
  → POST /api/agents-v2/strategy/session/:id/finalize          (lock + return semanticSpec + compile requestId)

Backend
  strategySession.store     ← transcript + draftBlueprint + gatheredContext
  createStrategyInterviewAgent()   ← LangChain createAgent, tools, system prompt
  streamStrategyInterview()        ← invokes agent with full message history per session
```

**LangChain implementation notes:**

- Use `createAgent` (same stack as Phase 2 `createStrategyAgent`) with:
  - **System prompt:** `strategyInterview.system.md` (interview + sufficiency + co-design rules above).
  - **Message history:** Full session transcript passed on each turn (`HumanMessage` / `AIMessage` from store).
  - **Tools:**
    - `update_draft_blueprint` — merge section/pattern/budget changes (partial blueprint).
    - `finalize_design_blueprint` — validate + lock + derive `SemanticLayoutSpec` (existing Phase 2 tool).
    - Optional: `record_gathered_context` — structured snapshot of what was learned (goal, audience, etc.) for artifacts/debugging.
- **No** separate “intake agent” vs “co-design agent” — one agent, behavior changes as context accumulates.
- Stream `assistant_delta` for token-style UX (match `streamContentStrategist` / plan edit chat).

**Session state** (`strategySession.store.ts`):

```typescript
{
  sessionId: string;
  userBrief: UserBrief;           // topic, bullets, canvasPreset, …
  intentRoute: IntentRoute | null;
  messages: BaseMessage[];        // LangChain history
  gatheredContext: {             // optional structured merge from conversation
    goal?: string;
    audience?: string;
    depth?: string;
    style?: string;
    assumptions?: string[];
    userNotes?: string[];
  };
  draftBlueprint: DesignBlueprint | null;
  lockedBlueprint: DesignBlueprint | null;
  semanticSpec: SemanticLayoutSpec | null;
  status: "active" | "locked" | "archived";
  createdAt, updatedAt;
}
```

Phase 3 storage: in-memory map (dev); later Prisma/Redis like content repurpose sessions.

---

#### API contract (minimal)

| Endpoint | Purpose |
|----------|---------|
| `POST .../strategy/session/start` | Create session. Body: optional `UserBrief` or `{ "message": "first user prompt" }`. Response: `sessionId`, stream URL or first assistant reply. |
| `POST .../strategy/session/:sessionId/message` | Non-streaming turn (optional). |
| `POST .../strategy/session/:sessionId/message/stream` | **Primary** — SSE events (see below). Body: `{ "message": "user text" }`. |
| `GET .../strategy/session/:sessionId` | Resume UI: transcript + `draftBlueprint` + status. |
| `POST .../strategy/session/:sessionId/finalize` | Explicit lock if user clicks “Generate” without typing “finalize”. Returns `lockedBlueprint`, `semanticSpec`, `requestId` for compile stream. |

**SSE events (extend `AgentsV2StreamEvent`):**

| Event | When |
|-------|------|
| `strategy.session.started` | Session created |
| `assistant_delta` | Streaming assistant text (existing) |
| `tool_call_started` / `tool_call_completed` | Blueprint tools (existing) |
| `blueprint.section.draft` | Section-level draft (existing) |
| `blueprint.updated` | Full `draftBlueprint` replaced/merged after a tool |
| `blueprint.locked` | Final blueprint + `semanticSpec` ready |
| `strategy.ready_to_generate` | UI may enable Generate / start compile |
| `error` | Failure |

---

#### Frontend integration (reuse existing chat)

**Target files:**

- `inforgraphics_frontend/components/ai/chatbot.tsx` — wire `handleSend` to strategy session stream **when** `generationPhase === "strategy"` (or before first compile).
- `inforgraphics_frontend/lib/agentsV2/` — add `consumeStrategySessionStream(sessionId, message, onEvent)`.
- Optional: side panel component `StrategyBlueprintPanel.tsx` — read-only summary of `draftBlueprint.sections` (id, purpose, `visualPattern`, `canvasHeightPct`) updated on `blueprint.updated`.

**UX states:**

1. **Interview** — chat only; blueprint panel optional.
2. **Draft ready** — assistant proposed structure; user can keep chatting or click **Finalize & generate**.
3. **Locked** — switch to existing pipeline stream (`PipelineAssistantMessage` + layout events).

Do **not** build a new chat UI; extend the existing conversation components.

---

#### System prompt requirements (`strategyInterview.system.md`)

Must include:

- Role: Strategy Interview Architect for LinkedIn infographics.
- Analyze user prompt for sufficiency; ask **dynamic** follow-up questions.
- When sufficient, propose section outline with `visualPattern` per section.
- Accept user edits and questions; use tools to update blueprint.
- Never output HTML/templates/grid coordinates.
- Never finalize without explicit user approval.
- Encourage user to ask “why” and suggest alternatives.

Must **not** include:

- Fixed numbered questionnaire that must always be asked verbatim.
- Instruction to skip conversation and immediately lock blueprint.

---

#### Implementation checklist (Phase 3) ✅

**Backend**

- [x] `strategyAgent/session/strategySession.store.ts`
- [x] `strategyAgent/session/streamStrategyInterviewTurn.ts` (SSE per message)
- [x] `strategyAgent/routes/strategyInterview.routes.ts`
- [x] `strategyAgent/prompts/strategyInterview.system.md`
- [x] `strategyAgent/tools/updateDraftBlueprint.tool.ts` (patch/merge draft)
- [x] `strategyAgent/tools/recordGatheredContext.tool.ts`
- [x] Reuse `finalizeDesignBlueprint.tool.ts` for lock (interview mode emits `blueprint.locked`)
- [x] `strategyAgent/agent/createStrategyInterviewAgent.ts`
- [x] Extend `pipeline.events.ts` with `blueprint.updated`, `blueprint.locked`, `strategy.session.started`, `strategy.ready_to_generate`
- [x] Wire routes under `/api/agents-v2/strategy/session/*`
- [x] `compile/stream` uses locked blueprint via `streamPostDesignPipeline({ skipStrategy })`

**Frontend**

- [x] `lib/api/strategySessionStream.ts`
- [x] `stores/strategySessionStore.ts` + chatbot interview → compile flow
- [x] `StrategyInterviewMessage` draft summary + pipeline view on compile
- [x] Auto-compile on `strategy.ready_to_generate` after user approves in chat

**Tests**

- [x] Session store + finalize smoke (`strategyInterview.test.ts`)
- [ ] Multi-turn LLM snapshots (optional; requires API key in CI)

---

#### Definition of done (Phase 3)

- User can complete infographic planning **entirely in chat** without hardcoded forms.
- AI questions are **contextual** (generated per prompt), not a fixed script.
- User can negotiate structure across multiple turns.
- Blueprint stays `draft` until explicit approval, then `locked`.
- Locked blueprint drives existing Phase 2 pipeline (semantic spec → layout → compile).
- Existing chat UI streams assistant text and tool progress.

**Deliverable:** Design Agreement System — interview in chat, lock blueprint, then generate.

---

### Phase 4 — Critic + conditional revision loop (optional, 3–5 days)

Goal: improve quality without raising costs for every run.

Implement:

- critic scoring endpoint or node
- only invoke if:
  - spec/blueprint triggers heuristic warnings (density risk, low variety, section repetition)
  - or quality score below threshold

Outputs:

- `score`
- `issues[]` with references to blueprint section IDs and actionable fixes

---

## 5) What Becomes Deterministic Code (Non-LLM)

Per the architecture review, these should be code-owned:

- Pattern → template filtering
- Row/height calculations and budgeting
- Slot validation
- CSS generation rules (mostly)
- Layout enforcement (no overlaps, spacing budgets, min readable sizes)

The Strategy Agent must output constraints that make deterministic execution possible.

---

## 6) Minimal “Definition Of Done” For The Strategy Agent Upgrade

The upgrade is successful when:

- The strategy output includes explicit:
  - `visualPattern` per section
  - `priority` and `densityTarget`
  - enforceable `layoutRules` + `constraints`
- Downstream stages do not invent structure; they only execute.
- Template repetition decreases because patterns drive selection.
- **Phase 3:** User plans the infographic in **chat** (dynamic AI questions, free-form replies, structural edits in conversation) before blueprint lock and generation.

---

## 7) Concrete File-Level Checklist

### Add

- `src/modules/agentsV2/shared/contracts/designBlueprint.schema.ts`
- `src/modules/agentsV2/strategyAgent/services/blueprintToSemanticSpec.ts`
- `src/modules/agentsV2/strategyAgent/session/strategySession.store.ts`
- `src/modules/agentsV2/strategyAgent/tools/finalizeDesignBlueprint.tool.ts`
- `src/modules/agentsV2/strategyAgent/tools/emitBlueprintDraft.tool.ts`

### Update

- `src/modules/agentsV2/shared/state/pipelineState.ts` (add `designBlueprint`)
- `src/modules/agentsV2/pipeline/graph.ts` (use strategy node instead of content strategist node)
- `src/modules/agentsV2/strategyAgent/nodes/strategyAgent.node.ts` (finalize blueprint; derive semantic spec)
- `src/modules/agentsV2/routes/agentsV2.routes.ts` (new session endpoints)
- `src/modules/agentsV2/strategyAgent/prompts/*` (multi-mode prompt)

### Keep (for now)

- `SemanticLayoutSpec` and `layoutPlanner` as downstream compatibility targets.

---

## 8) Notes On Reuse vs Rewrite

You already have a rich decision schema in:

- `src/modules/agents/contentStrategist/schemas/strategistHandoff.schema.ts`

If you want the fastest path:

- Adapt that structure into `agentsV2/shared/contracts/designBlueprint.schema.ts`
  - Keep only what you can enforce downstream
  - Remove any fields that reintroduce prose-based ambiguity

---

## 9) Recommended Sequencing For Engineers

1. Implement the new blueprint schema + transformer (Phase 1)
2. Wire strategy into graph (Phase 2)
3. Add session endpoints + store (Phase 3)
4. Add critic loop (Phase 4, optional)

This sequencing keeps the pipeline working end-to-end while you upgrade the decision layer.

