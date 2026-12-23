# Infographic Body Template Library — Architecture & Implementation Plan

## Document purpose

This document defines how Naplinc will extend the [Header Template Library](./INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md) to **body sections** — the content between header and footer on a LinkedIn infographic.

Body content is not one layout. It is a **stack of section blocks**, each block combining:

1. A **section layout template** (how items are arranged on the artboard)
2. A **card / cell shell** (visual container for each unit of information)
3. An **information format** (what semantic shape the content takes — stat, feature, list item, step, etc.)

The LLM does not invent HTML. It **selects** from registries, **binds** slots from the brief, and **composes** a document:

```
Brief + semantic blocks
  → pick section template(s)
  → pick card shell + information format per section
  → bind slots (including repeatable items[])
  → render body HTML stack
  → merge below header seam
```

---

## North star

```
Strategy output (sections, blocks, narrative roles)
        │
        ▼
┌───────────────────────────┐
│ 1. Plan body composition  │  Which sections, in what order, how many items
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│ 2. Select section template│  e.g. bdy-c-12-feature-grid-3col
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│ 3. Select card + format   │  cardVariant=outline, infoFormat=feature
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│ 4. Bind slots + items[]   │  title, items[{icon,title,body}], …
└─────────────┬─────────────┘
              ▼
     renderBodySection() × N → mergeIntoArtboard()
```

### Success criteria

| Milestone | Target |
|-----------|--------|
| Phase B0 | Schema, shared CSS, 3 pilot body sections end-to-end in dev gallery |
| Phase B1 | 40+ section templates + card shell library registered |
| Phase B2 | Body sections swappable / addable in main HTML editor |
| Phase B3 | Agent tools select section + card + format from brief with explainable scores |
| Phase B4 | Full document composition manifest (header + body[] + footer) |

---

## Current state (baseline)

| Stack | Location | Body handling today |
|-------|----------|---------------------|
| **HTML iframe editor** | `inforgraphics_frontend/` | Legacy monolithic fixture `sample-design-levels.html` — level bands (`.level`), tile cards (`.tile`), arrows, footer; no template IDs |
| **LayoutDocument pipeline** | `inforgraphics_backend/…/layoutCompiler/patterns/` | 5 body-ish patterns: `features_row_icons`, `stats_row_cards`, `syllabus_list`, `comparison_two_column`, `footer_body` — grid placement only |
| **Card presets (JSON editor)** | `lib/cards/cardPresets.ts`, `types/cardStyles.ts` | 9 `CardVariant` shells + 5 `CardSemantic` + 4 `CardLayout` — used in LayoutDocument, not HTML templates |
| **Semantic blocks (agentsV2)** | `semanticLayoutSpec.schema.ts` | `text`, `kpi`, `feature`, `list_item` block types with roles: title, subtitle, body, stat, label, caption |
| **Header library (done)** | `public/templates/headers/` | 53 header templates; body attaches at `[data-section="body"]` seam (Phase 2) |

**Gap:** No body section template ID, no card shell HTML fragments, no information-format registry, no repeatable `items[]` slot model, no agent selection for HTML body.

---

## Design principles

Extends header library principles with body-specific rules:

1. **Two registries, one compose step** — section templates and card shells are separate catalogs; a section manifest *references* allowed card shells and formats.
2. **Repeatable item slots** — most body sections use `items[]` (or `columns[]`, `steps[]`) with a per-item slot schema, not flat-only slots like headers.
3. **Information format is explicit metadata** — the LLM chooses `infoFormat: "feature"` vs `"kpi"` vs `"list_item"` before binding; do not infer only from card shape.
4. **Card shell ≠ information format** — e.g. `outline` card can hold a feature, a stat, or a quote; orthogonal axes prevent combinatorial template explosion.
5. **Section = layout grid; card = cell** — section template defines columns/rows/gaps; card template fills each cell.
6. **Narrative role drives ranking** — `proof`, `insight`, and body sections map to different template pools (same as agentsV2 `narrativeRole`).
7. **Theme via CSS variables** — `--bdy-*` tokens extend `--hdr-*` and document tokens; no hardcoded hex in template CSS.
8. **Inspector-compatible** — `data-section`, `data-slot`, `data-item-index`, `data-type` on all editable nodes.

