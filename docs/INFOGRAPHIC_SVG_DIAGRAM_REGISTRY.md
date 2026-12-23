# SVG Diagram Registry — Architecture & Agent Integration Plan

## Document purpose

This document defines how Naplinc integrates the **SVG diagram asset library** (`diagram_svgs/`) into the HTML infographic editor and **LLM agent pipeline**.

The library contains **2,876 SmartArt-style diagram templates** (timelines, funnels, sequences, cycles, chronology, SWOT, etc.). Each template is a **fixed-layout SVG** with **semantic placeholder slots** defined in companion JSON metadata.

The goal is not for the LLM to browse 2,876 files. The goal is a **registry-first system** where:

1. Agents output **structured diagram intent** (type, item count, orientation, items[]).
2. Code **deterministically filters** the catalog to a small candidate set (~5–20).
3. The LLM **re-ranks style variants** among candidates with explainable scores.
4. A **binder** maps content blocks → placeholder keys → rendered overlays on SVG.
5. The result merges into the artboard as a **body section** alongside headers, cards, and HTML diagrams.

**Related docs:**

- [Header Template Library](./INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md) — `hdr-*`
- [Body Template Library](./INFOGRAPHIC_BODY_TEMPLATE_LIBRARY.md) — `bdy-*`, `crd-*`
- HTML diagram library (implemented) — `diag-*`, `viz-*` in `inforgraphics_frontend/lib/templates/diagrams/`

---

## North star

```
Content plan section (diagramIntent)
        │
        ▼
┌────────────────────────────┐
│ 1. Route visual registry   │  svg vs card vs html-diagram vs chart
└─────────────┬──────────────┘
              ▼
┌────────────────────────────┐
│ 2. Filter SVG catalog      │  type, count, orientation, icons (code)
└─────────────┬──────────────┘
              ▼
┌────────────────────────────┐
│ 3. LLM select template     │  pick 1 of ~10 style variants + reason
└─────────────┬──────────────┘
              ▼
┌────────────────────────────┐
│ 4. Bind placeholder slots  │  items[] → step_text_1, icon_1, title, …
└─────────────┬──────────────┘
              ▼
┌────────────────────────────┐
│ 5. Render hybrid section     │  inline SVG + HTML text/icon overlays
└─────────────┬──────────────┘
              ▼
     mergeIntoArtboard() bodySections[]
```

### Success criteria

| Milestone | Target |
|-----------|--------|
| **Phase A** | Normalized catalog synced to frontend; dev gallery previews 1 pilot type (sequence/timeline, count 3–5) |
| **Phase B** | `renderSvgDiagram()` with placeholder overlays, editor chrome stripped, basic theme recolor |
| **Phase C** | Agent tools: list → filter → select → bind; golden tests on 20 briefs |
| **Phase D** | Body stack in HTML editor; SVG diagrams add/swap alongside cards and `diag-*` |
| **Phase E** | Full type coverage (funnel, cycle, chronology, swot); production theme + export QA |

---

## Current asset inventory

### Location

| Asset | Path | Count |
|-------|------|-------|
| Catalog index | `diagram_svgs/svg_registry.json` | 2,876 entries |
| SVG files | `diagram_svgs/svgs_download/*.svg` | 2,876 |
| Companion metadata | `diagram_svgs/svgs_download/*.json` | 2,876 |

**Not yet integrated** into `inforgraphics_frontend/`. Registry `path` fields (e.g. `/templates/chronology/...`) do not match on-disk layout; normalization required at import.

### Catalog entry (index) — fields agents use for filtering

Example from `svg_registry.json`:

```json
{
  "id": "838F928E6794D770F376ED979AF6D5A4",
  "template_id": "chronology-arc-v1--family--2",
  "name": "chronology",
  "display_name": "Chronology Arc",
  "type": "chronology",
  "category": "chronology-arc",
  "template_base": "chronology-arc",
  "template_version": "v1",
  "count": 2,
  "min_count": 2,
  "max_count": 8,
  "orientation": "horizontal",
  "has_icons": true,
  "has_text": true,
  "require_central_subject": false,
  "dimensions": { "width": 816, "height": 270 },
  "path": "/templates/chronology/chronology-arc-v1--family--2.svg"
}
```

### Naming convention

