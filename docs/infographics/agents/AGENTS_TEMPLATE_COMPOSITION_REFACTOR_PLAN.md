# Agents Refactor Plan — Grid Layout + Template Composition Pipeline

## Purpose

The product editor is a fixed-size **HTML/CSS iframe canvas** (e.g. 1080×1080). Every post has three bands:

1. **Header** — hook / title (from `hdr-*` templates via tools)
2. **Body** — **LLM designs layout** (rows, columns, spacing); **fills layout with real template HTML** from `crd-*`, `diag-*`, SVG registry; **finalizes** as `bodyHtml` + `bodyCss`
3. **Footer** — CTA / closure (from `ftr-*` templates via tools)

Goals:

- Body **layout** (how content is arranged) is decided by the LLM from `layoutIntent` + canvas
- Body **modules** (lists, KPIs, tables, diagrams) come from **your template libraries**, fetched via Agent 2 tools — not re-drawn from scratch
- LLM may adjust wrapper CSS, slot copy, and row/column structure around template fragments
- Sparse briefs are **enriched** into a complete post (Agent 1)
- No fixed post archetype catalog — structure emerges from the brief

This document defines the **revised architecture**: fixed canvas, three bands, **template-composed body inside LLM-authored layout**, finalized as HTML/CSS for the `/` iframe editor.

### Template registries (body + bookends)

| Registry | Prefix | Who uses it | Role |
|----------|--------|---------------|------|
| Headers | `hdr-*` | Agent 2 | Header band — select, bind slots, render |
| Footers | `ftr-*` | Agent 2 | Footer band — select, bind slots, render |
| Cards | `crd-*` | **Agent 2 (body)** | List → preview/render → place inside body layout |
| HTML diagrams | `diag-*`, `viz-*` | **Agent 2 (body)** | Same pattern |
| SVG diagrams | registry IDs | **Agent 2 (body)** | Filter → preview → place in layout |

**Critical rule:** Agent 2 **owns the body layout shell** (grid/flex rows, gaps, column widths). **Content inside each cell** should come from **template tools** (`preview_*`, `render_*`, `bind_*`) whenever a catalog match exists. The LLM **assembles and lightly adapts** real template HTML/CSS — it does not invent full card markup from scratch unless no template fits.

---

## Current product surface (source of truth)

The infographic editor lives at **`/`** (`http://localhost:3001/`), not `/old`.

| Route | Editor | Status |
|-------|--------|--------|
| **`/`** | `HtmlEditorShell` — HTML/CSS **iframe** canvas, inspector, template galleries | **Active — all agent work targets this** |
| `/old` | `EditorShell` — 12×24 `LayoutDocument` JSON grid + `compileLayoutDocument` | **Legacy — not used; do not plan against it** |

**Implications for this refactor:**

- Final agent output is **`{ html, css }`** applied via `htmlCanvasSessionStore` (`setHtmlCss`, `buildSrcdoc`, iframe inspector on `data-slot` nodes).
- Template composition uses existing frontend helpers: `composeHeaderDocument`, `composeFooterDocument`, `composeInfographicDocument`, per-cell card/diagram renderers.
- **`LayoutDocument` / `compileLayoutDocument` / `layoutSessionStore` are out of scope** — no hybrid fallback to the old grid compiler.
- Agents V2 pipeline code that still writes to `layoutSessionStore` (`syncDesignFromPipeline.ts`) must be **migrated** to the HTML canvas store and design sync (`useHtmlDesignSync`).
- Chat UI is already on the HTML editor (`HtmlRightChatDrawer`); generation should eventually call `setHtmlCss` when `composition.document.ready` fires.

---

## Design model — canvas bands + hybrid generation

The LLM is **not** limited to picking from predefined post archetypes (`dense_grid_education`, etc.). It **reasons about structure** from the brief, canvas size, and content needs — the same way a designer would lay out a one-page infographic.

### Canvas constraint (always in context)

Every run receives a **fixed canvas spec** from the product (not invented by the LLM):

| Preset | Size | Use |
|--------|------|-----|
| `linkedin_1_1` | 1080 × 1080 px | Square feed / carousel slide |
| `linkedin_4_5` | 1080 × 1350 px | Portrait feed |

The iframe root (`#rnd-canvas`) is exactly this size. All generated HTML/CSS must fit inside it — no overflow scroll on the artboard.

### Vertical structure (always three bands)

```
┌─────────────────────────────────────┐  ← canvas top (0)
│  HEADER band                        │  hook / title / subtitle
├─────────────────────────────────────┤
│                                     │
│  BODY band (main content)           │  grids, rows, cards, lists,
│  — LLM-generated HTML + CSS         │  comparisons, diagrams
│                                     │
├─────────────────────────────────────┤
│  FOOTER band                        │  CTA / follow / closure
└─────────────────────────────────────┘  ← canvas bottom
```