---

## Taxonomy overview

Body library uses **three orthogonal axes**. The LLM picks one value from each (where applicable):

| Axis | Question the LLM answers | Registry |
|------|--------------------------|----------|
| **Section layout** | How are units arranged on the artboard? | `body-section` catalog (`bdy-*`) |
| **Card shell** | What visual container wraps each unit? | `body-card` catalog (`crd-*`) |
| **Information format** | What semantic shape is the content? | `info-format` enum + slot schema |

```
Section template (bdy-c-12-feature-grid-3col)
  ├── layout: 3-column grid, 1 row, gap 12px
  ├── allowedCardShells: [outline, elevated, flat]
  ├── defaultCardShell: outline
  ├── allowedInfoFormats: [feature, kpi, generic]
  └── defaultInfoFormat: feature
        │
        └── each cell renders: card shell HTML + format slot map
```

---

## Axis 1 — Section layout templates (`bdy-*`)

Grouped by **visual intent** (mirrors header groups A–H pattern).

| Group | ID prefix | Count (v1) | Section types | Primary slots |
|-------|-----------|------------|---------------|---------------|
| **A — Single block** | `bdy-a-` | 5 | Full-width paragraph; Pull quote; Callout box; Single stat hero; Image + caption | `body`, `quote`, `attribution?`, `metric?`, `image?` |
| **B — Lists** | `bdy-b-` | 6 | Bulleted list; Numbered list; Checklist; Icon list; Two-tier list; Compact list | `title?`, `items[]` → `{text, icon?}` |
| **C — Card grids** | `bdy-c-` | 8 | 2-col grid; 3-col grid; 4-col grid; 2×2 grid; 6-tile row; Masonry 3; Staggered; Icon grid | `title?`, `subtitle?`, `items[]` |
| **D — Stats / KPI** | `bdy-d-` | 5 | KPI row (3); KPI row (4); Big number + 3 stats; Before/after metrics; Progress bar row | `items[]` → `{value, label, icon?}` |
| **E — Features** | `bdy-e-` | 5 | Feature row; Feature 2×2; Feature + icon top; Feature horizontal; Feature numbered | `items[]` → `{icon, title, body}` |
| **F — Comparison** | `bdy-f-` | 4 | Two column; Versus split; Pros/cons; Table compare | `leftTitle`, `rightTitle`, `leftItems[]`, `rightItems[]` |
| **G — Process / levels** | `bdy-g-` | 6 | Steps horizontal; Steps vertical; Level band + tiles (like sample fixture); Timeline; Funnel; Roadmap | `steps[]` or `levels[]` → nested items |
| **H — Premium / special** | `bdy-h-` | 6 | Testimonial; Logo strip; Code snippet; Chart placeholder; Quote carousel; CTA band | varies |

**v1 target: ~45 section templates** (+ variants for column count / density).

### Orthogonal section modifiers (metadata, not always new IDs)

| Modifier | Values | When separate ID vs metadata |
|----------|--------|------------------------------|
| Column count | 2, 3, 4, 6 | Separate ID when grid template changes |
| Item count | 3, 4, 6, 9 | Prefer `minItems` / `maxItems` in manifest + LLM fills |
| Connector | none, arrow, dashed-track, line | Metadata when CSS-only |
| Section title | yes / no | Slot optional, not new template |

---

## Axis 2 — Card shell library (`crd-*`)

Maps to existing `CardVariant` in `types/cardStyles.ts`, authored as HTML/CSS fragments for the iframe editor.

| ID | CardVariant | Visual intent | Typical use |
|----|-------------|---------------|-------------|
| `crd-flat` | flat | Minimal fill, no shadow | Dense grids, backgrounds |
| `crd-elevated` | elevated | Soft shadow, lifted | KPI cards, primary features |
| `crd-glass` | glass | Frosted, border glow | Premium overlays |
| `crd-outline` | outline | Border only | Feature tiles, syllabus items |
| `crd-gradient` | gradient | Subtle gradient fill | Highlight cells |
| `crd-split` | split | Two-zone horizontal | Icon + text split |
| `crd-image` | image | Media-first top zone | Image + caption cards |
| `crd-statistic` | statistic | Centered stat emphasis | KPI / metric cells |
| `crd-feature` | feature | Icon + title + body layout | Default feature tile |