```
{template_base}-v{styleVariant}--family--{itemCount}
```

| Segment | Meaning |
|---------|---------|
| `template_base` | Diagram family (e.g. `funnel-stages`, `timeline-vertical`) |
| `v{styleVariant}` | Visual style version (`v1`, `v4`, `color-v4`, `hflip-v6`, …) |
| `family--{N}` | **Layout authored for exactly N items** (steps, nodes, stages) |

**Critical rule:** The agent must pick a template whose `count` equals the brief’s item count. There is no runtime “add node” without switching to a different `--family--N` SVG.

### Companion JSON — slot contract per template

Each `{template_id}.json` defines how content binds to SVG element IDs.

Example (`timeline1-color-v4--family--3.json`):

```json
{
  "id": "timeline1-color-v4--family--3",
  "diagram_type": "timeline-horizontal",
  "steps": 3,
  "has_icons": true,
  "has_text": false,
  "placeholders": {
    "icon_1": "#ic-cc-3",
    "icon_2": "#ic-cc-2",
    "icon_3": "#ic-cc-1",
    "step_text_1": "#tx-cb-1",
    "step_text_2": "#tx-ct-2",
    "step_text_3": "#tx-cb-3"
  },
  "layout_structure": {
    "orientation": "horizontal",
    "has_title": true,
    "has_buttons": true
  },
  "dimensions": { "width": 648, "height": 540 }
}
```

### SVG element ID conventions

| Prefix | Role | Production handling |
|--------|------|---------------------|
| `tx-*` | Text placeholder zones (bounding rects) | Overlay HTML text with `data-slot` |
| `ic-*` | Icon placeholder zones | Overlay emoji/icon/image |
| `bt-*` | Editor UI (add/remove nodes) | **Strip** — never render in product |
| paths, lines, groups | Fixed diagram chrome | Keep; optionally recolor for theme |

Text is usually **not embedded** in the SVG. Content is injected at placeholder bounds parsed from companion `shapes.rect` + `transform`.

---

## Catalog statistics (routing reference)

| `type` | Entries | Typical use |
|--------|---------|-------------|
| `sequence` | 911 | Process steps, pipelines, workflows |
| `funnel` | 577 | Conversion funnels, marketing stages |
| `timeline-vertical` | 468 | Vertical roadmaps |
| `cycle` | 323 | Hub-and-spoke, loops |
| `chronology` | 247 | Dated / ordered timelines |
| `timeline` | 239 | General timelines |
| `cycle2`, `cycle3` | 83 | Cycle variants |
| `timeline-horizontal` | 18 | Explicit horizontal timelines |
| `swot` | 10 | 2×2 SWOT matrix |

- **203** unique `category` values  
- **~1,305** unique `(template_base, count)` combinations  
- **~2.2** style variants per `(template_base, count)` on average  
- **Item count range:** 1–16 (`count` / `--family--N`)

---

## Where SVG diagrams sit in the full document model

A complete infographic is a **stack of typed body sections**:

```typescript
type BodySection =
  | { kind: "header"; templateId: string; slots: HeaderSlotPayload }
  | { kind: "card"; templateId: string; slots: CardSlotPayload }
  | { kind: "html-diagram"; templateId: string; slots: DiagramSlotPayload }
  | { kind: "svg-diagram"; templateId: string; slots: SvgDiagramSlotPayload }
  | { kind: "footer"; templateId: string; slots: FooterSlotPayload };
```

### Registry routing — which visual system to use

The **content strategist agent** (or a deterministic router) assigns each section a `visualRegistry` before template selection:

| Section intent | Preferred registry | Example template IDs |
|----------------|-------------------|----------------------|
| Hero / title band | `header` | `hdr-b-09-single-highlight-word` |
| Rich designed block (audit, dual-track, stat list) | `card` | `crd-37-audit-sheet` |
| Simple bar / donut / progress chart | `html-diagram` | `viz-01-bar-horizontal`, `viz-03-donut-chart` |
| Simple I/O matrix, HTML timeline | `html-diagram` | `diag-03-io-matrix`, `diag-01-timeline-horizontal` |
| **Premium timeline / funnel / cycle / sequence** | **`svg-diagram`** | `timeline1-color-v4--family--3` |
| Two-column comparison, KPI cards | `card` | `crd-15-perspective-split`, `viz-01-bar-horizontal` |
| Long prose, bullet list | `body-section` (future `bdy-*`) | TBD |