- **Header / footer** — rendered from `hdr-*` / `ftr-*` via select + bind + compose tools.
- **Body** — two-part composition:
  1. **Layout layer (LLM)** — row/column structure, spacing, alignment (`bodyCss` + wrapper HTML).
  2. **Content layer (templates via tools)** — `crd-*`, diagrams, SVG fragments placed inside layout cells; slots filled from `ContentPlan` copy.

```
Body band (conceptual)
┌─────────────────────────────────────────┐
│  .body-grid          ← LLM layout CSS    │
│  ┌─────────────┬─────────────┐          │
│  │ [crd-… HTML]│ [crd-… HTML]│  ← tools │
│  └─────────────┴─────────────┘          │
│  ┌──────┬──────┬──────┐                 │
│  │ crd  │ diag │ svg  │                 │
│  └──────┴──────┴──────┘                 │
└─────────────────────────────────────────┘
```

### What the LLM decides vs what tools/code provide

| Decision | Owner |
|----------|--------|
| Story, copy, `layoutIntent` per section | LLM (Agent 1) |
| Body **row/column layout** and wrapper CSS | LLM (Agent 2) |
| Card/diagram **HTML fragments** | **Template registries** (via Agent 2 tools) |
| Which `templateId` per body cell | LLM (Agent 2), from filtered catalog |
| Slot text inside templates | LLM binds from `ContentPlan.content` |
| Header/footer templates | LLM + bind tools |
| Final `bodyHtml` + `bodyCss` assembly | LLM (Agent 2) after previews |
| Stitch full post → iframe | Deterministic composer |
| Canvas + theme tokens | Product |

**Revised principle:** **Layout is LLM-designed; content modules are template-sourced.** Agent 2 uses tools to **get** template HTML, **place** it in the layout, **adjust** wrappers/slots, then **finalize** body HTML/CSS.

---

## Why earlier drafts were wrong

1. **Predefined post archetypes** — structure should emerge from the brief (`layoutIntent`), not a fixed archetype ID list.
2. **Body as only a template matrix** — a rigid `bodyRows[] → templateId` grid cannot express custom row rhythm; the LLM must design **layout**.
3. **Body as only freehand HTML** — reinventing every card in raw HTML ignores `crd-*` / diagram libraries; content should come from **template tools** inside an LLM layout.

---

## Agent roles (revised)

| Role | Responsibility |
|------|----------------|
| **Agent 1 — Content Strategist** | Enrich briefs; `ContentPlan` with `layoutIntent` + `content` per section; optional `templateHints` (registry kind, not required templateId) |
| **Agent 2 — Layout Composer + Template Assembler** | Design body **layout**; **fetch/render** cards/diagrams via tools; bind slots; **finalize** `bodyHtml` + `bodyCss`; header/footer templates |
| **Composer (deterministic)** | Validate; stitch header + body + footer; `setHtmlCss` on `/` |

Agent 2 is a **layout designer who composes with your templates** — not a raw HTML illustrator and not a rigid cell-picker only.

---

## Target architecture (contracts)

### 1.1 `CanvasContext` (input to every agent run)

```json
{
  "preset": "linkedin_1_1",
  "widthPx": 1080,
  "heightPx": 1080,
  "aspectRatio": "1 / 1",
  "safePaddingPx": { "top": 34, "horizontal": 38, "bottom": 28 }
}
```

Passed in system prompt and tools so the LLM knows the physical frame.

### 1.2 `ContentPlan` (Agent 1 output)

No `archetypeId`. LLM defines sections freely.

```json
{
  "schemaVersion": 2,
  "memorySentence": "...",
  "designSystem": { "colorPresetId": "...", "fontComboId": "...", "iconLockPrefix": "..." },
  "sections": [
    {
      "id": "hero_header",
      "band": "header",
      "purpose": "Capture attention with highlighted title",
      "layoutIntent": "Full width, centered title and subtitle",
      "content": { "title": "...", "subtitle": "..." }
    },
    {
      "id": "context_comparison",
      "band": "body",
      "purpose": "Side-by-side do vs don't lists",
      "layoutIntent": "Two equal columns, green left, red right, numbered icon lists",
      "content": { "leftColumn": { "items": [] }, "rightColumn": { "items": [] } },
      "templateHints": { "registry": "card", "infoFormat": "numberedList", "count": 2 }
    }
  ],
  "enrichmentNotes": "Expanded 1-line brief into header + 3 body sections + footer CTA"
}
```

**Enrichment rules:** expand sparse briefs to a **complete** post (header + substantive body + footer). LLM chooses **how many** body sections and **what pattern** fits — not a fixed archetype list.

**`templateHints` (optional, Agent 1):** hints for Agent 2 which registry to use (`card`, `html-diagram`, `svg-diagram`) — not a required `templateId`. *Planned in R1.1; not in schema yet.*

### 1.3 `PostDesignSpec` (Agent 2 output — primary handoff)

