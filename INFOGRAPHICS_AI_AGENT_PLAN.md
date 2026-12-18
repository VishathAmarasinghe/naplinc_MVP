# Infographics AI Agent Architecture Plan

This document defines how Naplinc’s **AI Layout Compiler** should behave: agent count, tools, orchestration, prompts, JSON contracts, and how decisions flow into the **deterministic** render pipeline.

**Sources:** `inforgraphics_idea.txt`, `inforgraphic_saas.txt`, `INFOGRAPHICS_IMPLEMENTATION_PLAN.md`, current code in `inforgraphics_frontend` (`LayoutDocument` + `compileLayoutDocument`) and `inforgraphics_backend` (content planner + archetype layout).

---

## 1. Executive recommendation

### Do **not** use a single ReAct agent for everything (v1)

One agent that must simultaneously:

- interpret messy user intent,
- choose LinkedIn post type,
- write marketing copy,
- reason about recursive 12×24 grids,
- emit valid `LayoutDocument` JSON with cards/icons/arrows,

will **fail often** (schema drift, grid collisions, hallucinated pixels, mixed responsibilities).

### Recommended: **2 ReAct agents + thin orchestrator** (LangGraph)

| Layer | Role | Output |
|--------|------|--------|
| **Orchestrator** | State machine, validation, repair, compile | `GenerateSession` state |
| **Agent 1 — Content Strategist** | Intent, narrative, section plan, copy | `ContentPlan` + `LayoutIntent` |
| **Agent 2 — Layout Compiler** | Spatial tree only (grid placement) | `LayoutDocument` |
| **Engine (no LLM)** | Geometry, typography, theme, warnings | `RenderDocument` |

This matches both idea files (“Layer 1 content” + “Layer 2 layout”) and your current split (`contentPlanner` vs frontend `compileDocument`).

### Optional later: **3rd micro-agent** (Design)

- Palette + font combo selection from `color_presets.json` / `font_combos.json`.
- Can stay **deterministic** (rules from post type + tone) until copy quality needs LLM curation.

### When a **single** ReAct agent is acceptable

- Internal dev tool / “JSON playground” with **one** tool: `finalize_layout_json`.
- Not recommended for production generate flow.

---

## 2. North-star invariants (non-negotiable)

1. **LLM never outputs pixel geometry** — no `x`, `y`, `width`, `height`, `fontSize` in px.
2. **LLM never outputs rendered colors as law** — theme comes from `designThemeStore` / presets; layout may omit colors (engine applies theme).
3. **Single compile path** — `LayoutDocument` → `compileLayoutDocument()` → `RenderDocument` → React canvas.
4. **Grid is the coordinate system** — placement is always `colStart`, `colSpan`, `rowStart`, `rowSpan` inside a parent `subgrid`.
5. **Containers own space; components own content** — sections/frames/cards subdivide; leaves are `type: "component"`.
6. **Validate before render** — Zod + constraint checker; repair loop max 1–2 retries with error feedback.
7. **Archetypes are hints, not hardcoded backend geometry** — move from `archetypes.ts` slots to few-shot JSON patterns Agent 2 may imitate.

---

## 3. System diagram

```mermaid
flowchart TB
  subgraph input [User input]
    P[Free-text prompt]
    B[Optional bullets / URLs / notes]
    PT[Post type override 1:1 or 4:5]
  end

  subgraph orch [Orchestrator LangGraph]
    N[normalize_brief]
    C[run_content_agent]
    V1[validate_content_plan]
    L[run_layout_agent]
    V2[validate_layout_document]
    R[repair_node optional]
    X[compile_document]
  end

  subgraph a1 [Agent 1 Content Strategist ReAct]
    T1[Tools: intent, sections, copy, icons_semantic]
    O1[ContentPlan + LayoutIntent]
  end

  subgraph a2 [Agent 2 Layout Compiler ReAct]
    T2[Tools: allocate_rows, place_component, add_card, finalize_layout]
    O2[LayoutDocument JSON]
  end

  subgraph engine [Deterministic engine]
    CMP[compileLayoutDocument]
    TH[Theme + fonts from user UI]
    RD[RenderDocument]
  end

  subgraph ui [Frontend]
    CV[CanvasRenderer]
  end

  P --> N
  B --> N
  PT --> N
  N --> C
  C --> a1
  a1 --> O1
  O1 --> V1
  V1 --> L
  L --> a2
  a2 --> O2
  O2 --> V2
  V2 --> R
  R --> L
  V2 --> X
  X --> CMP
  TH --> CMP
  CMP --> RD
  RD --> CV
```