**Rule:** Use **SVG registry** when the section is **process / timeline / funnel / cycle / SWOT** with a **fixed node count**. Use **cards** for comparison tables and rich panels. Use **html-diagram** for lightweight charts and quick structural layouts.

---

## Agent-facing data contracts

### 1. Diagram intent (output of Content Strategist)

Produced per body section **before** template selection. Maps naturally from plans like `sample_agent1.json`.

```typescript
type DiagramSemanticType =
  | "process_sequence"
  | "process_timeline"
  | "process_timeline_vertical"
  | "funnel_stages"
  | "hub_cycle"
  | "chronology"
  | "swot_matrix"
  | "input_output_flow";  // often better as diag-03-io-matrix

type DiagramIntent = {
  semanticType: DiagramSemanticType;
  itemCount: number;           // must match SVG --family--N
  orientation?: "horizontal" | "vertical" | "unknown";
  needsIcons?: boolean;
  needsTitle?: boolean;
  needsCentralSubject?: boolean;  // hub/cycle diagrams
  items: Array<{
    title: string;
    body?: string;
    icon?: string;             // emoji or icon key
    label?: string;            // optional short label (SWOT quadrant, etc.)
  }>;
  sectionTitle?: string;
  sectionSubtitle?: string;
};
```

**Example** — from `sample_agent1.json` `process_breakdown`:

```json
{
  "semanticType": "process_sequence",
  "itemCount": 3,
  "orientation": "horizontal",
  "needsIcons": true,
  "needsTitle": true,
  "sectionTitle": "How AI Streamlines Creative Execution",
  "sectionSubtitle": "The 3-step automation engine running your design system.",
  "items": [
    {
      "title": "Automate Iterations",
      "body": "Let machine learning models handle colorways, sizing, and basic element positioning.",
      "icon": "🔄"
    },
    {
      "title": "Generate Concepts",
      "body": "Input raw text prompts to instantiate diverse style variations instantly.",
      "icon": "✨"
    },
    {
      "title": "Smart Suggestions",
      "body": "Real-time design linting and predictive recommendations to match target layouts.",
      "icon": "🧠"
    }
  ]
}
```

### 2. Semantic type → registry filter map

Used by **deterministic pre-filter** (no LLM):

| `semanticType` | Registry `type` values | Registry `category` hints |
|----------------|------------------------|---------------------------|
| `process_sequence` | `sequence` | `sequence-pipeline`, `sequence-snake-compact`, `sequence-folded-compact` |
| `process_timeline` | `timeline`, `timeline-horizontal`, `chronology` | `timeline-formal`, `chronology-arc`, `chronology-boxes-compact` |
| `process_timeline_vertical` | `timeline-vertical` | `timeline-vertical`, `timeline-vertical-alternate` |
| `funnel_stages` | `funnel` | `funnel-stages`, `funnel-pyramid`, `funnel-cone` |
| `hub_cycle` | `cycle`, `cycle2`, `cycle3` | `cycle-center`, `cycle-circles` |
| `chronology` | `chronology` | `chronology-*` |
| `swot_matrix` | `swot` | `swot` |
| `input_output_flow` | — | Prefer `html-diagram`: `diag-03-io-matrix` |

Additional filters always applied:

- `count === diagramIntent.itemCount` (exact match preferred; fallback: nearest ±1 with warning)
- `orientation` when specified
- `has_icons === true` when `needsIcons`
- `require_central_subject === true` when `needsCentralSubject`

### 3. Normalized catalog entry (app-facing)

Generated once at build/import from `svg_registry.json` + companion JSON:

```typescript
type SvgDiagramCatalogEntry = {
  id: string;                    // template_id
  displayName: string;
  type: string;
  category: string;
  templateBase: string;
  templateVersion: string;
  count: number;
  orientation: string;
  hasIcons: boolean;
  hasText: boolean;
  requireCentralSubject: boolean;
  width: number;
  height: number;
  rank: number;
  placeholderKeys: string[];       // keys from companion placeholders {}
  bindingProfile: string;        // e.g. "timeline-horizontal-v1", "funnel-v4"
  assetPaths: {
    svg: string;
    meta: string;
  };
  selectionHints: {
    bestFor: string[];
    avoidWhen: string[];
    visualWeight: "low" | "medium" | "high";
    formality: "casual" | "professional" | "corporate";
  };
  contentSignals: {
    semanticTypes: DiagramSemanticType[];
    minItemCount: number;
    maxItemCount: number;
    keywords: string[];
  };
};
```