```json
{
  "schemaVersion": 2,
  "preset": "linkedin_1_1",
  "canvas": { "widthPx": 1080, "heightPx": 1080 },
  "header": {
    "source": "template",
    "templateId": "hdr-b-09-single-highlight-word",
    "slots": { "lead": "...", "highlight": "...", "trail": "...", "subtitle": "..." }
  },
  "body": {
    "html": "<section class=\"infographic-body\">…wrapper rows…<div class=\"body-cell\" data-slot=\"row1_left\">…rendered crd HTML…</div>…</section>",
    "css": ".infographic-body { display: grid; … } .body-row--2col { … }"
  },
  "bodyComposition": {
    "rows": [
      {
        "rowId": "row_compare",
        "layoutClass": "body-row--2col",
        "cells": [
          { "cellId": "left", "registry": "card", "templateId": "crd-…", "slots": {} },
          { "cellId": "right", "registry": "card", "templateId": "crd-…", "slots": {} }
        ]
      }
    ]
  },
  "footer": {
    "source": "template",
    "templateId": "ftr-b-02-dark-contrast-band",
    "slots": { "headline": "...", "cta": "..." }
  },
  "layoutRationale": "3-row body: 2-col compare (2 cards), 3-col proof (card + card + diagram)",
  "chatSummary": "..."
}
```

- **`body.html` / `body.css`** — required final deliverable (layout wrappers + inlined template fragments).
- **`bodyComposition`** — optional trace of which `templateId` was used per cell (debug/UI).
- **`header` / `footer`** — always from template tools when possible.

### 1.4 Agent 2 body workflow (layout + templates + finalize)

```
ContentPlan
  → get_canvas_context
  → For each body section in layoutIntent order:
       1. Plan row/column structure (mental / scratch)
       2. list_*_templates (filter) → select templateId per cell
       3. preview_card_html / preview_diagram_html / preview_svg_html (get real fragment HTML)
       4. bind_*_slots (apply ContentPlan copy into fragment)
       5. Place fragments into layout wrappers; write/adjust bodyCss
  → validate_body_html
  → finalize_post_design { header, body, footer, bodyComposition }
  → compose_post_document → setHtmlCss
```

The LLM **assembles** `bodyHtml` from tool-returned fragments plus layout wrappers. It may add **wrapper CSS** (grid, gap, column width) but should **not** rewrite inner template markup unless fixing a slot or minor fit issue.

### 1.5 Rendering pipeline

```
ContentPlan (Agent 1)
  → Agent 2: template fragments + layout CSS → bodyHtml + bodyCss
  → validate_body_html
  → compose_post_document({ header, body, footer, preset })
  → htmlCanvasSessionStore.setHtmlCss(html, css)
```

Composer may re-fetch fragments for consistency, but **must preserve** Agent 2 layout structure and slot text.

---

## Tool surface (backend)

### Phase R0 — implemented (read-only catalog)

| Tool | Status |
|------|--------|
| `get_canvas_context` | ✅ |
| `list_header_templates` | ✅ |
| `list_footer_templates` | ✅ |
| `list_card_templates` | ✅ |
| `list_html_diagram_templates` | ✅ |
| `filter_svg_diagrams` | ✅ |

### Phase R2 — template fetch + render (Agent 2 body)

These tools return **real HTML/CSS snippets** from `inforgraphics_frontend` template libs (`renderCardTemplate`, `loadCardTemplate`, etc.):

| Tool | Returns |
|------|---------|
| `preview_card_html({ templateId, slots? })` | Rendered card inner HTML + slot map |
| `preview_html_diagram_html({ templateId, slots? })` | Diagram fragment HTML |
| `preview_svg_diagram_html({ templateId, slots? })` | SVG fragment HTML (inlined or referenced per registry rules) |
| `bind_card_slots({ templateId, slots })` | Slot payload validated against catalog |
| `bind_diagram_slots` / `bind_svg_diagram_slots` | Same for other registries |

Selection (after list/filter):

| Tool | Returns |
|------|---------|
| `select_header_template({ candidates[] })` | One `hdr-*` id |
| `select_footer_template({ candidates[] })` | One `ftr-*` id |
| `select_card_template({ candidates[], sectionContent })` | One `crd-*` id per cell |
| `select_svg_diagram_template` | One registry id |

Assembly helpers (optional — reduces LLM copy-paste errors):

| Tool | Returns |
|------|---------|
| `assemble_body_row({ layoutClass, cells: [{ templateId, registry, html }] })` | Row wrapper HTML string |
| `suggest_layout_css({ rowIds[], columnPattern })` | Starter `bodyCss` for grid rows |

### Phase R2 — finalize + validate

| Tool | Returns |
|------|---------|
| `validate_body_html({ html, css, canvas })` | Fit, theme vars, `data-slot`, no overflow |
| `finalize_post_design({ header, body, footer, bodyComposition?, preset })` | `PostDesignSpec` |
| `compose_post_document({ header, body, footer, preset })` | Full `{ html, css }` (deterministic) |

**Rule:** Agent 2 should call **`preview_*`** before pasting template HTML into `body.html`. If preview fails, pick another `templateId` or a smaller set of slots.

---

## Orchestrator flow

Pipeline runs from chat on **`/`** and ends with `htmlCanvasSessionStore.setHtmlCss`.