---

## 4. Agent topology comparison

| Approach | Pros | Cons | Verdict |
|----------|------|------|---------|
| **1× ReAct, all tools** | Simple deploy | Huge prompt; unreliable JSON; hard to debug | ❌ Production |
| **2× ReAct + orchestrator** | Clear contracts; smaller prompts; parallel iteration | Two LLM calls (latency/cost) | ✅ **Recommended** |
| **2× structured output (no ReAct)** | Cheaper, faster | Weak on multi-step reasoning (comparison hero) | 🟡 Phase B shortcut |
| **Many specialists (4+)** | Max separation | Orchestration complexity | ❌ Overkill for v1 |

**Latency note:** Agent 2 can run with **structured output** (single shot) once few-shots are strong; Agent 1 benefits more from **ReAct** when user attaches sources (future).

---

## 5. Orchestrator (LangGraph, not ReAct)

**Purpose:** Own session state, call agents, validate, compile, never “be creative.”

### State schema (sketch)

```ts
type GenerateSessionState = {
  brief: { topic: string; audience?: string; tone?: string; bullets?: string[] };
  userOverrides?: { canvasPreset?: "linkedin_1_1" | "linkedin_4_5" };
  contentPlan: ContentPlan | null;
  layoutIntent: LayoutIntent | null;
  layoutDocument: LayoutDocument | null;
  renderDocument: RenderDocument | null;
  validationErrors: string[];
  warnings: string[];
  repairCount: number;
};
```

### Nodes (deterministic)

| Node | Type | Action |
|------|------|--------|
| `normalize_brief` | code | Trim, defaults, detect language |
| `run_content_agent` | subgraph | Agent 1 ReAct |
| `validate_content_plan` | code | Zod + business rules |
| `run_layout_agent` | subgraph | Agent 2 ReAct |
| `validate_layout_document` | code | Zod + grid constraint checker |
| `repair` | conditional | If errors & `repairCount < 2`, feed errors back to Agent 2 only |
| `compile` | code | `compileLayoutDocument(doc, { designTheme, designFonts })` |
| `finalize` | code | Return to API |

### Routing rules

- Content validation failure → retry Agent 1 once, else fallback `buildFallbackContentPlan`.
- Layout validation failure → repair Agent 2 with **structured error list** (not raw stack traces).
- Never re-run Agent 1 during layout repair (prevents copy/layout drift).

---

## 6. Agent 1 — Content Strategist (ReAct)

### Responsibility (what it decides)

| Decision | Examples |
|----------|----------|
| **Narrative arc** | hero → proof → stats → CTA |
| **Section list** | 3–6 sections, typed |
| **Copy** | titles, subtitles, stats, labels (concise) |
| **Semantic visuals** | “comparison left/right”, “3 stats”, “icon row: speed, scale, check” — **not** grid coordinates |
| **Content density** | short vs detailed (signals row budget for Agent 2) |

### Output artifacts

**A. `ContentPlan`** (already exists — extend slightly)


**B. `LayoutIntent`** (new, Agent 1 → Agent 2 handoff)

```ts
type LayoutIntent = {
  schemaVersion: 1;
  globalRowBudget: number; // e.g. 24 inside root subgrid
  sections: Array<{
    sectionId: string;       // matches ContentSection.id
    sectionKey: string;      // hero | comparison | stats | ...
    rowSpanHint: number;     // relative weight, not pixels
    patternId: string;       // hero_v1 | comparison_arrow_v1 | stats_3col_v1
    notes?: string;          // free text for Agent 2: "left stack vs right stack + arrow"
    components: Array<{
      blockId: string;       // links to ContentBlock.id
      kind: "text" | "icon" | "shape" | "arrow";
      role?: string;
      iconSemantic?: { prefix: string; name: string }; // NOT grid placement
    }>;
  }>;
};
```

Agent 1 **must not** emit `grid`, `subgrid`, `colStart`, or `rowStart`.

### Agent 1 tools (ReAct)