`selectionHints` and `contentSignals` are **derived by script** from `type`, `category`, `orientation`, and `count` — they are not in the raw registry today.

### 4. Bound slot payload (input to renderer)

```typescript
type SvgDiagramSlotPayload = {
  title?: string;
  subtitle?: string;
  placeholders: Record<string, string>;  // semantic key → rendered string
  icons?: Record<string, string>;        // icon_1 → emoji or URL
};
```

Binding rules map `DiagramIntent.items[]` → `placeholders` keys from companion JSON. Per-category binders handle naming differences:

| Profile | Typical keys |
|---------|--------------|
| Timeline / sequence | `step_text_1`, `icon_1`, `title` → `#tx-cb-title` |
| Funnel | `text_1`, `icon_1`, … |
| Cycle (hub) | `central_text`, `spoke_text_1`, `icon_1`, … |
| SWOT | `quadrant_1_title`, `quadrant_1_body`, … |

---

## LLM selection pipeline (detailed)

### Principle

> **Filter in code, choose style in LLM, bind with rules (+ LLM fallback).**

The LLM never receives all 2,876 templates. Typical flow reduces to **5–20 candidates**.

### Step 0 — Section planning (Content Strategist agent)

Input: user brief  
Output: ordered sections, each with `sectionRole` and either card/diagram intent

```json
{
  "id": "process_breakdown",
  "order": 3,
  "sectionRole": "process",
  "visualRegistry": "svg-diagram",
  "diagramIntent": { "...": "see DiagramIntent above" }
}
```

### Step 1 — Deterministic filter (`filter_svg_diagrams`)

**Tool (backend, no LLM):**

```typescript
filterSvgDiagrams({
  semanticType: "process_sequence",
  itemCount: 3,
  orientation: "horizontal",
  needsIcons: true,
  preset: "linkedin_1_1",
  limit: 20
}): SvgDiagramCatalogEntry[]
```

Scoring within filter (code):

| Signal | Weight |
|--------|--------|
| Exact `count` match | Required |
| `type` / `category` match semantic map | High |
| `orientation` match | Medium |
| `has_icons` match | Medium |
| Fits artboard width at reasonable scale | Medium |
| Lower `rank` (catalog preference) | Tie-break |

Output: `{ candidates: CatalogEntry[], filterReason: string }`

### Step 2 — LLM style selection (`select_svg_diagram_template`)

**Tool input:** brief excerpt + `diagramIntent` + **filtered candidates only** (id, displayName, category, dimensions, rank)

**Tool output:**

```json
{
  "templateId": "timeline1-color-v4--family--3",
  "score": 0.91,
  "reason": "Horizontal 3-step timeline with icon slots matches the process breakdown section.",
  "alternatives": [
    { "templateId": "sequence-pipeline-v2--family--3", "score": 0.84 }
  ]
}
```

**LLM prompt constraints:**

- Must pick `templateId` from provided candidates only
- Must respect `itemCount` (already enforced by filter)
- Prefer simpler layouts for text-heavy items (long `body` strings)
- Avoid hub/cycle templates unless `needsCentralSubject`

### Step 3 — Slot binding (`bind_svg_diagram_slots`)

**Primary: rule-based binder** using companion `placeholders` map.

```typescript
bindSvgDiagramSlots({
  templateId: "timeline1-color-v4--family--3",
  diagramIntent: { ... }
}): SvgDiagramSlotPayload
```

Rules:

1. `sectionTitle` → title placeholder if `layout_structure.has_title`
2. For each `items[i]`: combine `title` + `\n` + `body` → `step_text_{i+1}` (or category-specific key)
3. `items[i].icon` → `icon_{i+1}` if key exists
4. Truncate per slot max length (derive from placeholder rect width/height)
5. If key missing, log warning and append to nearest text slot