1. **Content (Agent 1)** — `ContentPlan` + tokens.
2. **Layout plan (Agent 2)** — map each body section → rows/columns.
3. **Template fetch (Agent 2)** — per cell: `list_*` → `select_*` → `preview_*` → `bind_*`.
4. **Assemble (Agent 2)** — build `bodyHtml` + `bodyCss` from previews inside layout wrappers.
5. **Bookends (Agent 2)** — header/footer select + bind + render.
6. **Validate** → **`finalize_post_design`**.
7. **Compose** → `setHtmlCss` on `/`.
8. **Repair** — re-run failed cell (re-select template or adjust layout CSS only).

### Streaming events

- `content.planned`
- `body.layout.planned` (rowCount, column patterns)
- `template.preview.completed` (registry, templateId, cellId)
- `template.selected` (header, footer, **and body cells**)
- `body.assembly.completed`
- `body.validation.completed`
- `composition.document.ready`

---

## Phase-wise refactor plan

### Phase R0 — Canvas context + catalog tools ✅ (implemented)

- **`getAgentCanvasContext`** — `inforgraphics_backend/src/config/agentCanvasContext.ts` (1080×1080 / 1080×1350, safe padding, three-band model).
- **Tools** (wired into Agent 1 + Agent 2): `get_canvas_context`, `list_header_templates`, `list_footer_templates`, `list_card_templates` — `inforgraphics_backend/src/modules/agents/shared/tools/`.
- **REST demo** (no LLM): `GET /api/agent-catalog/canvas|headers|footers|cards|summary`.
- **Tests:** `npm run test:catalog-tools` in `inforgraphics_backend`.

### Phase R1 — Agent 1 content + layout intent ✅ (implemented)

- **`ContentPlan`** schema (`schemaVersion` 2) + **`finalize_content_plan`** tool.
- Sections with `band`, `layoutIntent`, `content` — no HTML / no archetype IDs.
- Fallback + bridge to legacy `StrategistHandoff` for layout compiler until Phase R2.
- Updated `contentStrategist.system.md`; API returns `contentPlan` + `handoff`.
- SSE: `content.planned`, `handoff_complete` includes `contentPlan`.
- Tests: `npm run test:content-plan` in `inforgraphics_backend`.

**No code change required for layout+templates model** — Agent 1 already supplies `layoutIntent` + `content` per body section. Optional follow-up:

#### Phase R1.1 — `templateHints` on body sections ✅

Add optional field on body sections:

```json
"templateHints": {
  "registry": "card",
  "infoFormat": "stat_list",
  "itemCount": 3,
  "notes": "Prefer numbered list card for left column"
}
```

Agent 1 prompt: suggest registry kind, not `templateId`. Agent 2 still lists/filters/selects.

### Phase R2 — Agent 2: layout + template assembly + finalize (5–12 days)

**Goal:** Body = **LLM layout** + **template fragments from tools** → finalized `bodyHtml` + `bodyCss`.

| Step | Work |
|------|------|
| 1 | Replace layout-compiler tools with body-composer tools (`preview_*`, `bind_*`, `finalize_post_design`) |
| 2 | Wire previews to `inforgraphics_frontend/lib/templates/cards/renderCardTemplate.ts` (and diagram/svg libs) |
| 3 | Agent 2 prompt: layout-first, template-second workflow |
| 4 | `validate_body_html` + repair per row/cell |
| 5 | Stop bridging to `LayoutDocument` for new runs (keep bridge only for legacy API consumers if needed) |

**Exit criteria:**

- Reference post: 2-col row uses **two real `crd-*` HTML fragments** inside LLM grid wrappers.
- 3-col row uses card + card + diagram (or svg) from catalogs.
- `body.css` only styles **layout** (grid, gap, column); card inner style comes from template CSS (merged or linked in composition).
- Inspector edits slot text on template `data-slot` nodes inside body.

### Phase R3 — Wire to `/` iframe editor (3–5 days)

- `compose_post_document` merges header + LLM body + footer.
- `applyPostDesign` → `setHtmlCss`.
- Migrate agentsV2 off `layoutSessionStore`.
- Chat completion updates canvas.

### Phase R4 — Retire `/old` + legacy LayoutDocument path ✅

- `/old` redirects to `/`; JSON editor link removed.
- `streamFullCompilePipeline` is post-design only (no `usePostDesign: false`).
- `POST /api/layout-compiler/*`, grid `agents-v2` routes, `POST /api/projects/compile` return **410**.
- `POST /api/projects/:id/recompose` replaces grid recompile.
- Chat `generationSessionStore` is HTML-only (no `layoutSessionStore`).

### Phase R5 — Quality guardrails ✅

- `validate_body_html`: theme `var(--*)`, body-row wrappers, px font scale, size limits.
- Golden: `npm run test:golden-post-design` + `fixtures/post-design/sparse-brief-structure.json`.

---

## Reference post example

**Brief:** `Topic: LinkedIn algorithm changes May 2026`

**Agent 1** enriches to sections with layout intent (LLM-defined, not a preset archetype):