**v1 target: 9 card shells** (1:1 with `CardVariant`).

Each card shell manifest declares:

- Outer markup scaffold (`data-type="container"`)
- Inner zones (`data-zone="icon" | "title" | "body" | "media" | "stat"`)
- Compatible `infoFormat` values
- CSS scoped under `.crd-{id}`

---

## Axis 3 — Information format (LLM content shape)

This is what the LLM picks to decide **which slots to fill** inside a card or section. Formats map directly to agentsV2 semantic blocks.

| Format ID | Source block type | Per-item / section slots | Max length hints |
|-----------|-------------------|--------------------------|------------------|
| `generic` | `text` (body) | `text` | 280 chars |
| `title_body` | `text` title + body | `title`, `body` | title 60, body 200 |
| `kpi` | `kpi` | `value`, `label`, `icon?` | value 8, label 28 |
| `feature` | `feature` | `icon`, `title`, `body` | title 40, body 120 |
| `list_item` | `list_item` | `text`, `icon?`, `number?` | text 100 |
| `stat` | `text` role=stat | `stat`, `label` | stat 12, label 40 |
| `quote` | custom | `quote`, `attribution?` | quote 200 |
| `comparison_item` | paired list items | `text`, `polarity?` (pro/con) | text 80 |
| `step` | process blocks | `number`, `title`, `body?` | title 50 |
| `level_group` | nested section | `badge`, `label`, `items[]` → feature | see feature |
| `caption` | caption text | `caption`, `image?` | caption 80 |

### Format selection rules (for LLM prompt)

| If brief contains… | Prefer format | Prefer section group |
|---------------------|---------------|------------------------|
| 3+ KPIs / percentages | `kpi` | D — Stats |
| Feature bullets with icons | `feature` | E — Features or C — Grid |
| Ordered steps / phases | `step` | G — Process |
| “vs” / pros-cons | `comparison_item` | F — Comparison |
| Single insight paragraph | `generic` or `title_body` | A — Single block |
| Numbered syllabus / curriculum | `list_item` | B — Lists |
| Tiered levels (beginner → advanced) | `level_group` | G — Levels |

---

## Slot contract

### Section-level slots

```typescript
type BodySectionSlotKey =
  | "title"
  | "subtitle"
  | "label"
  | "body"
  | "quote"
  | "attribution"
  | "leftTitle"
  | "rightTitle"
  | "vs"
  | "cta"
  | "ctaUrl";

/** Repeatable unit — schema depends on infoFormat */
type BodyItemSlotKey =
  | "text"
  | "title"
  | "body"
  | "value"
  | "label"
  | "stat"
  | "icon"
  | "image"
  | "number"
  | "badge"
  | "polarity";

type BodyItemPayload = Partial<Record<BodyItemSlotKey, string>>;

type BodySectionSlotPayload = {
  section: Partial<Record<BodySectionSlotKey, string>>;
  items?: BodyItemPayload[];
  leftItems?: BodyItemPayload[];
  rightItems?: BodyItemPayload[];
  levels?: Array<{
    badge?: string;
    label?: string;
    items?: BodyItemPayload[];
  }>;
};
```

### Example bindings

| Section template | infoFormat | Payload shape |
|------------------|------------|---------------|
| `bdy-d-01-kpi-row-3` | `kpi` | `{ items: [{ value, label, icon }] × 3 }` |
| `bdy-e-02-feature-grid-2x2` | `feature` | `{ title?, items: [{ icon, title, body }] × 4 }` |
| `bdy-g-03-level-band-tiles` | `level_group` | `{ levels: [{ badge, label, items: feature[] }] × 3 }` |
| `bdy-f-01-two-column-compare` | `comparison_item` | `{ leftTitle, rightTitle, leftItems[], rightItems[] }` |

