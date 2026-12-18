# Infographics Two-Agent System — Implementation Guide

This document explains **how to implement** the Agent 1 + Agent 2 pipeline described in:

- `Inforgraphics agentic_behavior.txt` (product thinking flow — preserved in prompts)
- `INFOGRAPHICS_AI_AGENT_PLAN.md` (architecture summary)
- `docs/infographics/agents/AGENT1_CONTENT_STRATEGIST_PROMPT.md` (Agent 1 full system prompt)
- `docs/infographics/agents/AGENT2_LAYOUT_COMPILER_PROMPT.md` (Agent 2 full system prompt)

**Goal:** User prompt → Strategist Handoff → LayoutDocument → `compileLayoutDocument` → canvas.

---

## 1. Why two agents (decision record)

| Approach | Verdict |
|----------|---------|
| Single ReAct agent (copy + layout + icons) | Too brittle; schema drift |
| **Agent 1 strategist + Agent 2 compiler** | **Recommended** — matches designer workflow |
| Agent 1 only + hardcoded archetypes | OK for Phase 1 bootstrap only |

Agent 1 thinks like a **professional information designer** (meaning, story, copy, row budgets, palette/fonts).

Agent 2 thinks like a **spatial compiler** (grid placement, cards, icons, validation).

The **engine** never calls an LLM.

---

## 2. End-to-end pipeline

```mermaid
sequenceDiagram
  participant U as User
  participant API as Orchestrator API
  participant A1 as Agent 1 ReAct
  participant A2 as Agent 2 ReAct
  participant V as Validator
  participant E as compileLayoutDocument
  participant FE as Frontend Canvas

  U->>API: prompt + optional post type
  API->>A1: brief
  A1->>A1: tools presets fonts icons
  A1->>API: StrategistHandoff JSON
  API->>A2: handoff package
  A2->>A2: search_icons place grid
  A2->>V: LayoutDocument draft
  V-->>A2: errors or OK
  A2->>API: LayoutDocument + chatSummary
  API->>E: compile + theme from UI
  E->>FE: RenderDocument
  FE->>U: preview
```

---

## 3. Repository map (current vs target)

| Concern | Current location | Target |
|---------|------------------|--------|
| Layout JSON schema | `inforgraphics_frontend/types/layoutDocument.ts` | Source of truth (share with backend) |
| Compiler | `inforgraphics_frontend/lib/layout/compileDocument.ts` | Same; backend may duplicate or call shared package |
| Sample fixture | `inforgraphics_frontend/public/fixtures/layout-document.sample.json` | Golden test + few-shots for Agent 2 |
| Color presets | `inforgraphics_frontend/public/color_presets.json` | Agent 1 tool |
| Font combos | `inforgraphics_frontend/public/font_combos.json` | Agent 1 tool |
| Icons server | `icons-server` + `NEXT_PUBLIC_ICON_SERVER_BASE_URL` | Agent 2 `search_icons` |
| Content planner (legacy) | `inforgraphics_backend/.../contentPlanner/` | Replace with Agent 1 handoff |
| Archetype layout (legacy) | `inforgraphics_backend/.../layoutEngine/archetypes.ts` | Deprecate after Agent 2 live |
| Theme at compile | `designThemeStore`, `designFontStore` | UI overrides; optional merge from handoff |
| Agent prompts | `docs/infographics/agents/*.md` | Load as system strings in code |

---

## 4. Orchestrator (LangGraph, deterministic)

**Not** a ReAct agent. A state machine.

### 4.1 Suggested file layout

```
inforgraphics_backend/src/modules/agents/
  orchestrator/
    graph.ts
    state.ts
    nodes/
      normalizeBrief.ts
      runAgent1.ts
      runAgent2.ts
      validateHandoff.ts
      validateLayout.ts
      compile.ts
  contentStrategist/
    agent.ts          # ReAct + tools
    prompts.ts        # reads AGENT1_*.md
  layoutCompiler/
    agent.ts          # ReAct + tools
    prompts.ts        # reads AGENT2_*.md
  shared/
    schemas/
      strategistHandoff.schema.ts
      layoutDocument.schema.ts
    validation/
      gridConstraints.ts
```

### 4.2 State object

```ts
type OrchestratorState = {
  brief: UserBrief;
  handoff: StrategistHandoff | null;
  layoutDocument: LayoutDocument | null;
  renderDocument: RenderDocument | null;
  agent1ChatSummary: string | null;
  agent2ChatSummary: string | null;
  errors: string[];
  repairCount: number;
};
```

### 4.3 Routing

| Condition | Action |
|-----------|--------|
| Handoff invalid | Retry Agent 1 once → fallback template handoff |
| Layout invalid & repairCount < 2 | Re-run Agent 2 with error list |
| Layout invalid & repairCount ≥ 2 | Use fixture fallback + handoff copy injection |
| Success | `compileLayoutDocument` |