| Band | LLM-defined layout intent |
|------|---------------------------|
| Header | Full-width centered title with highlight word |
| Body row 1 | Two equal columns — green do-list vs red don't-list |
| Body row 2 | Three columns — format table, stat list, formula visual |
| Body row 3 | Two columns — nested tip cards, horizontal 4-step process |
| Footer | CTA hook + URL pill + follow block |

**Agent 2** workflow:

| Step | Action |
|------|--------|
| Header | `list_header_templates` → `select` → `bind_header_slots` → `hdr-b-09-…` |
| Body row 1 | Layout: `.body-row--2col` → `preview_card_html` ×2 (`crd-*` list cards) → bind slots from `content` → place in columns |
| Body row 2 | Layout: `.body-row--3col` → card + card + `preview_html_diagram_html` |
| Body row 3 | Layout: `.body-row--2col` → card (nested) + `preview_svg_diagram_html` (4-step) |
| Finalize | `body.html` + `body.css` → `validate_body_html` → `finalize_post_design` |
| Footer | `ftr-b-02-…` + slots |

**Composer** → full `{ html, css }` → iframe at `/`.

---

## Prompt refactor guide

This section is the implementation checklist for rewriting agent prompts. Backend loads prompts from:

| Agent | Prompt file | Finalize tool (today → target) |
|-------|-------------|--------------------------------|
| Agent 1 | `docs/infographics/agents/AGENT1_CONTENT_STRATEGIST_PROMPT.md` | `finalize_strategist_handoff` → **`finalize_content_plan`** |
| Agent 2 | `docs/infographics/agents/AGENT2_LAYOUT_COMPILER_PROMPT.md` | `finalize_layout_document` → **`finalize_post_design`** |

Rename Agent 2 file when convenient (e.g. `AGENT2_BODY_DESIGNER_PROMPT.md`) and update `inforgraphics_backend/src/modules/agents/layoutCompiler/lib/paths.ts`.

Orchestrator and user-turn templates should pass **`CanvasContext`** + **`ContentPlan`** JSON on every Agent 2 run — not `LayoutDocument` or 12×24 grid instructions.

---

### Shared block — paste into both Agent 1 and Agent 2 system prompts

Add a new section **「Canvas & document model」** near the top (after Role):

```markdown
## Canvas & document model

The product is a **fixed-size HTML/CSS iframe** at `/` (not the legacy JSON grid editor).

| Preset | Pixel size |
|--------|------------|
| `linkedin_1_1` | 1080 × 1080 |
| `linkedin_4_5` | 1080 × 1350 |

Every infographic is **three vertical bands** inside `#rnd-canvas`:

1. **Header band** — title, hook, subtitle (often a template `hdr-*`)
2. **Body band** — main content; **CSS grid/flex layout lives here**
3. **Footer band** — CTA, follow, closure (often a template `ftr-*`)

**Theme tokens (required in any CSS you influence):**  
`var(--bg)`, `var(--ink)`, `var(--accent)`, `var(--card-bg)`, `var(--muted)`, `var(--border)` — do not invent one-off brand hex colors.