| Tool | Purpose |
|------|---------|
| `analyze_user_brief` | Extract topic, audience, tone, constraints |
| `select_canvas_preset` | Choose 1:1 vs 4:5 with rationale |
| `list_section_patterns` | Return allowed section types + when to use |
| `draft_section_copy` | Write/update blocks for one section |
| `suggest_icon_semantics` | Map concepts → Iconify prefix/name candidates |
| `estimate_content_density` | short \| medium \| long → rowSpan hints |
| `finalize_content_plan` | Emit validated `ContentPlan` + `LayoutIntent` JSON |

**v1 minimal tool set (4 tools):** `analyze_brief`, `draft_sections` (batch), `suggest_icons`, `finalize_content_plan`.

### Agent 1 prompt pillars

- LinkedIn infographic copy limits (title ≤ 8 words ideal, stat chars, etc.).
- Allowed section types: `hero`, `comparison`, `feature_grid`, `stats`, `footer`, `cta`.
- Block kinds per section (mirror `contentPlanner/prompts.ts`).
- **Explicit ban:** grid placement language in output JSON.
- Output **only** JSON for finalize tool.

---

## 7. Agent 2 — Layout Compiler (ReAct)

### Responsibility (what it decides)

| Decision | Examples |
|----------|----------|
| **Global row allocation** | hero 14 rows, stats 6, footer 4 on 24-row canvas |
| **Per-section subgrid** | `{ columns: 12, rows: 14 }` inside hero |
| **Recursive subdivision** | hero row 8–14 → left card 5 cols, arrow 2 cols, right card 5 cols |
| **Component placement** | each text/icon/shape/arrow gets `grid` placement |
| **Card usage** | `type: "card"` + `card.variant` + `card.layout` for stats/features |
| **Connectors** | arrow between comparison columns |
| **Spacing** | implicit via rowSpan; optional `padding` on frames |

### Output artifact

**`LayoutDocument`** — must match frontend `inforgraphics_frontend/types/layoutDocument.ts` and sample fixture `public/fixtures/layout-document.sample.json`.

### Agent 2 tools (ReAct)

| Tool | Purpose |
|------|---------|
| `get_layout_schema_rules` | Return compact rules + enums (for grounding) |
| `get_pattern_template` | Fetch few-shot subtree by `patternId` from `LayoutIntent` |
| `allocate_section_rows` | Set each section’s `grid.rowStart/rowSpan` on root 12×24 |
| `open_section_subgrid` | Define `subgrid` on section node |
| `place_component` | Add `type: "component"` child with `grid` + `component` payload |
| `add_card_frame` | Add `type: "card"` with `card.variant`, `children[]` auto-layout |
| `add_connector` | Place `line` / `arrow` between regions |
| `validate_partial_layout` | Run constraint checker on current tree |
| `finalize_layout_document` | Emit full `LayoutDocument` |

**v1 minimal tool set (5 tools):** `get_pattern_template`, `allocate_section_rows`, `place_component`, `validate_partial_layout`, `finalize_layout_document`.

**Why ReAct here:** Your hero example (rows → sub-rows → 6×4 icon grid) is **multi-step spatial reasoning**; one-shot often mis-counts row spans.

### Agent 2 prompt pillars (critical for reliability)

Include a **rules appendix** in system prompt (or `get_layout_schema_rules` tool):

#### Canvas & root

- `canvas`: `widthPx`/`heightPx` from preset (1080×1080 or 1080×1350).
- `safeArea`: default 20px all sides unless brief says “full bleed”.
- `grid`: `{ columns: 12, rows: 24, gutter: 24 }` at canvas level.
- `root`: `type: "stack"`, `subgrid: { columns: 12, rows: 24 }`, children are **sections only**.

#### Node types (allowed tree)

| type | Children | Notes |
|------|----------|-------|
| `stack` | sections | root only |
| `section` | components, frames, cards | must have `sectionKey` + `grid` on root subgrid |
| `card` / `frame` | **components only** | uses `card.variant`, `background`, `padding`, inner `subgrid` |
| `component` | none | leaf; must have `grid` + `component` |

#### Grid placement rules

1. **1-based** `colStart` / `rowStart`.
2. Child must satisfy:  
   `colStart + colSpan - 1 ≤ parent.subgrid.columns`  
   `rowStart + rowSpan - 1 ≤ parent.subgrid.rows`
3. **No overlapping** siblings in same parent (validator enforces).
4. Prefer **full width** titles: `colSpan: 12` within section subgrid.
5. **Icons** need 2–4 row cells for size; place icons **above** stat values (see fixture).
6. **Do not** set `fontSize`, hex colors, or pixel sizes (theme engine applies).