**Never** re-run Agent 1 during layout repair (prevents copy/layout drift).

---

## 5. Agent 1 implementation

### 5.1 Prompt loading

Load entire contents of `AGENT1_CONTENT_STRATEGIST_PROMPT.md` as the **system message** (no template variables). User message = stringified brief JSON.

### 5.2 Tools to implement

| Tool | Implementation notes |
|------|----------------------|
| `list_color_presets` | Read `color_presets.json`; return id, name, category, sample colors |
| `select_color_preset` | Validate id exists; store in agent state |
| `list_font_combos` | Read `font_combos.json` |
| `select_font_combo` | Validate id |
| `suggest_icons` | Proxy to icons-server search; **filter single prefix** |
| `finalize_strategist_handoff` | Zod parse `StrategistHandoff`; return to orchestrator |

### 5.3 ReAct loop

- Model: structured tool use (OpenAI / Anthropic via LangChain)
- Max iterations: 12
- Stop when `finalize_strategist_handoff` succeeds

### 5.4 Handoff schema (Zod)

Implement every field from Agent 1 prompt Part H:

- `thinkingTrace`
- `canvasPreset`, `title`, `designSystem`
- `globalGridPlan` (columns 12, rows 24)
- `sections[]` with `rowSpanHint`, `blocks[]`, `nestedSections[]`
- `iconCollectionLock`
- `chatSummary`

### 5.5 Frontend integration

- **Generate** button → `POST /api/generate` or split `POST /api/generate/plan` for review UI
- Show `chatSummary` in right drawer
- Optional plan review cards (reuse `SectionPlanCard` pattern)
- On approve → Agent 2 or full pipeline

Apply `designSystem.colorPresetId` / `fontComboId` to `designThemeStore` / `designFontStore` when handoff arrives.

---

## 6. Agent 2 implementation

### 6.1 Prompt loading

Load entire `AGENT2_LAYOUT_COMPILER_PROMPT.md` as system message. User message = full Strategist Handoff JSON.

### 6.2 Tools to implement

| Tool | Implementation notes |
|------|----------------------|
| `get_layout_schema_rules` | Return markdown summary from Part E of prompt (cached) |
| `get_pattern_template` | Return JSON snippet from `fixtures/` by pattern id |
| `list_icon_collections` | icons-server `/collections` |
| `search_icons` | icons-server search; enforce prefix param |
| `validate_layout_document` | Zod + `gridConstraints.ts` |
| `finalize_layout_document` | Parse JSON; store in state |

### 6.3 Grid constraint checker (`gridConstraints.ts`)

For each parent node with `subgrid`:

1. Every child has `grid`  
2. Bounds check (1-based)  
3. Pairwise overlap test on siblings  
4. Sum top-level section `rowSpan` ≤ 24  
5. Cards have ≥1 child  
6. Text components have `content`  

Return `{ ok: boolean, errors: string[] }` actionable for repair.

### 6.4 Icon consistency

After finalize, scan all `icon.prefix` values; if any ≠ `handoff.iconCollectionLock.prefix`, fail validation.

### 6.5 ReAct loop

- Max iterations: 20 (layout is multi-step)
- Encourage: allocate sections → place hero → place cards → validate → finalize

---

## 7. Grid system reference (engine truth)

This is what both agents must align with (already implemented in frontend).

### 7.1 Canvas

| Field | Default |
|-------|---------|
| columns | 12 |
| rows | 24 |
| gutter | 24px |
| safeArea | 20px |

### 7.2 Coordinate system

```
root (stack, subgrid 12×24)
 └── section (grid on root, subgrid = rowSpan)
      ├── component (grid on section subgrid)
      ├── card (grid on section subgrid)
      │    └── component children (grid on implicit card subgrid)
      └── section nested (grid inside parent section)
```

### 7.3 Compilation (`compileDocument.ts`)

- `gridToRect(parent, placement)` → pixel bbox  
- Cards via `resolveCardFrame()` → background shape + padded inner subgrid  
- Text via `resolveTextRenderStyles()` → fontSize from cell  
- Icons via `resolveIconRenderStyles()` → theme primary default  
- Output `RenderDocument` for `CanvasRenderer`

### 7.4 Visual grid overlay

`GridOverlay.tsx` draws 12×24 lines inside **content box** (after safe area)—for user debug only.

---

## 8. Design tokens (palette & fonts)

| Source | Applied when |
|--------|--------------|
| Agent 1 handoff `designSystem` | Auto-select in UI on generate (recommended) |
| User sidebar override | `designThemeStore` / `designFontStore` wins at compile |
| Layout JSON explicit colors | Discouraged; engine tints cards at compile |

Flow:

1. Agent 1 picks preset IDs via tools  
2. Orchestrator maps IDs → full token objects  
3. Frontend stores apply before `recompile()`  
4. `compileLayoutDocument(doc, { designTheme, designFonts })`  

---

## 9. API contract