**No predefined post archetypes.** You choose section count and layout patterns from the brief — describe layout in plain language (`layoutIntent`), not IDs like `dense_grid_education`.
```

---

### Agent 1 prompt refactor (`AGENT1_CONTENT_STRATEGIST_PROMPT.md`)

#### Role — rewrite §1

| Today | Target |
|-------|--------|
| “Strategist Handoff Package so Agent 2 can place content on the **grid**” | “**ContentPlan** so Agent 2 can **design body HTML/CSS** and assemble header/footer” |
| “Out of scope: spatial layout” | “Out of scope: **HTML, CSS, template IDs, pixel placement**” |
| Optimize for 12×24 grid | Optimize for **complete post** (header + body sections + footer) and **layoutIntent** per section |

**New mission line (example):**

> Turn a user brief into a **ContentPlan**: enriched copy, section purposes, and natural-language **layoutIntent** for each band. Agent 2 will implement body layout as HTML/CSS inside the canvas; you own story and words, not markup.

#### Remove from Agent 1 prompt entirely

| Section / concept | Why |
|-------------------|-----|
| `globalGridPlan` (columns 12, rows 24, gutter, safeArea) | Legacy `/old` editor |
| `rowSpanHint`, `rowBudgetRationale`, `rowBudgetSum` | Vertical budget is Agent 2 + canvas bands |
| `layoutPatternId` lookup table (`hero_title_subtitle_stats`, etc.) | Replaced by free-form **`layoutIntent`** |
| `compilerGuidance` aimed at grid placement | Replace with **`designGuidance`** for HTML designer (eye flow, tone, density) |
| Spatial hints in “words only” for grid cells | Use **`layoutIntent`** per section instead |
| “Agent 2 places grid” / `notesForAgent2` with cell semantics | Rename to **`notesForDesigner`** (HTML/CSS hints only) |
| `blocks[]` with `blockType` tied to grid components | Replace with **`content`** objects per section (flexible JSON per section type) |
| `nestedSections[]` for grid nesting | Flatten: multiple **`band: "body"`** sections with their own `layoutIntent` |
| Reference to `LayoutDocument` | Remove all mentions |

#### Add to Agent 1 prompt

**§2 — How to work (replace phases A–E)**

| Phase | Outcome |
|-------|---------|
| **A — Meaning** | `thinkingTrace`: message, insight, **memory sentence** (≤120 chars) |
| **B — Structure** | Decide **how many** sections; assign each to `band`: `header` \| `body` \| `footer`; write **`layoutIntent`** (1–3 sentences, like `sample_agent1.json` `layoutway`) |
| **C — Copy** | Full strings in each section’s `content`; lists, table rows, KPIs, CTA — ready for HTML |
| **D — Tokens** | `list_*` / `select_*` palette + fonts; `suggest_icons`; lock `iconCollectionLock.prefix` |
| **E — Enrichment** | If brief is sparse, **expand** to a complete post (do not ask user); record in `enrichmentNotes` |

**§3 — Hard constraints — add**

| Rule | Requirement |
|------|-------------|
| Completion | **`finalize_content_plan` once** with full `ContentPlan` |
| Markup ban | No HTML tags, no CSS, no `templateId`, no `hdr-*` / `ftr-*` IDs |
| Archetype ban | No `archetypeId` or fixed post-type catalog |
| Sections | At least **1 header**, **1+ body**, **1 footer** section for a standard post |
| `layoutIntent` | **Required** on every section; describes columns, alignment, visual weight in plain English |
| Design tokens | `colorPresetId` / `fontComboId` from tools only |

**§6 — Schema — replace handoff with `ContentPlan`**

```json
{
  "schemaVersion": 2,
  "canvasPreset": "linkedin_1_1",
  "title": "",
  "thinkingTrace": { "realMessage": "", "coreInsight": "", "memorySentence": "", "primaryIntent": "inform" },
  "designGuidance": {
    "memorySentenceRole": "",
    "eyeFlow": "",
    "density": "balanced",
    "designDecisions": { "palette": "", "fonts": "", "iconCollection": "" }
  },
  "designSystem": { "colorPresetId": "", "fontComboId": "", "emotionRationale": "" },
  "sections": [
    {
      "id": "hero_header",
      "band": "header",
      "order": 1,
      "purpose": "",
      "layoutIntent": "Full width, centered title with one highlighted word and subtitle below",
      "content": { "title": "", "highlight": "", "subtitle": "" },
      "notesForDesigner": ""
    },
    {
      "id": "comparison_row",
      "band": "body",
      "order": 2,
      "purpose": "",
      "layoutIntent": "Two equal columns; left green positive list, right red negative list; numbered items with icons",
      "content": { "leftColumn": { "label": "", "items": [] }, "rightColumn": { "label": "", "items": [] } },
      "notesForDesigner": ""
    }
  ],
  "iconCollectionLock": { "prefix": "", "rationale": "" },
  "enrichmentNotes": "",
  "chatSummary": ""
}
```

**§7 — Tools**

| Tool | When |
|------|------|
| `list_color_presets` / `select_color_preset` | Unchanged |
| `list_font_combos` / `select_font_combo` | Unchanged |
| `suggest_icons` | Unchanged |
| **`finalize_content_plan`** | Replaces `finalize_strategist_handoff` |

**§8 — Example — update**

Brief: one line “LinkedIn algorithm May 2026”.

**Do:** 1 header + 3 body sections + 1 footer; each with `layoutIntent`; enriched lists and CTA copy; call finalize once.

**Do not:** `rowSpanHint`, `layoutPatternId`, HTML, or archetype IDs.

---

### Agent 2 prompt refactor (`AGENT2_LAYOUT_COMPILER_PROMPT.md`)

This is a **near-full rewrite**. The file title and §1 role should change from **Layout Compiler** to **Body Designer + Assembler**.

#### Role — rewrite §1

| Today | Target |
|-------|--------|
| “12×24 grid spatial designer” | “**HTML/CSS body designer** for a fixed LinkedIn canvas” |
| “Produces `LayoutDocument`” | “Produces **`PostDesignSpec`** with **`body.html`** + **`body.css`**” |
| “Think in grid rows/columns (1-based)” | “Think in **CSS grid/flex**, % and fr units, gap, padding — **inside the body band only**” |

**New mission line (example):**

> You receive a **ContentPlan** and canvas size. You **design the body layout** (rows, columns, gaps). For each layout cell, use tools to **fetch real template HTML** (`crd-*`, diagrams, SVG), **bind slots** from the content plan, and **place** fragments into your layout. You write **wrapper CSS** and finalize **`bodyHtml` + `bodyCss`**. Header/footer use template tools. Do not redraw full cards in raw HTML when a catalog template exists.

#### Remove from Agent 2 prompt entirely

| Section / concept | Why |
|-------------------|-----|
| Entire §2.2 “Visual zones on the 24-row canvas” | Wrong coordinate system |
| §3 phases B–F about `rowStart`, `rowSpan`, subgrids | Replaced by HTML/CSS phases |
| §4–§6 cursor algorithm, 12×24 bounds, overlap rules | Legacy compiler |
| §7 `layoutPatternId` pattern library | Agent 1 already gave `layoutIntent` |
| `get_pattern_template`, `validate_layout_document`, `finalize_layout_document` | New tools (see below) |
| Stat card internal rows 1–4 grid | Use `crd-*` template via `preview_card_html` |
| “Exact copy from handoff” as grid `content` fields | Copy goes into **template slots** via `bind_*` |
| Freehand card markup | **Forbidden** when `list_*` + `preview_*` can serve the cell |

#### Add to Agent 2 prompt — new workflow §2

| Phase | What you do | Output |
|-------|-------------|--------|
| **A — Read** | `ContentPlan`, `get_canvas_context` | Row/column plan per body section |
| **B — Header/footer** | `list_*` → `select_*` → `bind_*` → render metadata | `header`, `footer` |
| **C — Per body row** | Write layout wrappers (`body-row--2col`, etc.) + `bodyCss` | Layout shell |
| **D — Per cell** | `list_*_templates` → `select_*` → **`preview_*_html`** → `bind_*_slots` | Template HTML per cell |
| **E — Assemble** | Insert preview HTML into layout cells; minor wrapper tweaks only | **`body.html`** |
| **F — Finalize** | `validate_body_html` → `finalize_post_design` | `PostDesignSpec` |

#### Hard constraints — new §3

| Rule | Requirement |
|------|-------------|
| Body required | `body.html` and `body.css` non-empty |
| Canvas fit | No scroll on artboard; body lives in space between header and footer |
| Copy | Use Agent 1 strings verbatim in text nodes (minor punctuation ok) |
| Theme | Colors/fonts via **CSS variables** only |
| Inspector | Every user-visible string: `data-type="text"` + unique `data-slot="..."` |
| Containers | Major regions: `data-type="container"` |
| Header/footer | `source: "template"` + real `templateId` from tools |
| Body cells | **Must** use `preview_*_html` for card/diagram/svg when catalog match exists |
| Wrapper CSS | LLM may write grid/gap/column rules only |
| Inner card HTML | From template tools — do not regenerate |
| Forbidden | `LayoutDocument`, freehand full-card HTML when templates exist |

#### HTML/CSS standards — new §4 (appendix for Agent 2 prompt)

Copy this block into `AGENT2_*_PROMPT.md` as its own section:

**Body wrapper**

- Root: `<section class="infographic-body" data-type="container">`
- Multi-row body: CSS Grid on wrapper (`grid-template-rows: auto auto auto; gap: 16px`)
- Each row: nested grid or flex for 2-col / 3-col

**Row example (2-column compare) — HTML**

    <div class="body-row body-row--2col" data-type="container" data-slot="row_compare">
      <div class="body-col body-col--positive" data-type="container" data-slot="col_do">...</div>
      <div class="body-col body-col--negative" data-type="container" data-slot="col_dont">...</div>
    </div>

**Matching CSS**

    .body-row--2col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .body-col--positive { background: color-mix(in srgb, var(--accent) 12%, var(--card-bg)); }

**Sizing**

- `min-height: 0`, `flex: 1` on body wrapper inside artboard flex column
- Prefer `rem` / `%`; small gaps may use 8px / 12px / 16px
- Do not exceed canvas width/height on root

**Cell placement pattern**

    <div class="body-row body-row--2col" data-type="container" data-slot="row_compare">
      <div class="body-cell" data-slot="row_compare_left">
        <!-- paste output of preview_card_html here -->
      </div>
      <div class="body-cell" data-slot="row_compare_right">
        <!-- paste output of preview_card_html here -->
      </div>
    </div>

#### Tools — replace §5

| Tool | When |
|------|------|
| `get_canvas_context` | Start |
| `list_header_templates` / `select_header_template` / `bind_header_slots` | Header |
| `list_footer_templates` / `select_footer_template` / `bind_footer_slots` | Footer |
| `list_card_templates` / `select_card_template` | Each body cell (card) |
| **`preview_card_html`** | **Required** before adding cell HTML |
| `list_html_diagram_templates` / `preview_html_diagram_html` | Diagram cells |
| `filter_svg_diagrams` / `preview_svg_diagram_html` | SVG cells |
| `bind_card_slots` / `bind_diagram_slots` / `bind_svg_diagram_slots` | Apply ContentPlan copy |
| **`validate_body_html`** | Before finalize |
| **`finalize_post_design`** | Once valid |

Remove: `validate_layout_document`, `finalize_layout_document`, `get_pattern_template`, grid placement tools.

#### Output schema — new §6

Document `PostDesignSpec` (see §1.3 in this plan). Stress:

- `body.html` / `body.css` are the **primary** deliverable
- `layoutRationale` — short explanation of body rows (for logs/UI)
- `chatSummary` — ≤120 words for user

#### Repair loop — new §7

When `validate_body_html` returns errors:

| Error type | Fix |
|------------|-----|
| `overflow` | Reduce rows, font-size, or padding in `body.css` |
| `missing_data_slot` | Add `data-slot` to text nodes |
| `hardcoded_color` | Replace with `var(--*)` |
| `theme` | Ensure wrapper inherits artboard variables |

**Do not** restart from Agent 1 unless copy is wrong. **Do not** fall back to `LayoutDocument`.

---

### Orchestrator & user-message templates

**After Agent 1 completes**, the message to Agent 2 should look like:

```text
ContentPlan (JSON):
{ ... }