---

## Data model

### 1. Section manifest (`manifest.json`)

```json
{
  "id": "bdy-e-02-feature-grid-2x2",
  "version": 1,
  "group": "E",
  "name": "Feature Grid 2×2",
  "description": "Four feature cards in a 2×2 grid with optional section title.",
  "status": "active",
  "sectionRole": "body",
  "narrativeRoles": ["proof", "insight"],
  "slots": {
    "required": [],
    "optional": ["title", "subtitle"],
    "repeatable": {
      "key": "items",
      "min": 4,
      "max": 4,
      "itemSlots": {
        "required": ["icon", "title", "body"],
        "optional": []
      }
    }
  },
  "layout": {
    "structure": "grid",
    "columns": 2,
    "rows": 2,
    "gap": "md",
    "density": "comfortable"
  },
  "cardBinding": {
    "defaultShell": "crd-outline",
    "allowedShells": ["crd-outline", "crd-elevated", "crd-flat"],
    "defaultInfoFormat": "feature",
    "allowedInfoFormats": ["feature", "generic"]
  },
  "contentSignals": {
    "blockTypes": ["feature"],
    "minBlockCount": 4,
    "maxBlockCount": 4,
    "keywords": ["features", "benefits", "capabilities"]
  },
  "selectionHints": {
    "bestFor": ["feature-list", "product-overview", "how-it-works"],
    "avoidWhen": ["single-stat-only", "long-prose"],
    "visualWeight": "medium",
    "formality": "professional"
  },
  "supportsPresets": ["linkedin_1_1", "linkedin_4_5"],
  "estimatedHeightPx": { "linkedin_1_1": 420, "linkedin_4_5": 520 },
  "tags": ["grid", "feature", "2x2", "icons"],
  "files": {
    "html": "template.html",
    "css": "template.css"
  }
}
```

### 2. Card shell manifest (`manifest.json`)

```json
{
  "id": "crd-feature",
  "version": 1,
  "cardVariant": "feature",
  "name": "Feature Card",
  "zones": ["icon", "title", "body"],
  "compatibleFormats": ["feature", "generic", "list_item"],
  "layout": {
    "internal": "vertical",
    "iconPosition": "top"
  },
  "files": {
    "html": "shell.html",
    "css": "shell.css"
  }
}
```

### 3. Body composition manifest (document level)

```json
{
  "schemaVersion": 1,
  "preset": "linkedin_1_1",
  "header": {
    "templateId": "hdr-a-02-title-subtitle",
    "slots": { "title": "…", "subtitle": "…" }
  },
  "body": [
    {
      "templateId": "bdy-g-03-level-band-tiles",
      "cardShell": "crd-outline",
      "infoFormat": "level_group",
      "slots": { "levels": [ "…" ] }
    }
  ],
  "footer": {
    "templateId": "ftr-a-01-cta-simple",
    "slots": { "cta": "Follow for more" }
  }
}
```

### 4. Registries

| File | Purpose |
|------|---------|
| `public/templates/body/catalog.json` | Section template index |
| `public/templates/body-cards/catalog.json` | Card shell index |
| `public/templates/info-formats/schema.json` | Format → slot schema (machine-readable for agents) |

---

## File system layout

```
inforgraphics_frontend/
  lib/templates/
    body/
      types.ts
      catalog.ts
      renderBodySection.ts       # section manifest + card shell + format → html
      validateBodySlots.ts
      composeBodyStack.ts        # body[] → single html fragment
      mergeWithHeader.ts         # extends mergeIntoArtboard
      cards/
        loadCardShell.ts
        renderCardCell.ts        # shell + format + item slots → cell html
      selection/
        scoreBodySection.ts
        rankBodySections.ts
        selectCardAndFormat.ts   # LLM: pick shell + infoFormat for section
    shared/
      body-tokens.css            # --bdy-* spacing, grid gaps
      body-typography.css        # .bdy-title, .bdy-item-title, …
      card-shells.css            # shared crd utilities
      connectors.css             # arrows, dashed tracks (from sample fixture)

  public/templates/
    body/
      catalog.json
      bdy-e-02-feature-grid-2x2/
        manifest.json
        template.html              # grid scaffold + {{#items}} card mount points
        template.css
        preview.png
    body-cards/
      catalog.json
      crd-feature/
        manifest.json
        shell.html                 # inner zones with {{icon}} {{title}} {{body}}
        shell.css

inforgraphics_backend/
  src/modules/templates/
    body/
      bodyTemplateCatalog.ts
      tools/
        list_body_sections.tool.ts
        select_body_section.tool.ts
        select_card_and_format.tool.ts
        bind_body_slots.tool.ts
        compose_document.tool.ts
```

