# Infographic Agent Architecture — Full System Reference

> **Purpose:** Single source of truth for how the Naplinc infographic agent system works today, what each stage produces, what is implemented, and what remains.  
> **Aligned with:** `inforgraphic_agent_overview.txt` (Strategy Interview + 3-agent vision)  
> **Last updated:** June 2026

---

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Vision vs current reality](#2-vision-vs-current-reality)
3. [Primary user flow (what runs in production UI)](#3-primary-user-flow-what-runs-in-production-ui)
4. [Agent-by-agent reference](#4-agent-by-agent-reference)
5. [Artifacts & contracts](#5-artifacts--contracts)
6. [SSE event protocol](#6-sse-event-protocol)
7. [Frontend integration](#7-frontend-integration)
8. [API endpoints](#8-api-endpoints)
9. [Secondary pipeline (LangGraph grid path)](#9-secondary-pipeline-langgraph-grid-path)
10. [Implementation status matrix](#10-implementation-status-matrix)
11. [Known gaps & risks](#11-known-gaps--risks)
12. [Recommended next steps](#12-recommended-next-steps)

---

## 1. Executive summary

The infographic system is a **multi-agent, SSE-streamed pipeline** that turns a user brief into a composed **HTML + CSS** document rendered in a fixed-size LinkedIn canvas iframe.

### What works end-to-end today

| Stage | Status |
|-------|--------|
| **Agent 1 — Strategy Interview** (chat co-design) | ✅ Implemented |
| **Design Blueprint contract** (machine-consumable spec) | ✅ Implemented |
| **Wireframe preview** (gray-box canvas agreement) | ✅ Implemented |
| **Blueprint lock + auto-compile** | ✅ Implemented |
| **Body Composer** (template selection + HTML/CSS) | ✅ Implemented |
| **Final composed document** on canvas | ✅ Implemented |
| **LangGraph spatial pipeline** (grid layout path) | ✅ Implemented (alternate path) |
| **Validator engine** | ✅ Implemented |
| **Critic / revision loop** | ❌ Not implemented |
| **Dedicated Agent 2 content generator** | ⚠️ Partial (fallback overlay) |
| **Persistent strategy sessions** | ❌ In-memory only |

### Architectural principle

> **Earlier agents decide; later agents execute.**  
> Quality depends on how well Agent 1 locks structure — not on how eloquently it writes prose.

---

## 2. Vision vs current reality

The overview document (`inforgraphic_agent_overview.txt`) defines three conceptual agents:

| Overview agent | Role | Current implementation |
|----------------|------|------------------------|
| **Agent 1 — Strategy Architect** | Interview, negotiate structure, lock blueprint | `createStrategyInterviewAgent` + session API + `DesignBlueprint` |
| **Agent 2 — Content & Blueprint Generator** | Generate section content under locked constraints | ⚠️ `designBlueprintToContentPlan()` overlays blueprint onto a **fallback** plan; Body Composer still generates most content |
| **Agent 3 — Composer** | Template selection, slot binding, HTML/CSS | `streamBodyComposer` + `composePostDocument` |

The codebase also contains **additional infrastructure agents** not named in the overview:

| Internal agent | Role |
|----------------|------|
| **Intent Router** | Classifies brief → story archetype + routing hints |
| **Layout Planner** | `SemanticLayoutSpec` → `SpatialBlueprint` (grid zones) |
| **Spatial Compiler** | Per-section `LayoutPatch` generation |
| **Validator Engine** | Deterministic layout validation + auto-recover |
| **Layout Compiler** (legacy) | Strategist handoff → `LayoutDocument` (grid) |

---

## 3. Primary user flow (what runs in production UI)

This is the path used when a user chats in the infographic editor.

```mermaid
flowchart TD
  User[User types in chatbot] --> Chatbot[chatbot.tsx]
  Chatbot --> Store[strategySessionStore]
  Store --> Start[POST /strategy/session/start]
  Store --> Msg[POST /strategy/session/:id/message/stream]

  Msg --> Agent1[Strategy Interview Agent]
  Agent1 --> Intake[Phase 1: Intake — ask questions]
  Agent1 --> CoDesign[Phase 2: Co-design — emit wireframe]
  Agent1 --> Lock[Phase 3: Lock — finalize_design_blueprint]

  CoDesign --> Wireframe[strategy.wireframe.ready]
  Wireframe --> Canvas[Gray wireframe on HTML canvas]
  Wireframe --> Panel[AgreementSectionsPanel in chat]

  Lock --> Ready[strategy.ready_to_generate]
  Ready --> Compile[POST /strategy/session/:id/compile/stream]

  Compile --> B2C[designBlueprintToContentPlan]
  B2C --> Body[Body Composer Agent]
  Body --> Doc[composition.document.ready]
  Doc --> Final[Final infographic HTML/CSS on canvas]
```

### Step-by-step

| Step | User action | System behavior |
|------|-------------|-----------------|
| 1 | Describes infographic topic | Session created; phase = `interview` |
| 2 | Answers clarifying questions | Agent asks **one question per turn**; records context via `record_gathered_context` |
| 3 | Provides enough context | Agent calls `emit_strategy_wireframe` — sections appear in chat + gray wireframe on canvas |
| 4 | Requests edits ("remove CTA", "more stats") | Agent revises wireframe in same turn |
| 5 | Approves ("looks good", "finalize") | Agent calls `finalize_design_blueprint` → `blueprint.locked` |
| 6 | — (automatic) | Frontend auto-starts compile on `strategy.ready_to_generate` |
| 7 | Watches progress | `PipelineAssistantMessage` shows compile events; canvas updates with final design |

### Three operating modes (Agent 1)

Enforced by `strategyInterview.system.md` (prompt-driven, not a hardcoded state machine):

| Mode | Trigger | Behavior |
|------|---------|----------|
| **Intake** | Vague / incomplete input | Ask contextual questions; **no** wireframe yet |
| **Co-design** | Enough signal gathered | Propose structure via wireframe tool; user iterates |
| **Final lock** | Explicit user approval | Lock `DesignBlueprint`; hand off to compile |

---

## 4. Agent-by-agent reference

### Agent 1 — Strategy Interview Architect

| | |
|--|--|
| **Status** | ✅ **Implemented** (primary UX path) |
| **Backend** | `inforgraphics_backend/src/modules/agentsV2/strategyAgent/` |
| **Agent factory** | `createStrategyInterviewAgent.ts` |
| **System prompt** | `prompts/strategyInterview.system.md` |
| **Also exists** | One-shot `createStrategyAgent.ts` + `strategyAgentNode` (LangGraph, no chat) |

#### Responsibilities

- Run a structured design **interview** (not single-shot generation)
- Extract intent: goal, audience, depth, style
- Propose section hierarchy + narrative flow
- Assign visual patterns (internal — hidden from user chat)
- Negotiate structure with user across multiple turns
- **Only agent that talks to the user** during strategy phase
- Does **not** produce final designed infographic

#### Tools

| Tool | Purpose |
|------|---------|
| `record_gathered_context` | Persist learned goal/audience/depth/style |
| `emit_strategy_wireframe` | User-facing structure proposal (sections + gray HTML/CSS) |
| `update_draft_blueprint` | Merge partial blueprint changes |
| `emit_blueprint_section_draft` | Section-level draft (pipeline mode) |
| `finalize_design_blueprint` | Validate + lock blueprint + derive semantic spec |

#### Inputs

```typescript
// Session start
{
  topic?: string;
  message?: string;        // first user prompt
  audience?: string;
  tone?: string;
  bullets?: string[];
  canvasPreset?: "linkedin_1_1" | "linkedin_4_5";
}

// Per-turn message
{ message: string }
```

#### Outputs

| Output | Consumer | Description |
|--------|----------|-------------|
| **Assistant chat text** | Chat UI | Short prose (1–2 sentences); no section lists in chat |
| **`StrategyAgreementSection[]`** | `AgreementSectionsPanel` | Section titles + bullets for user review |
| **`StrategyWireframeDocument`** | HTML canvas | Gray-box `bodyHtml` + `css` preview |
| **`gatheredContext`** | Session store (internal) | Structured facts from conversation |
| **`DesignBlueprint` (draft)** | Session + SSE `blueprint.updated` | Machine contract with visual patterns |
| **`DesignBlueprint` (locked)** | Compile pipeline | Final approved spec |
| **`SemanticLayoutSpec`** | Layout planner / downstream | Derived via `blueprintToSemanticSpec()` |
| **`ContentPlan`** | Body Composer | Derived via `designBlueprintToContentPlan()` |

---

### Agent 1b — Strategy Architect (one-shot / LangGraph)

| | |
|--|--|
| **Status** | ✅ Implemented (API / tests; not primary UI) |
| **Entry** | `POST /api/agents-v2/strategy/run` or LangGraph `strategyAgent` node |
| **Prompt** | `prompts/strategyArchitect.system.md` |

#### Inputs

`UserBrief` — topic, audience, tone, bullets, canvasPreset

#### Outputs

- `DesignBlueprint`
- `SemanticLayoutSpec` (via `blueprintToSemanticSpec`)
- Optionally full LangGraph state: `SpatialBlueprint`, `LayoutDocument`

Used when strategy runs without chat (Postman, tests, or `streamPostDesignPipeline` without `skipStrategy`).

---

### Agent 2 — Content & Blueprint Generator (overview vision)

| | |
|--|--|
| **Status** | ⚠️ **Partially implemented** |
| **Current behavior** | `designBlueprintToContentPlan()` builds a plan from **fallback structure** and overlays blueprint `purpose` + `visualPattern` |
| **Gap** | No dedicated LLM agent that generates rich section content strictly under blueprint constraints |

#### Intended responsibilities (from overview)

- Generate actual section content under locked blueprint
- Create visual instructions per section
- Set density targets per section
- Produce complete design blueprint content (no HTML)

#### Current bridge

```typescript
// designBlueprintToContentPlan.ts
// Uses buildFallbackContentPlanForBrief() then overlays:
// - blueprint.title
// - section.purpose
// - section.visualPattern → layoutIntent
```

#### Inputs

- Locked `DesignBlueprint`
- `UserBrief`

#### Outputs

- `ContentPlan` (schema v2) — bands: header / body / footer, sections with purposes and layout intents

---

### Agent 3 — Composer (Body Composer + template system)

| | |
|--|--|
| **Status** | ✅ **Implemented** |
| **Backend** | `inforgraphics_backend/src/modules/agents/bodyComposer/` |
| **Orchestrator** | `streamBodyComposer.ts` → `streamPostDesignPipeline.ts` |

#### Responsibilities

- Select templates (cards, diagrams, headers, footers) from catalog
- Preview template fragments via tools
- Bind content slots
- Assemble `PostDesignSpec`
- Validate body HTML/CSS
- Compose final artboard document

#### Inputs

```typescript
{ contentPlan: ContentPlan }
```

#### Outputs

| Output | Description |
|--------|-------------|
| **`PostDesignSpec`** | Selected templates, slot bindings, theme (palette + fonts), body structure |
| **`composition.document.ready`** | Final `{ html, css }` artboard document |
| **SSE tool events** | `template.selected`, `template.preview.completed`, `body.assembly.completed`, etc. |

#### Template composition

- Header/footer/body fragments merged by `composePostDocument.ts`
- Canvas presets: `linkedin_1_1` (1080×1080), `linkedin_4_5` (1080×1350)

---

### Supporting: Intent Router

| | |
|--|--|
| **Status** | ✅ Implemented |
| **File** | `intentRouter/intentRouter.node.ts` |

#### Input

`UserBrief`

#### Output

`IntentRoute` — story archetype, routing hints used by strategy agent and fallback builders

---

### Supporting: Layout Planner (LangGraph path)

| | |
|--|--|
| **Status** | ✅ Implemented |
| **File** | `layoutPlanner/` |

#### Input

`SemanticLayoutSpec` + `IntentRoute`

#### Output

`SpatialBlueprint` — root zones, nested bands, visual weight, scan flow (no text/cards)

---

### Supporting: Spatial Compiler (LangGraph path)

| | |
|--|--|
| **Status** | ✅ Implemented |
| **File** | `spatialCompiler/` |

#### Flow

1. `createLayoutScaffold` — empty `LayoutDocument` shell
2. `sectionScheduler` — plan per-section compile jobs
3. `spatialCompilerWorker` — LLM or deterministic patch per section
4. `patchMerger` — merge patches into document

#### Input

`SemanticLayoutSpec` + `SpatialBlueprint`

#### Output

`LayoutDocument` — grid-based layout tree for frontend `compileLayoutDocument()`

> **Note:** The primary UI compile path uses **Body Composer** (template/HTML), not this grid path. Both exist in the codebase.

---

### Supporting: Validator Engine

| | |
|--|--|
| **Status** | ✅ Implemented |
| **File** | `validatorEngine/` |

#### Input

`LayoutDocument` + validation mode (`section` | `full`)

#### Output

```typescript
{ valid, errors[], warnings[], fixes[] }
```

Deterministic — no LLM. Used in spatial compile orchestrator with auto-recover.

---

### Optional: Critic Agent (overview Agent 4)

| | |
|--|--|
| **Status** | ❌ **Not implemented** |
| **Planned trigger** | Low quality score, density warnings, section repetition |

#### Intended output

```typescript
{ score: number, issues: string[] }
```

Would trigger conditional revision loop — documented in `STRATEGY_AGENT_IMPLEMENTATION.md` Phase 4.

---

## 5. Artifacts & contracts

### Contract flow (primary path)

```
UserBrief
    ↓
[Agent 1 Interview]
    ↓
StrategyWireframeDocument ──────→ User review (chat + canvas)
DesignBlueprint (draft/locked) ─→ Machine contract
    ↓ blueprintToSemanticSpec()
SemanticLayoutSpec ─────────────→ Layout planner (alternate path)
    ↓ designBlueprintToContentPlan()
ContentPlan ────────────────────→ Body Composer
    ↓
PostDesignSpec
    ↓ composePostDocument()
{ html, css } ──────────────────→ Frontend canvas
```

### DesignBlueprint (critical contract)

**Schema:** `agentsV2/shared/contracts/designBlueprint.schema.ts`

```typescript
{
  version: 1,
  title: string,
  archetypeId: string,
  intent: {
    goal: "educate" | "viral" | "authority" | "conversion",
    audience: string,
    depth: "overview" | "tactical" | "deep",
    style: "minimal_clean" | "dense_information_rich" | "bold_viral",
    coreMessage?: string
  },
  narrativeFlow: string[],          // ordered section IDs
  sections: [{
    id, role, purpose,
    visualPattern,                   // enum — drives template routing
    priority, densityTarget,
    canvasHeightPct?,
    components[], layoutRules[],
    constraints: { maxLines?, maxItems?, mustInclude[], mustAvoid[] },
    visualIntent?: { focus, readingFlow }
  }],
  budget: {
    canvasPreset,
    distribution: { hook, body, cta },  // percentages
    densityStrategy: "balanced" | "top_heavy" | "bottom_heavy"
  },
  approval: {
    status: "draft" | "needs_user_input" | "locked",
    iterations, userOverrides[]
  }
}
```

**Visual pattern enum:** `hero_statement`, `stat_highlight`, `two_column_comparison`, `step_by_step_vertical`, `timeline_flow`, `grid_cards`, `framework_blocks`, `grouped_catalog`, `footer_cta`

### StrategyWireframeDocument (user-facing agreement)

**Schema:** `agentsV2/shared/contracts/strategyAgreement.schema.ts`

```typescript
{
  title?: string,
  sections: [{
    id, title, bullets[],
    layout: "heading" | "full_width" | "two_column" | "three_column" | "footer",
    columns?, heightPct?
  }],
  html: string,    // gray-box wireframe fragment
  css: string,
  chatSummary?: string
}
```

### ContentPlan

**Schema:** `agents/contentStrategist/schemas/contentPlan.schema.ts`

Sections with `band` (header/body/footer), `purpose`, `layoutIntent`, content blocks.

### PostDesignSpec

**Schema:** `agents/bodyComposer/schemas/postDesignSpec.schema.ts`

Template selections, slot values, theme IDs, assembled body HTML/CSS fragments.

---

## 6. SSE event protocol

### Strategy interview events

| Event | When |
|-------|------|
| `strategy.session.started` | Session created |
| `strategy.turn.started` / `strategy.turn.complete` | Per chat turn |
| `assistant_delta` | Streaming assistant text |
| `tool_call_started` / `tool_call_completed` | Agent tool execution |
| `strategy.wireframe.ready` | Wireframe + sections emitted |
| `blueprint.updated` | Draft blueprint merged |
| `blueprint.locked` | Blueprint finalized |
| `strategy.ready_to_generate` | UI may start compile |
| `strategy.interview.complete` | Full strategy output summary |
| `strategy.flow.started` / `strategy.flow.complete` | Full-flow test wrapper |

### Compile events

| Event | When |
|-------|------|
| `content.planned` | ContentPlan ready |
| `blueprint.complete` | Locked blueprint echoed |
| `strategy.complete` | Semantic spec echoed |
| `body.layout.planned` | Body section count |
| `template.selected` / `template.preview.completed` | Template routing |
| `post_design.ready` | PostDesignSpec assembled |
| `body.assembly.completed` | Rows/cells bound |
| `composition.document.ready` | **Final HTML + CSS** |
| `run_finished` | Pipeline complete |

**Type definitions:**  
- Backend: `agentsV2/shared/events/pipeline.events.ts`  
- Frontend: `inforgraphics_frontend/types/agentsV2Events.ts`

---

## 7. Frontend integration

### Key files

| File | Role |
|------|------|
| `components/ai/chatbot.tsx` | Routes all chat → strategy interview |
| `stores/strategySessionStore.ts` | Session state, SSE handling, auto-compile |
| `lib/api/strategySessionStream.ts` | API client for session endpoints |
| `components/infographics/generation/StrategyInterviewMessage.tsx` | Interview turn UI |
| `components/infographics/generation/PipelineAssistantMessage.tsx` | Compile progress UI |
| `lib/agentsV2/applyStrategyWireframe.ts` | Pushes wireframe to canvas |
| `stores/generationSessionStore.ts` | Compile event reducer |
| `stores/htmlCanvasSessionStore.ts` | Canvas HTML/CSS source of truth |

### Store phases

```typescript
phase: "idle" | "interview" | "compile" | "done" | "error"
```

### UX surfaces

| Surface | Content |
|---------|---------|
| **Chat** | Short assistant text during interview |
| **AgreementSectionsPanel** | Section titles + bullets from wireframe |
| **HTML canvas** | Gray wireframe → final composed document |
| **PipelineAssistantMessage** | Tool progress during compile |

### Not yet built (frontend)

- `StrategyBlueprintPanel` — read-only locked blueprint inspector
- Explicit **Finalize & Generate** button (approval is chat-only today)
- Session resume after page refresh

---

## 8. API endpoints

Base: `/api/agents-v2`

### Strategy session (primary)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/strategy/session/start` | Create session |
| GET | `/strategy/session/:id` | Session status |
| POST | `/strategy/session/:id/message/stream` | **One chat turn (SSE)** |
| POST | `/strategy/session/:id/finalize` | Force-lock blueprint |
| POST | `/strategy/session/:id/compile/stream` | Lock + compile (SSE) |
| POST | `/strategy/session/run/stream` | Full multi-turn test in one SSE |

### Strategy (one-shot)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/strategy/run` | Blocking strategy |
| POST | `/strategy/run/stream` | SSE strategy only |

### Full pipeline

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/pipeline/compile/run/stream` | Brief → ContentPlan → Body Composer → HTML |
| POST | `/layout/plan` | Spec → spatial blueprint |
| POST | `/pipeline/plan/run/stream` | Brief → spec → blueprint |

### Body composer (standalone)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/body-composer/run` | ContentPlan → PostDesignSpec + document |
| POST | `/api/body-composer/run/stream` | SSE version |

### CLI (no server)

```bash
cd inforgraphics_backend && npm run strategy:cli
```

---

## 9. Secondary pipeline (LangGraph grid path)

Used by `runStrategyPipeline()` and `POST /strategy/run` — **not** the primary chat compile path.

```mermaid
flowchart LR
  A[normalizeBrief] --> B[intentRouter]
  B --> C[strategyAgent]
  C --> D[validateBlueprint]
  D --> E[validateSpec]
  E --> F{valid?}
  F -->|yes| G[layoutPlanner]
  F -->|no| H[fallbackSpec]
  H --> G
  G --> I[createLayoutScaffold]
  I --> J[sectionScheduler]
  J --> K[spatialCompilerWorker]
  K --> L[patchMerger]
```

**Graph file:** `agentsV2/pipeline/graph.ts`

This path produces a **grid-based `LayoutDocument`**, suitable for the spatial layout editor. The chat UI compile path bypasses this and uses **template-based Body Composer** instead.

---

## 10. Implementation status matrix

### By overview phase

| Phase | Description | Status |
|-------|-------------|--------|
| Phase 0 | Artifact recorder + observability | ✅ Done |
| Phase 1 | DesignBlueprint schema + `blueprintToSemanticSpec` | ✅ Done |
| Phase 2 | Strategy agent wired into LangGraph | ✅ Done |
| Phase 3 | Strategy interview chat (co-design loop) | ✅ Done |
| Phase 4 | Critic + revision loop | ❌ Not started |

### By agent (overview model)

| Agent | Implemented | Notes |
|-------|-------------|-------|
| Agent 1 — Strategy Interview | ✅ Yes | Primary UX; 3 modes via prompt |
| Agent 1 — One-shot Strategy | ✅ Yes | API + LangGraph node |
| Agent 2 — Content Generator | ⚠️ Partial | Fallback overlay, not full LLM |
| Agent 3 — Composer | ✅ Yes | Body Composer + templates |
| Agent 4 — Critic | ❌ No | Optional in spec |

### By infrastructure component

| Component | Status |
|-----------|--------|
| Intent Router | ✅ |
| DesignBlueprint schema | ✅ |
| StrategyWireframe schema | ✅ |
| Strategy session store | ✅ (in-memory) |
| SSE streaming (interview + compile) | ✅ |
| Frontend chat integration | ✅ |
| Body Composer | ✅ |
| Template catalog + composition | ✅ |
| Layout Planner | ✅ |
| Spatial Compiler | ✅ |
| Validator Engine | ✅ |
| Layout Compiler (legacy grid) | ✅ |
| LangSmith tracing | ✅ |
| Persistent sessions (DB/Redis) | ❌ |
| StrategyBlueprintPanel UI | ❌ |
| Wireframe ↔ blueprint deterministic sync | ❌ |
| Multi-turn LLM snapshot tests | ❌ |

---

## 11. Known gaps & risks

### 1. Dual artifacts without deterministic sync

User approves the **wireframe** (`StrategyWireframeDocument`), but compile consumes **`DesignBlueprint`**. There is no code that maps wireframe sections → blueprint sections. The LLM must call both `emit_strategy_wireframe` and `finalize_design_blueprint` consistently.

**Risk:** User sees structure A; downstream executes structure B.

### 2. Weak Agent 2 bridge

`designBlueprintToContentPlan()` starts from a **fallback** content plan and only overlays `purpose` + `visualPattern`. Rich blueprint constraints (`layoutRules`, `constraints`, `components`) are not fully propagated into content generation.

**Risk:** Body Composer may ignore blueprint decisions and guess layout.

### 3. Fallback finalize

If the agent never calls `finalize_design_blueprint`, `finalizeStrategySession()` can still lock using draft or deterministic fallback blueprint.

**Risk:** Compile proceeds without true user-approved machine contract.

### 4. Two compile paths

- **Template path** (Body Composer) — used by chat UI
- **Grid path** (Spatial Compiler) — used by LangGraph API

These are not unified. Engineers must know which path a given endpoint uses.

### 5. Session persistence

Sessions live in an in-memory `Map`. Refreshing the page loses interview state.

---

## 12. Recommended next steps

Priority order for production-grade quality:

1. **Wireframe → Blueprint sync** — deterministic mapper or require blueprint tool in same turn as wireframe
2. **Real Agent 2** — LLM content generator that reads locked `DesignBlueprint` constraints strictly
3. **StrategyBlueprintPanel** — let users inspect `visualPattern`, density, layout rules before compile
4. **Explicit finalize button** — call `POST .../finalize` instead of chat-only approval
5. **Persistent sessions** — Prisma/Redis like other Naplinc chat sessions
6. **Critic loop** (optional) — score final output; trigger revision when below threshold

---

## Related documentation

| Document | Location |
|----------|----------|
| Original vision & Agent 1 spec | `inforgraphic_agent_overview.txt` |
| Strategy implementation plan | `inforgraphics_backend/docs/STRATEGY_AGENT_IMPLEMENTATION.md` |
| SSE full-flow testing | `inforgraphics_backend/docs/STRATEGY_AGENT_SSE_FULL_FLOW.md` |
| End-to-end system (pre-strategy) | `docs/infographics/SYSTEM_ARCHITECTURE.md` |
| Agents V2 README | `inforgraphics_backend/src/modules/agentsV2/README.md` |
| Body Composer | `inforgraphics_backend/src/modules/agents/bodyComposer/README.md` |
| Layout Planner | `inforgraphics_backend/src/modules/agentsV2/layoutPlanner/README.md` |
| Spatial Compiler | `inforgraphics_backend/src/modules/agentsV2/spatialCompiler/README.md` |

---

## Quick reference: who talks to whom

```
User
  ↔ Agent 1 (Strategy Interview)     [chat only]
Agent 1 → DesignBlueprint             [internal contract]
Agent 1 → StrategyWireframe           [user preview]
DesignBlueprint → ContentPlan         [deterministic bridge — partial]
ContentPlan → Agent 3 (Body Composer) [template + HTML]
Body Composer → { html, css }         [final output]
User sees final on canvas             [no agent chat during compile]
```

**Rule from overview:** Only Agent 1 negotiates with the user. Agents 2 and 3 execute silently, streaming tool progress via SSE.