Canvas: linkedin_1_1 (1080×1080).

Tasks:
1. get_canvas_context.
2. Header/footer: list → select → bind templates.
3. For each body section: plan row/column layout, then per cell list → select → preview_*_html → bind slots → place in layout.
4. Write body.css for layout wrappers only.
5. validate_body_html → finalize_post_design.
```

**Do not inject:** `globalGridPlan`, `rowSpanHint`, or “place on 12×24 grid”.

**Stream labels (UI):** rename “Compiling layout” → “Designing body layout”; “Layout valid” → “Body HTML valid”.

---

### `INFOGRAPHICS_AGENT_IMPLEMENTATION_GUIDE.md` — prompt-adjacent updates

| Topic | Change |
|-------|--------|
| Pipeline diagram | Agent 2 → `PostDesignSpec` → `compose_post_document` → iframe |
| Success criteria | Remove `compileLayoutDocument` |
| Fixtures | Add HTML body golden files under `fixtures/post-design/` |
| Agent 1 contract name | `StrategistHandoff` → `ContentPlan` in prose |

---

### Prompt refactor checklist (order of work)

1. [ ] Add **Canvas & document model** block to both prompt files  
2. [ ] Rewrite Agent 1 §1, §2, §3, §6, §7, §8; implement `finalize_content_plan` in backend Zod + tool  
3. [ ] Rewrite Agent 2 from scratch (role, phases, HTML appendix, tools, repair)  
4. [ ] Implement `validate_body_html`, `finalize_post_design` tools  
5. [ ] Update orchestrator user payload to Agent 2 (ContentPlan only)  
6. [ ] Update `paths.ts` if Agent 2 file renamed  
7. [ ] Remove or archive grid-specific few-shot examples in backend tests  
8. [ ] Golden test: sparse brief → ContentPlan with `layoutIntent` → PostDesignSpec with multi-row `body.html`

---

### Composer (not an LLM prompt)

No system prompt. Composer code should document in comments:

- Input: `PostDesignSpec`
- Never mutate `body.html` except sanitization / mount injection for `embeddedTemplates`
- Output: `{ html, css }` for `setHtmlCss`

---

## Refactor checklist

### Backend

1. `get_canvas_context` tool
2. Agent 2 prompt + `finalize_post_design` with `body.html` / `body.css`
3. `validate_body_html`
4. `compose_post_document` (header + body + footer)
5. Orchestrator: content → body generation → compose → stream

### Frontend (`/`)

1. `applyPostDesign(spec)` → `setHtmlCss`
2. Migrate agentsV2 to html canvas store
3. Chat → canvas on `composition.document.ready`

---

## Notes on LLM body HTML

1. **Canvas-bound** — body fits space between header and footer.
2. **Layout vs content CSS** — `body.css` styles **wrappers** (grid, flex, gap); template CSS comes with `preview_*` fragments (merged at compose time).
3. **Theme tokens** — wrapper CSS uses `var(--*)` only.
4. **Inspector** — preserve template `data-slot` nodes; layout wrappers use `data-type="container"`.
5. **Template-first** — if `preview_card_html` exists for the intent, use it; freehand HTML only as last resort.
6. **No archetype registry** — row count/pattern from brief, not preset post types.

---

## Deliverables

- Sparse briefs → complete `ContentPlan` with clear `layoutIntent` per body section
- Body = **LLM layout** + **catalog template HTML** inside cells, finalized as `bodyHtml` + `bodyCss`
- Header/footer from `hdr-*` / `ftr-*` via tools
- Renders on **`/`** iframe; inspector edits template slots
- No dependency on `/old` or `LayoutDocument` for new generation runs

---

## Implementation status summary

| Phase | Status | Notes |
|-------|--------|-------|
| **R0** | ✅ Done | Full read-only catalogs incl. HTML/SVG diagrams — **no `preview_*` yet** |
| **R1** | ✅ Done | `ContentPlan` v2, `templateHints`, agentsV2 + projects wired, unified types |
| **R2** | ✅ Done | Body composer agent, template previews, `PostDesignSpec`, pipeline → `composition.document.ready` |
| **R3** | ✅ Done | `applyPostDesign`, chat → canvas, project `postDesign`/`composedDocument` persistence, SSE `template.selected` / `body.assembly.completed`, HTML path off `layoutSessionStore` |
| **R4** | ✅ Done | `/old` redirects to `/`; grid APIs 410; pipeline is post-design only |
| **R5** | ✅ Done | `validate_body_html` lint rules; `test:golden-post-design` + fixtures |