### HTML conventions

**Section root:**

```html
<section
  class="bdy bdy-e-02"
  data-template-id="bdy-e-02-feature-grid-2x2"
  data-section="body-block"
  data-info-format="feature"
  data-card-shell="crd-outline"
>
  <h2 class="bdy-title" data-slot="title" data-type="text">{{title}}</h2>
  <div class="bdy-grid bdy-grid--2x2" data-type="container">
    <!-- repeat region -->
    <div class="bdy-cell" data-item-index="0" data-type="container">
      <!-- rendered card shell injected here -->
    </div>
  </div>
</section>
```

**Card cell (rendered):**

```html
<article class="crd crd-feature" data-card-id="crd-feature" data-type="container">
  <span class="crd-icon" data-zone="icon" data-slot="icon" data-type="text">{{icon}}</span>
  <h3 class="crd-title" data-zone="title" data-slot="title" data-type="text">{{title}}</h3>
  <p class="crd-body" data-zone="body" data-slot="body" data-type="text">{{body}}</p>
</article>
```

---

## Rendering pipeline

```
catalog.json + card catalog + info-format schema
        │
        ▼
selectBodySection(brief, blocks) ──► section templateId
        │
        ▼
selectCardAndFormat(section, blocks) ──► cardShell + infoFormat
        │
        ▼
bindBodySlots(templateId, format, blocks) ──► BodySectionSlotPayload
        │
        ▼
for each item in items[]:
    renderCardCell(cardShell, infoFormat, item) ──► cell html
        │
        ▼
renderBodySection(template, cells[]) ──► section html
        │
        ▼
composeBodyStack(sections[]) ──► body html (multiple sections)
        │
        ▼
mergeIntoArtboard(header + body stack)
```

---

## LLM selection architecture

Agents use **filter → score → LLM re-rank** at two levels.

### Level 1 — Section template

| Step | Input | Output |
|------|-------|--------|
| Hard filter | `narrativeRole`, block count, `supportsPresets`, `minItems/maxItems` | Candidate sections |
| Score | `contentSignals.blockTypes`, tag overlap, `avoidWhen` | Top 8 |
| LLM re-rank | Brief excerpt + block summaries | `{ templateId, reason, score }` |

### Level 2 — Card shell + information format

| Step | Input | Output |
|------|-------|--------|
| Constrain | Section manifest `allowedShells`, `allowedInfoFormats` | Valid pairs |
| Score | Block type (`kpi` → `kpi` format), density, tone | Top 3 pairs |
| LLM pick | “Use outline feature cards vs elevated KPI cards?” | `{ cardShell, infoFormat, reason }` |

### Agent tools (backend)

| Tool | Input | Output |
|------|-------|--------|
| `list_body_sections` | `{ preset?, group?, narrativeRole?, tags? }` | Filtered section catalog |
| `get_body_section` | `{ templateId }` | Full manifest + slot schema |
| `list_card_shells` | `{ infoFormat? }` | Compatible card shells |
| `select_body_section` | `{ brief, blocks, preset, narrativeRole }` | `{ templateId, score, reason, alternatives[] }` |
| `select_card_and_format` | `{ templateId, blocks }` | `{ cardShell, infoFormat, reason }` |
| `bind_body_slots` | `{ templateId, infoFormat, blocks }` | `BodySectionSlotPayload` |
| `compose_infographic_document` | `{ header, body[], footer? }` | Full HTML + CSS |

### Mapping from agentsV2 semantic blocks