### `POST /api/generate`

**Request**

```json
{
  "topic": "AI replaces repetitive work",
  "audience": "LinkedIn professionals",
  "tone": "professional",
  "bullets": ["..."],
  "canvasPreset": null
}
```

**Response**

```json
{
  "handoff": { },
  "layoutDocument": { },
  "renderDocument": { },
  "warnings": [],
  "chatSummary": "..."
}
```

### `POST /api/compile`

Layout only (no LLM): `{ "layoutDocument": { ... } }` → `{ "renderDocument", "warnings" }`.

---

## 10. Mapping `agentic_behavior.txt` → implementation

| Section in behavior file | Owner | Artifact |
|--------------------------|-------|----------|
| Core thinking model | Agent 1 | `thinkingTrace` |
| Input interpretation | Agent 1 | `meaning.*` |
| Intent classification | Agent 1 | `primaryIntent` |
| Information shaping | Agent 1 | chunks → `blocks` |
| Story structure | Agent 1 | `storyStructure` |
| Story flow | Agent 1 | `narrativeFlow` |
| Visual priority L1/L2/L3 | Agent 1 | `block.priority` |
| Layout selection logic | Agent 1 | `layoutPatternId` |
| Visual system color/font | Agent 1 | tools + `designSystem` |
| Component selection | Agent 1 | `blockType` |
| Spacing / read flow | Agent 1 | `rowSpanHint`, `spacingDensity` |
| Block-first exact content | Agent 1 | `block.content` |
| Canvas setup / grid | Agent 1 | `globalGridPlan`; Agent 2 | `LayoutDocument` |
| Safe margins | Both | handoff safeArea + canvas |
| Drawing / spatial thinking | Agent 2 | `grid` placement |
| Icon search + consistency | Agent 2 | tools |
| Alignment rules | Agent 2 | typography textAlign |
| JSON validator | Orchestrator | `validate_layout_document` tool + post-finalize |
| Chat summary | Both | `chatSummary` |

Nothing from the behavior file is dropped—Agent 1 prompt contains steps 0–11 + canvas; Agent 2 contains execution + JSON rules.

---

## 11. Examples & fixtures strategy

| File | Use |
|------|-----|
| `layout-document.sample.json` | Golden compile test; Agent 2 few-shot |
| `patterns/hero_stats.json` | `get_pattern_template("hero_title_subtitle_stats")` |
| `patterns/comparison_arrow.json` | comparison pattern |
| Handoff examples in Agent 1 prompt | Agent 1 few-shot in user msg (optional) |

Add snapshot tests:

```bash
compileLayoutDocument(fixture) → no warnings
gridConstraints(fixture) → ok
```

---

## 12. Phased delivery

| Phase | Deliverable |
|-------|-------------|
| **P1** | Zod schemas + grid validator + `POST /api/compile` |
| **P2** | Agent 1 ReAct + handoff + plan review UI |
| **P3** | Agent 2 ReAct + full generate pipeline |
| **P4** | Pattern template library (6 patterns) |
| **P5** | Chat drawer wired to orchestrator streaming |
| **P6** | RAG / notes tools on Agent 1 (optional) |

---

## 13. Prompt maintenance

- Prompts are **self-contained markdown** (no `{{variable}}` templates).  
- At runtime: `readFileSync('docs/infographics/agents/AGENT1_....md', 'utf8')` as system prompt.  
- User content = JSON only.  
- Version prompts with `promptVersion: "2026-05-22"` in orchestrator logs when debugging.

---

## 14. Reliability checklist

- [ ] Agent 1 cannot emit grid coordinates (schema reject)  
- [ ] Agent 2 cannot emit pixels (schema reject)  
- [ ] Row sum ≤ 24 enforced  
- [ ] Icon prefix locked  
- [ ] Validator runs on every finalize  
- [ ] Repair loop only on Agent 2  
- [ ] Fallback fixture when LLM off (`OPENAI_API_KEY` missing)  
- [ ] Theme/fonts applied after generate  
- [ ] Golden fixture compiles in CI  

---

## 15. Quick reference links

| Document | Purpose |
|----------|---------|
| [AGENT1_CONTENT_STRATEGIST_PROMPT.md](./AGENT1_CONTENT_STRATEGIST_PROMPT.md) | Copy into Agent 1 system prompt |
| [AGENT2_LAYOUT_COMPILER_PROMPT.md](./AGENT2_LAYOUT_COMPILER_PROMPT.md) | Copy into Agent 2 system prompt |
| [INFOGRAPHICS_AI_AGENT_PLAN.md](../../../INFOGRAPHICS_AI_AGENT_PLAN.md) | Short architecture |
| [Inforgraphics agentic_behavior.txt](../../../Inforgraphics%20agentic_behavior.txt) | Original product thinking |

---

*Implementation guide v1.0 — aligned with 12×24 grid, LayoutDocument schema, and existing frontend compiler.*