#### Component kinds

| kind | Required fields |
|------|-----------------|
| `text` | `content`, `role` or `typography.variant` |
| `icon` | `icon.prefix`, `icon.name` (optional `icon.color` — prefer omit) |
| `shape` | `shape.type`, `shape.fill` |
| `line` / `arrow` | `line` / `arrow` defs |
| `card` | use `type: "card"` container, not shape-only groups |

#### Card variants (when to use)

| variant | Use case |
|---------|----------|
| `elevated` / `flat` | stat blocks, features |
| `outline` | emphasis, light backgrounds |
| `gradient` | hero accents |
| `statistic` + `layout: "vertical"` | icon → value → label |

#### Section → pattern mapping (few-shot library)

| sectionKey | patternId | Sketch |
|------------|-----------|--------|
| hero | `hero_title_subtitle_visual` | title rows, subtitle, optional shapes |
| comparison | `comparison_arrow_v1` | left card \| arrow \| right card |
| stats | `stats_3col_card` | 3× `card.statistic` |
| feature_grid | `features_3icon_row` | icons + labels |
| footer | `footer_body` | 2–4 rows body |
| cta | `cta_center` | title + body centered |

---

## 8. How rendering happens (zero LLM)

After Agent 2 produces `LayoutDocument`:

```mermaid
flowchart LR
  LD[LayoutDocument]
  VAL[Zod + constraint checker]
  CMP[compileLayoutDocument]
  THEME[designTheme + designFonts from UI]
  RD[RenderDocument]
  UI[CanvasRenderer + Text/Icon/Shape nodes]

  LD --> VAL --> CMP
  THEME --> CMP
  CMP --> RD --> UI
```

| Stage | File | Responsibility |
|-------|------|----------------|
| Compile | `lib/layout/compileDocument.ts` | Walk tree, `gridToRect`, z-index |
| Cards | `lib/cards/resolveCard.ts` | Preset + theme tint |
| Text | `lib/layout/resolveTextStyles.ts` | Variant → font size from cell, theme fonts |
| Icons | `lib/layout/resolveIconStyles.ts` | Iconify URL, theme primary |
| Shapes | `lib/layout/resolveShapeStyles.ts` | Fill, stroke, gradient |
| Frames | `FrameRenderNode.tsx` | Clip + background |

**Typography:** font size is computed from **grid cell size** + variant (`title`, `stat`, `body`) — LLM only picks variant/role.

**Colors:** from `designThemeStore` at compile time unless component explicitly sets color (discourage in prompts).

---

## 9. Decision matrix (who decides what)

| Question | Agent 1 | Agent 2 | Engine | User UI |
|----------|---------|---------|--------|---------|
| 1:1 vs 4:5 | ✅ | | | override |
| Section topics | ✅ | | | |
| Wording | ✅ | | | edit later |
| Section order | ✅ | | | |
| Row spans per section | hints | ✅ | validates | |
| Column splits | | ✅ | | |
| Icon choice (semantic) | ✅ | places | | icon picker |
| Card variant | | ✅ | presets | |
| Font pairing | | | | ✅ |
| Color palette | | | apply | ✅ |
| Font sizes | | | ✅ | |
| Pixel bbox | | | ✅ | |

---

## 10. Validation & repair strategy

### Level 1 — Schema (Zod)

- `ContentPlan`, `LayoutIntent`, `LayoutDocument` each have strict schemas.
- Reject unknown keys (`strict()`).

### Level 2 — Grid constraints (code)

| Rule | Error message example |
|------|------------------------|
| Child exceeds parent subgrid | `hero-title: colSpan 12 exceeds subgrid 8` |
| Overlap | `stats-2 overlaps stats-3` |
| Missing component payload | `node X: kind text without content` |
| Card without children | `card-stat-1: no components` |
| Max depth | `max nesting depth 6 exceeded` |
| Max nodes | `document has 120 nodes (max 80)` |

### Level 3 — Semantic warnings (non-blocking)

- Stat value too long for cell.
- Too many icons in one row.
- Empty section rows (whitespace).

### Repair loop

1. Run validator → list **actionable** errors.
2. Feed **only Agent 2** a repair message: errors + truncated current JSON.
3. Max **2** repairs; else fallback to pattern template + `ContentPlan` injection.

---

## 11. Prompt packaging strategy

### Separate prompt files (repo layout)