| Semantic block | infoFormat | Item slot mapping |
|----------------|------------|-------------------|
| `type: "kpi"` | `kpi` | `value` ← value, `label` ← label, `icon` ← iconKey |
| `type: "feature"` | `feature` | `title` ← first line, `body` ← content, `icon` ← iconKey |
| `type: "list_item"` | `list_item` | `text` ← content |
| `type: "text", role: "body"` | `generic` | section `body` or item `text` |
| `type: "text", role: "stat"` | `stat` | `stat`, `label` |
| Multiple features (4+) | `feature` + `bdy-e-*` or `bdy-c-*` | `items[]` |

### Mapping from story archetypes

| Archetype | Typical body sections |
|-----------|----------------------|
| `announcement_stats` | `bdy-d-*` KPI row + optional `bdy-a-*` callout |
| `feature_list` | `bdy-e-*` feature grid |
| `syllabus_breakdown` | `bdy-b-*` list or `bdy-g-*` level band |
| `comparison_split` | `bdy-f-*` two column |

---

## Theme tokens (`--bdy-*`)

```css
:root {
  /* Grid */
  --bdy-section-gap: 24px;
  --bdy-grid-gap-sm: 8px;
  --bdy-grid-gap-md: 12px;
  --bdy-grid-gap-lg: 18px;

  /* Section typography */
  --bdy-title-size: clamp(24px, 4vw, 36px);
  --bdy-subtitle-size: clamp(14px, 2vw, 18px);
  --bdy-item-title-size: clamp(16px, 2.5vw, 20px);
  --bdy-item-body-size: clamp(12px, 1.8vw, 14px);

  /* Card */
  --bdy-card-radius: 16px;
  --bdy-card-padding: 12px;
  --bdy-card-bg: color-mix(in srgb, var(--ink) 4%, transparent);
  --bdy-card-border: var(--stroke-soft);

  /* Connectors (levels / steps) */
  --bdy-connector-color: color-mix(in srgb, var(--ink) 35%, transparent);
  --bdy-level-1-bg: color-mix(in srgb, var(--accent) 14%, transparent);
  --bdy-level-2-bg: color-mix(in srgb, var(--sage) 14%, transparent);
  --bdy-level-3-bg: color-mix(in srgb, var(--orange) 14%, transparent);
}
```

Wire through `buildDesignOverrideCss` alongside existing `--hdr-*` tokens.

---

## What we need to add (checklist)

### Registry & schema

- [ ] `BodySectionTemplateManifest` + `CardShellManifest` TypeScript types
- [ ] `info-formats/schema.json` — slot schemas per format
- [ ] `public/templates/body/catalog.json` + `body-cards/catalog.json`
- [ ] Validation script `validate-body-catalog.mjs` (manifest, slots, no hex, repeatable bounds)

### Rendering

- [ ] `renderCardCell()` — shell + format + item → HTML
- [ ] `renderBodySection()` — section template + array of cells → HTML
- [ ] `composeBodyStack()` — ordered sections → single body fragment
- [ ] Extend `mergeIntoArtboard()` — `{ header, bodySections[] }` composition
- [ ] Repeatable slot syntax (`{{#items}}…{{/items}}` or pre-render loop in TS)

### Shared CSS

- [ ] `body-tokens.css`, `body-typography.css`, `card-shells.css`, `connectors.css`
- [ ] Port patterns from `sample-design-levels.html`: `.level`, `.tile`, `.track`, `.arrow`

### Editor (Phase B2)

- [ ] `htmlCanvasSessionStore` — `bodySections[]`, `addBodySection`, `swapBodySection`, `reorderBodySection`
- [ ] Body section picker in sidebar (grouped, search, thumbnail)
- [ ] Per-section card shell + format override (advanced panel)
- [ ] Preserve header + other body sections on swap

### Agent tools (Phase B3)

- [ ] Sync catalogs to backend
- [ ] `select_body_section` + `select_card_and_format` + `bind_body_slots`
- [ ] Golden tests: 20 briefs → expected section + format
- [ ] Log `{ sectionId, cardShell, infoFormat, score, reason }`