**LLM fallback** only when `bindingProfile` is unknown or placeholder keys are irregular.

### Step 4 — Render (`renderSvgDiagram`)

See Phase B. Output: HTML fragment for one body section with:

- Inline SVG (sanitized, `bt-*` removed)
- Absolutely positioned HTML overlays at placeholder bounds
- `data-slot`, `data-section="svg-diagram"`, `data-template-id`
- Theme recolor applied to SVG strokes/fills

### Step 5 — Compose (`mergeIntoArtboard`)

Append to `bodySections[]` below header seam. Preserve sibling sections on swap.

---

## Agent tools specification

Mirror the [header tools](./INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md#agent-tools-backend):

| Tool | Input | Output |
|------|-------|--------|
| `list_svg_diagram_types` | `{}` | Semantic types + registry type map + counts |
| `filter_svg_diagrams` | `{ semanticType, itemCount, orientation?, needsIcons?, limit? }` | `{ candidates[], filterReason }` |
| `get_svg_diagram_template` | `{ templateId }` | Full manifest + placeholder schema + dimensions |
| `select_svg_diagram_template` | `{ brief, diagramIntent, candidates[] }` | `{ templateId, score, reason, alternatives[] }` |
| `bind_svg_diagram_slots` | `{ templateId, diagramIntent }` | `{ slots: SvgDiagramSlotPayload }` |
| `render_svg_diagram_preview` | `{ templateId, slots, preset }` | `{ html, css, validation }` |

**Logging (tuning):** Persist `{ sectionId, templateId, semanticType, itemCount, score, reason, timestamp }` for every selection.

---

## Rendering architecture (Phase B target)

### Hybrid model (recommended)

```
┌─────────────────────────────────────────────┐
│  .svg-diagram-section                        │
│  ┌─────────────────────────────────────────┐ │
│  │  inline <svg> (geometry, recolored)      │ │
│  └─────────────────────────────────────────┘ │
│  ┌─────────────────────────────────────────┐ │
│  │  HTML overlay layer                      │ │
│  │  [data-slot=step_text_1] at tx-cb-1 bbox │ │
│  │  [data-slot=icon_1] at ic-cc-1 bbox      │ │
│  └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

### Renderer steps

1. Load SVG string + companion JSON
2. **Sanitize:** remove `bt-*` elements (editor chrome)
3. **Recolor:** map common hex fills/strokes → CSS variables (`--accent`, `--sage`, `--coral`, …)
4. **Parse bounds:** for each placeholder target ID, read rect from companion `shapes` or query SVG DOM
5. **Build overlays:** HTML divs/spans positioned with `transform` + `width/height` from bounds
6. **Scale:** wrap in container that scales to artboard section width (max ~960px content area)
7. **Validate:** required placeholder keys filled; text length within bounds

### Theme recolor

SVG assets use hardcoded hex (e.g. `#3cc583`, `#4987ec`). Phase B uses a **palette substitution table**:

```typescript
const RECOLOR_MAP = [
  { from: "#3cc583", to: "var(--sage)" },
  { from: "#4987ec", to: "var(--accent)" },
  // … built from theme store / colorPalette in content plan
];
```

Phase E: smarter clustering (group by hue role: primary, secondary, neutral, alert).

### Inspector compatibility

Overlays must use:

- `data-type="text"` for editable copy
- `data-slot="{placeholderKey}"` matching bound keys
- `data-section="svg-diagram"`

SVG geometry itself is not directly text-editable; user edits overlay text (same as current iframe inspector pattern).

---

## Implementation phases

### Phase A — Foundation & dev gallery

**Goal:** Prove one diagram type end-to-end in isolation.

| Task | Expected output |
|------|-----------------|
| Import script: merge registry + companion JSON → `public/templates/svg-diagrams/catalog.json` | Normalized catalog with `placeholderKeys`, fixed asset paths |
| Copy or symlink SVG + JSON assets into frontend public dir | Static serving at `/templates/svg-diagrams/assets/` |
| `lib/templates/svgDiagrams/` module | types, loadCatalog, loadTemplateBundle |
| Pilot filter: `sequence` + `timeline-horizontal`, count 3–5 | `filterSvgDiagrams()` unit tests |
| `/dev/svg-diagram-templates` gallery | List, filter by type/count, preview one template |

**Exit criteria:** Pick `timeline1-color-v4--family--3`, see SVG in iframe with hardcoded sample text overlays.

**Not in scope:** Agent tools, theme recolor, editor integration.

---

### Phase B — Renderer & binding

**Goal:** Production-quality render from `DiagramIntent` → HTML section.

| Task | Expected output |
|------|-----------------|
| `parsePlaceholderBounds()` from companion JSON | `{ key, x, y, width, height }[]` |
| `sanitizeSvgEditorChrome()` | Strip `bt-*` |
| `bindSvgDiagramSlots()` per binding profile | timeline, funnel pilot binders |
| `renderSvgDiagram()` | Hybrid SVG + overlay HTML + scoped CSS |
| Basic recolor pass | Theme variables applied to SVG |
| Validation | Required placeholders filled; warn on truncation |

**Exit criteria:** `render_svg_diagram_preview` tool returns valid HTML for 10 fixture intents across 3 types.

---

### Phase C — Agent integration

**Goal:** LLM can select and bind SVG diagrams from a content plan.

| Task | Expected output |
|------|-----------------|
| Sync catalog to backend (or shared package) | Same `catalog.json` in API layer |
| Implement 6 agent tools (see table above) | Registered in agentsV2 tool router |
| `semanticType` router in Content Strategist prompt | Sections tagged with `visualRegistry: "svg-diagram"` |
| Golden tests: 20 briefs → expected `templateId` top-1 | CI script `test:svg-diagram-selection` |
| Selection logging | DB or file log for tuning |

**Exit criteria:** Given `sample_agent1.json`-style plan, agent returns `templateId` + bound slots for `process_breakdown` without human intervention.

---

### Phase D — Product integration (HTML editor)

**Goal:** Users and agents see SVG diagrams in the live canvas.

| Task | Expected output |
|------|-----------------|
| Extend `htmlCanvasSessionStore` with `bodySections[]` | Typed section stack |
| SVG diagram picker in sidebar (filtered by type/count) | Like `HeaderTemplatePickerPanel` |
| Swap / add / reorder body sections | Preserve header + siblings |
| Apply agent result to canvas | Chat → diagram applied |
| Export composed HTML | Header + body[] including SVG sections |

**Exit criteria:** User adds a 3-step timeline SVG below header; edits overlay text in inspector; exports HTML.

---

### Phase E — Scale & quality

**Goal:** Full library usable with consistent quality.

| Task | Expected output |
|------|-----------------|
| Binding profiles for all major `type` values | sequence, funnel, cycle, chronology, swot, timeline-vertical |
| Expand selectionHints on all catalog entries | Agent ranking quality |
| Advanced theme recolor | Map from `colorPalette` in content plan |
| Visual regression smoke tests | Top template × preset screenshots |
| Deprecate duplicate HTML diagrams where SVG supersedes | Document `replacedBy` links |
| Performance: lazy-load SVG assets | Catalog index only until template selected |

**Exit criteria:** Agent reliably picks SVG for process/timeline/funnel sections across 50 test briefs; p95 selection latency acceptable.

---

## Content plan mapping examples

### `sample_agent1.json` section routing

| Section ID | Recommended registry | Reason |
|------------|---------------------|--------|
| `hero_header` | `header` (`hdr-*`) | Title/subtitle hero |
| `context_comparison` | `card` or `html-diagram` | Two-column compare — no native VS table in SVG registry |
| `process_breakdown` | **`svg-diagram`** | 3 steps + icons → `sequence` or `timeline`, count=3 |
| `proof_metrics` | `card` or `viz-*` | KPI cards / bar chart — not SVG registry strength |
| `motivational_closure` | `footer` or `card` | CTA band |

### Decision tree (for router prompt)

```
Does section have ordered steps/phases with equal visual weight?
  YES → itemCount = len(steps)
    → Is it a funnel/conversion narrative?
      YES → semanticType = funnel_stages
      NO → Is vertical layout requested?
        YES → process_timeline_vertical
        NO → process_sequence OR process_timeline
  NO → Does section have a central hub with radiating items?
    YES → hub_cycle (needsCentralSubject)
  NO → Is it SWOT / 2×2?
    YES → swot_matrix
  NO → Route to card / html-diagram / bdy-* (not SVG registry)
```

---

## Relationship to existing `diag-*` HTML diagrams

| Aspect | `diag-*` / `viz-*` (HTML) | `svg-diagram` registry |
|--------|---------------------------|-------------------------|
| Count | 6 templates | 2,876 templates |
| Text editing | Native HTML slots | HTML overlays on SVG |
| Theming | CSS tokens | Recolor pass required |
| Charts | Computed bar/donut | Not included — use `viz-*` |
| Premium layouts | Limited | Extensive (funnel, cycle, chronology) |
| Agent selection | Small catalog, direct | **Must filter first** |

**Coexistence:** Keep both. Router sends simple charts to `viz-*`, premium process diagrams to SVG registry.

Optional later: add `replacedBy` in `diag-01-timeline-horizontal` manifest pointing to SVG equivalent.

---

## Testing strategy

| Layer | What | How |
|-------|------|-----|
| Catalog import | Schema, asset paths, placeholder keys | `validate-svg-diagram-catalog.mjs` |
| Filter | Correct candidates for semanticType + count | Unit tests with fixed intents |
| Binder | items[] → placeholder keys | Snapshot tests per binding profile |
| Render | SVG loads, bt-* stripped, overlays aligned | Playwright screenshot diff |
| Agent selection | Brief → templateId | 20 golden JSON fixtures |
| Theme | Recolor does not break contrast | Visual QA checklist |
| Inspector | Overlay text editable after render | Manual + automated click tests |

---

## Risks & mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| 2,876 templates overwhelm agents | Wrong picks, high token cost | **Never** expose full catalog; filter → rank pipeline |
| Item count mismatch (brief has 4, no `--family--4`) | Broken layout | Fallback to nearest count + warn; planner adjusts item count |
| Hardcoded SVG colors clash with brand | Off-brand output | Recolor map from content plan palette |
| Placeholder naming inconsistent across categories | Bind failures | Per-category binding profiles + LLM fallback |
| Long text overflows placeholder rects | Clipped/ugly text | `maxLength` per slot; agent truncates with ellipsis |
| SVG scale on 1080×1080 artboard | Too small/large | Section wrapper with responsive scale + max height |
| Duplicate work vs `diag-*` | Maintenance drift | Router rules; document which registry owns which intent |

---

## File layout (target)

```
diagram_svgs/                          # Source assets (repo root)
  svg_registry.json
  svgs_download/*.svg
  svgs_download/*.json

inforgraphics_frontend/
  public/templates/svg-diagrams/
    catalog.json                       # Generated normalized catalog
    assets/{template_id}.svg
    assets/{template_id}.json
  lib/templates/svgDiagrams/
    types.ts
    loadSvgDiagramCatalog.ts
    filterSvgDiagrams.ts
    bindSvgDiagramSlots.ts
    renderSvgDiagram.ts
    parsePlaceholderBounds.ts
    recolorSvg.ts
    bindingProfiles/
      timeline-horizontal.ts
      funnel.ts
      sequence.ts
      cycle.ts
  scripts/
    import-svg-diagram-catalog.mjs
    validate-svg-diagram-catalog.mjs
  app/dev/svg-diagram-templates/page.tsx

backend/ (Phase C)
  modules/.../tools/svgDiagramTools.ts
```

---

## Quick reference — what agents need to decide easily

1. **`visualRegistry`** — `svg-diagram` vs `card` vs `html-diagram` vs `header` (section level)
2. **`semanticType`** — process_sequence, funnel_stages, hub_cycle, … (intent level)
3. **`itemCount`** — must match `--family--N` (structural constraint)
4. **`templateId`** — chosen from **filtered** candidates only (style level)
5. **`placeholders`** — bound strings/icons (content level)

The LLM should **never** invent SVG markup or pixel positions. It outputs **intent + content**; code handles **filter, geometry, and render**.

---

## Next action

Start **Phase A** with:

1. `import-svg-diagram-catalog.mjs` — normalize registry + enrich with `placeholderKeys`
2. Pilot gallery for `sequence` and `timeline-horizontal`, count 3–5
3. Manual bind + overlay proof for `timeline1-color-v4--family--3`

Then proceed to Phase B renderer before wiring agents (Phase C).