```
inforgraphics_backend/src/modules/agents/
  orchestrator/
    graph.ts
    state.ts
  contentStrategist/
    graph.ts          # ReAct agent
    prompts/
      system.md
      tools.md
      examples.json   # ContentPlan samples
  layoutCompiler/
    graph.ts          # ReAct agent
    prompts/
      system.md
      grid-rules.md
      patterns/       # hero.json, comparison.json, stats.json
      negative.md     # anti-patterns (pixels, overlaps)
```

### Prompt techniques

- **JSON-only** final messages for finalize tools.
- **Few-shot patterns** as files Agent 2 retrieves via tool (not 10k tokens in system prompt).
- **Negative examples:** “never output x/y”, “never 0-based grid”.
- **Checklist** before finalize: row sum ≤ 24, each section has `subgrid`, all blockIds placed.

---

## 12. API surface (target)

| Endpoint | Flow |
|----------|------|
| `POST /api/generate` | Orchestrator full pipeline → `{ contentPlan, layoutDocument, renderDocument, warnings }` |
| `POST /api/generate/plan` | Agent 1 only (review UI) |
| `POST /api/generate/layout` | Agent 2 only (given approved plan) |
| `POST /api/compile` | Engine only (fixture/debug) |

Frontend **Generate** → plan review (optional) → layout → canvas (matches `SectionPlanCard` flow).

---

## 13. Phased rollout

| Phase | Agents | Reliability goal |
|-------|--------|------------------|
| **P0 (now)** | None on layout; fixture JSON + compile | Renderer trust |
| **P1** | Agent 1 only + **deterministic** layout from archetypes | Copy + post type |
| **P2** | Agent 2 **structured output** (no ReAct) + 3 pattern templates | 3 layouts work |
| **P3** | Agent 2 **ReAct** + validator + repair | Hero comparison + stats |
| **P4** | Full pattern library + user edit loop | Production |
| **P5** | RAG / notes tools on Agent 1 (like contentPlanning agent2) | Enterprise |

**Migrate:** Retire `layoutEngine/archetypes.ts` slot geometry when Agent 2 covers the same patterns.

---

## 14. Relation to `contentPlanning/agent2` (main backend)

The carousel/content-planning **Agent2** pattern (inventory → retrieve → read → finalize) is the right model for **future source-aware** Agent 1:

| Infographics Agent 1 (future) | Content planning Agent2 |
|------------------------------|-------------------------|
| `inventory_plan_sources` | `inventory` |
| `retrieve_plan_knowledge` | `retrieve` |
| `read_document_bounded` | `readDocument` |
| `finalize_content_plan` | `finalizePlan` |

Keep infographics layout tools **separate** — do not merge planning-knowledge tools into layout Agent 2.

---

## 15. Summary answer to your question

> One ReAct vs two ReAct with orchestration?

**Use two ReAct agents with a thin LangGraph orchestrator.**

- **Agent 1** owns language, structure, and meaning (`ContentPlan` + `LayoutIntent`).
- **Agent 2** owns space (`LayoutDocument` JSON only).
- **Engine** owns pixels and theme.

Single-agent ReAct is fine for experiments; it will not be reliable enough for grid + cards + icons + copy together without constant schema failures.

> “We need very good prompts with JSON structure rules”

Agreed — invest in:

1. **`LayoutIntent` handoff** between agents (reduces Agent 2 hallucinating copy).
2. **Tool-gated pattern library** (hero/comparison/stats JSON subtrees).
3. **Deterministic validator + repair** on Agent 2 only.
4. **Explicit ban list** in prompts (pixels, colors, overlaps).
5. **Golden fixtures** as regression tests (`layout-document.sample.json` is the reference).

---

## 16. Immediate next engineering tasks

1. Add `LayoutIntent` type + Zod schema in `inforgraphics_backend`.
2. Extend `ContentPlan` with `canvasPreset`.
3. Implement orchestrator graph wiring Agent 1 → Agent 2.
4. Port `layoutCompiler` prompts + 3 pattern JSON files from fixture samples.
5. Implement grid constraint validator (share rules with frontend compile warnings).
6. Wire `POST /api/generate` to return `layoutDocument` compatible with frontend store.
7. Frontend: Generate → show plan → approve → layout → canvas.

---

*Document version: 1.0 — aligned with codebase as of layout compiler v1 (cards, icons, theme, 12×24 grid).*