### Migration from existing code

- [ ] Map `CardVariant` / `CardSemantic` → `crd-*` / `infoFormat` (1:1 table in doc ✅)
- [ ] Map layout compiler patterns → starter section templates:
  - `features_row_icons` → `bdy-e-01-feature-row`
  - `stats_row_cards` → `bdy-d-01-kpi-row-3`
  - `syllabus_list` → `bdy-b-02-numbered-list`
  - `comparison_two_column` → `bdy-f-01-two-column-compare`
- [ ] Decompose `sample-design-levels.html` into `bdy-g-03-level-band-tiles` reference template

---

## Implementation phases

### Phase B0 — Foundation (1 week)

- [ ] Types + info-format schema
- [ ] 3 pilot sections:
  - `bdy-e-02-feature-grid-2x2` (card grid)
  - `bdy-d-01-kpi-row-3` (stats)
  - `bdy-g-03-level-band-tiles` (levels — from sample fixture)
- [ ] 2 card shells: `crd-outline`, `crd-feature`
- [ ] Dev gallery `/dev/body-templates`
- [ ] Compose with header in `mergeIntoArtboard`

**Exit criteria:** Pick section + card + format → see rendered body below header in iframe.

### Phase B1 — Build the library (4–5 weeks)

| Week | Deliverable | Count |
|------|-------------|-------|
| 1 | Card shells (all variants) | 9 |
| 2 | Groups A + B (single block + lists) | 11 |
| 3 | Groups C + D + E (grids, stats, features) | 18 |
| 4 | Groups F + G (comparison, process/levels) | 10 |
| 5 | Group H + catalog QA | 6 |

**Exit criteria:** `body/catalog.json` lists 45+ active section templates; all 9 card shells authored.

### Phase B2 — Product integration (1–2 weeks)

- [ ] Body section picker + add/reorder in main editor
- [ ] Card/format override per section
- [ ] Export composed document (header + body[] + footer)
- [ ] Swap section without losing sibling sections

### Phase B3 — Agent selection (2 weeks)

- [ ] Backend tools + deterministic scoring
- [ ] Wire strategy agent output → body composition
- [ ] End-to-end: brief → header + body templates applied to canvas

---

## Complete section ID reference (proposed v1)

### Group A — Single block

| ID | Name |
|----|------|
| `bdy-a-01-prose-block` | Full-width prose |
| `bdy-a-02-pull-quote` | Pull quote + attribution |
| `bdy-a-03-callout-box` | Accent callout |
| `bdy-a-04-single-stat-hero` | One big metric |
| `bdy-a-05-image-caption` | Image + caption |

### Group B — Lists

| ID | Name |
|----|------|
| `bdy-b-01-bulleted-list` | Bulleted list |
| `bdy-b-02-numbered-list` | Numbered list |
| `bdy-b-03-checklist` | Checklist with icons |
| `bdy-b-04-icon-list` | Icon + text list |
| `bdy-b-05-two-tier-list` | Heading + sub-items |
| `bdy-b-06-compact-list` | Dense list |

### Group C — Card grids

| ID | Name |
|----|------|
| `bdy-c-01-grid-2col` | 2-column grid |
| `bdy-c-02-grid-3col` | 3-column grid |
| `bdy-c-03-grid-4col` | 4-column grid |
| `bdy-c-04-grid-2x2` | 2×2 grid |
| `bdy-c-05-grid-6row` | 6-tile single row |
| `bdy-c-06-grid-staggered` | Staggered 3-col |
| `bdy-c-07-grid-masonry-3` | Masonry 3-col |
| `bdy-c-08-icon-grid` | Icon-first grid |

### Group D — Stats / KPI

| ID | Name |
|----|------|
| `bdy-d-01-kpi-row-3` | KPI row (3) |
| `bdy-d-02-kpi-row-4` | KPI row (4) |
| `bdy-d-03-big-stat-plus-3` | Hero stat + 3 supporting |
| `bdy-d-04-before-after` | Before → after metrics |
| `bdy-d-05-progress-row` | Progress / bar row |

### Group E — Features

| ID | Name |
|----|------|
| `bdy-e-01-feature-row` | Horizontal feature row |
| `bdy-e-02-feature-grid-2x2` | Feature 2×2 |
| `bdy-e-03-feature-icon-top` | Icon top, vertical |
| `bdy-e-04-feature-horizontal` | Icon left, text right |
| `bdy-e-05-feature-numbered` | Numbered feature list |

### Group F — Comparison

| ID | Name |
|----|------|
| `bdy-f-01-two-column-compare` | Two columns |
| `bdy-f-02-versus-split` | VS split |
| `bdy-f-03-pros-cons` | Pros / cons |
| `bdy-f-04-table-compare` | Row table compare |

### Group G — Process / levels

| ID | Name |
|----|------|
| `bdy-g-01-steps-horizontal` | Steps left → right |
| `bdy-g-02-steps-vertical` | Steps top → bottom |
| `bdy-g-03-level-band-tiles` | Level band + tile row (sample fixture) |
| `bdy-g-04-timeline` | Timeline |
| `bdy-g-05-funnel` | Funnel stages |
| `bdy-g-06-roadmap` | Roadmap quarters |

### Group H — Premium

| ID | Name |
|----|------|
| `bdy-h-01-testimonial` | Quote + avatar |
| `bdy-h-02-logo-strip` | Logo strip |
| `bdy-h-03-code-snippet` | Code block |
| `bdy-h-04-chart-placeholder` | Chart area |
| `bdy-h-05-quote-carousel` | Multi-quote strip |
| `bdy-h-06-cta-band` | CTA band |

---

## Testing strategy

| Layer | What | How |
|-------|------|-----|
| Manifest validation | Schema, repeatable bounds, card binding | CI: `validate-body-catalog.mjs` |
| Card × format matrix | Each shell renders each compatible format | Jest snapshot grid |
| Section render | Sample payloads for all section IDs | Playwright smoke |
| LLM selection | Brief → section + format | 20 golden briefs |
| Composition | Header + multi-section body | Integration test |
| Inspector | Edit item slots after render | iframe click tests |

---

## Risks & mitigations

| Risk | Mitigation |
|------|------------|
| Section × card × format combinatorial explosion | Orthogonal registries; constrain via manifest `allowed*` |
| LLM picks wrong format (KPI content in feature grid) | Hard filter on `contentSignals.blockTypes`; format scoring |
| Repeatable item count mismatch | `min`/`max` in manifest; pad/truncate with ellipsis in bind step |
| Drift from LayoutDocument `CardVariant` | 1:1 `crd-*` ↔ `CardVariant` mapping table; single source for names |
| Long body overflows artboard | `estimatedHeightPx` + row budget hint from strategy agent |

---

## Decision log

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Section vs card registry | Separate catalogs | Reuse card shells across section layouts |
| Information format | Explicit enum, not inferred | LLM must declare intent for explainability |
| Repeatable slots | `items[]` with indexed `data-item-index` | Matches multi-feature / multi-KPI briefs |
| ID prefix | `bdy-` sections, `crd-` cards | Clear separation from `hdr-` |
| First reference template | `bdy-g-03-level-band-tiles` from sample fixture | Exercises nested repeatables + connectors |
| Composition | Ordered `body[]` in document manifest | Supports multi-section infographics |

---

## Related documents & files

- [INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md](./INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md)
- `inforgraphics_frontend/types/cardStyles.ts`
- `inforgraphics_frontend/lib/cards/cardPresets.ts`
- `inforgraphics_frontend/public/fixtures/sample-design-levels.html`
- `inforgraphics_backend/src/modules/agentsV2/shared/contracts/semanticLayoutSpec.schema.ts`
- `inforgraphics_backend/src/modules/agents/layoutCompiler/patterns/`

---

## Next action

Start **Phase B0** with `info-formats/schema.json`, two card shells (`crd-outline`, `crd-feature`), and three pilot sections (`bdy-e-02`, `bdy-d-01`, `bdy-g-03`). Prove `select_card_and_format` + `bind_body_slots` in a dev gallery before batch-authoring Groups A–H.
