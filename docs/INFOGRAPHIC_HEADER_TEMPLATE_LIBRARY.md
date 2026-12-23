# Infographic Header Template Library — Architecture & Implementation Plan

## Document purpose

This document defines how Naplinc will build, store, scale, and eventually **select** a library of **50+ header section templates** for LinkedIn infographics. Headers are the first slice of a broader **section variant library** (header → body → footer → full compositions).

The goal is not to hand-author 50 one-off HTML pages. The goal is a **repeatable template system** where:

1. Designers/engineers author templates once using a strict contract.
2. The HTML canvas editor can preview and swap any header instantly.
3. LLM agents can **rank and bind** the best header to a brief using metadata, not guesswork.

---

## North star

```
Brief + content blocks  →  Agent selects header variant  →  Slots filled  →  Header HTML merged into artboard  →  User edits in canvas
```

Success criteria:


| Milestone | Target                                                              |
| --------- | ------------------------------------------------------------------- |
| Phase 1   | 50 header templates authored, previewable in dev gallery            |
| Phase 2   | Any template swappable on live canvas with theme tokens applied     |
| Phase 3   | Agent tool selects top-3 headers from brief with explainable scores |
| Phase 4   | Same architecture extended to body sections (30+ variants each)     |


---

## Current state (baseline)

Today the codebase has **two parallel stacks**:


| Stack                               | Location                                  | Header handling today                                                                                          |
| ----------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **HTML iframe editor** (default UI) | `inforgraphics_frontend/`                 | Single hand-authored header in `public/fixtures/sample-design-levels.html` (`.top`, `.logo`, `.headline`)      |
| **LayoutDocument agent pipeline**   | `inforgraphics_backend/modules/agentsV2/` | 2 hero patterns: `hero_title_subtitle`, `hero_title_subtitle_stats` — grid placement only, not visual variants |


**Gap:** No header variant ID, no template registry, no slot injection, no agent selection for HTML headers. Chat → canvas is not wired for HTML editor yet.

**This plan targets the HTML iframe editor first** (where users edit today), with a clean bridge path to agentsV2 later.

---

## Design principles

1. **Template = manifest + markup + styles**, not application code.
2. **Semantic slots**, not free-form HTML editing at generation time. Agents fill `{title}`, `{subtitle}`, `{metric}`, etc.
3. **Theme via CSS variables only** — templates never hardcode brand colors or font families.
4. **Class-agnostic runtime editing** — compatible with existing iframe inspector (`getComputedStyle` read, inline `style.setProperty` write).
5. **Orthogonal dimensions** — layout group, icon position, emphasis type, and density are separate metadata axes, not 50 unrelated files.
6. **Registry-first** — every template has rich metadata for search, filter, and LLM ranking before HTML is loaded.
7. **Composable shell** — header fragment plugs into a stable artboard wrapper; body sections attach below via a defined seam.

---

## Template taxonomy

### Group catalog (50 templates)

Templates are grouped by **visual intent**. Each group shares slot contracts and CSS utilities.


| Group                 | ID prefix | Count | Templates                                                                                                                                   | Primary slots                                                  |
| --------------------- | --------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **A — Simple**        | `hdr-a-`  | 8     | Title only; Title+Subtitle; Icon+Title; Icon+Title+Subtitle; Category+Title; Category+Title+Subtitle; Author+Title; Logo+Title              | `title`, `subtitle?`, `category?`, `author?`, `icon?`, `logo?` |
| **B — Highlight**     | `hdr-b-`  | 7     | Single highlight word; Highlight phrase; Marker highlight; Highlight box; Underlined; Outline; Gradient                                     | `title`, `highlight`, `subtitle?`, `lead?`, `trail?`           |
| **C — Number**        | `hdr-c-`  | 5     | Large number; Badge number; Number+Subtitle; Ranking; Year                                                                                  | `number`, `title`, `subtitle?`, `badge?`                       |
| **D — Metrics**       | `hdr-d-`  | 5     | Large %; Revenue; Followers growth; Time saved; Case study                                                                                  | `metric`, `label`, `subtitle?`, `caseLabel?`                   |
| **E — Question**      | `hdr-e-`  | 5     | Question only; Question+Subtitle; Curiosity hook; Myth buster; Comparison question                                                          | `title`, `subtitle?`, `left?`, `right?`, `vs?`                 |
| **F — Split layout**  | `hdr-f-`  | 5     | Left text / right icon; Left metric / right text; Two column; Grid; Zig-zag                                                                 | `primary`, `secondary`, `icon?`, `metric?`                     |
| **G — Creator style** | `hdr-g-`  | 5     | Stack words; Hero word; Three keywords; Framework label; Pill+Title                                                                         | `keywords[]`, `heroWord?`, `label?`, `title`                   |
| **H — Premium**       | `hdr-h-`  | 10    | Floating icon; Vertical accent; Side badge; Glass card; Dark hero; Spotlight keyword; Circle badge metric; Timeline; Report; Magazine cover | varies per template                                            |


**Total: 50 templates** (expandable to 60+ with icon-position variants below).

### Orthogonal axis: icon / logo position

Icon placement is **not** a separate template family — it is metadata on applicable templates:


| Position         | Value        | Example                     |
| ---------------- | ------------ | --------------------------- |
| None             | `none`       | Title only                  |
| Start (leading)  | `start`      | 🚀 before title             |
| End (trailing)   | `end`        | Title 🚀                    |
| Top (stacked)    | `top`        | Icon above title            |
| Floating         | `floating`   | Icon above, offset          |
| Side badge       | `side-badge` | `[NEW]` left rail           |
| Inline highlight | `inline`     | Highlight within title flow |


Implementation: one base template + `iconPosition` variant in manifest, OR separate template IDs when layout structure differs materially (preferred for v1 clarity: **separate IDs when grid changes**, metadata flag when only order flips).

Recommended v1 split:

- Groups A, F, H → author explicit start/end/top variants where UX differs.
- Groups B, C, D, E, G → usually `none` or single fixed position.

This yields **~60–70 concrete template IDs** without combinatorial explosion.

---

## Slot contract (semantic content model)

All headers share a **slot vocabulary**. Agents map brief content → slots; templates declare which slots they require.

```typescript
type HeaderSlotKey =
  | "title"
  | "subtitle"
  | "category"
  | "author"
  | "icon"
  | "logo"
  | "highlight"
  | "lead"        // text before highlight
  | "trail"       // text after highlight
  | "number"
  | "badge"
  | "metric"
  | "metricFrom"  // e.g. "0" in "0 → 10K"
  | "metricTo"    // e.g. "10K"
  | "label"
  | "keyword1"
  | "keyword2"
  | "keyword3"
  | "left"
  | "right"
  | "vs"
  | "year"
  | "timelineFrom"
  | "timelineTo"
  | "reportLabel";

type HeaderSlotDefinition = {
  key: HeaderSlotKey;
  required: boolean;
  maxLength?: number;
  typographyRole: "display" | "title" | "subtitle" | "label" | "metric" | "caption";
};
```

### Example slot maps


| Template                         | Required slots                            | Optional slots |
| -------------------------------- | ----------------------------------------- | -------------- |
| `hdr-a-01-title-only`            | `title`                                   | —              |
| `hdr-b-09-single-highlight-word` | `lead`, `highlight`, `trail`              | —              |
| `hdr-c-16-large-number`          | `number`, `title`                         | `subtitle`     |
| `hdr-d-23-followers-growth`      | `metricFrom`, `metricTo`, `label`         | —              |
| `hdr-e-30-comparison-question`   | `left`, `right`                           | `vs`           |
| `hdr-h-50-magazine-cover`        | `category`, `title`, `subtitle`, `author` | —              |


---

## Data model

### 1. Template manifest (`manifest.json`)

Each template folder contains one manifest — the **source of truth** for registry, agent tools, and validation.

```json
{
  "id": "hdr-b-09-single-highlight-word",
  "version": 1,
  "group": "B",
  "name": "Single Highlight Word",
  "description": "Lead text, emphasized keyword, trailing text on three lines.",
  "status": "active",
  "slots": {
    "required": ["lead", "highlight", "trail"],
    "optional": []
  },
  "layout": {
    "structure": "stack",
    "iconPosition": "none",
    "emphasis": "highlight-word",
    "alignment": "center"
  },
  "supportsPresets": ["linkedin_1_1", "linkedin_4_5"],
  "estimatedHeightPx": { "linkedin_1_1": 220, "linkedin_4_5": 260 },
  "tags": ["highlight", "hook", "personal-brand", "centered"],
  "contentSignals": {
    "blockTypes": ["title", "highlight"],
    "narrativeRoles": ["hook"],
    "keywords": ["brand", "growth", "strategy"]
  },
  "selectionHints": {
    "bestFor": ["thought-leadership", "personal-brand", "motivational"],
    "avoidWhen": ["dense-stats-only", "long-subtitle"],
    "visualWeight": "medium",
    "formality": "professional"
  },
  "files": {
    "html": "template.html",
    "css": "template.css"
  }
}
```

### 2. Registry catalog (`catalog.json`)

Single index file listing all manifests with denormalized fields for fast filter/search (used by frontend gallery + agent tools).

```json
{
  "schemaVersion": 1,
  "section": "header",
  "templates": [
    {
      "id": "hdr-a-01-title-only",
      "group": "A",
      "name": "Title Only",
      "tags": ["minimal", "title"],
      "requiredSlots": ["title"],
      "iconPosition": "none",
      "status": "active"
    }
  ]
}
```

### 3. Slot payload (runtime / agent output)

```json
{
  "templateId": "hdr-c-16-large-number",
  "slots": {
    "number": "5",
    "title": "LinkedIn Hacks",
    "subtitle": "For Creators"
  },
  "preset": "linkedin_1_1"
}
```

---

## File system layout

```
inforgraphics_frontend/
  lib/templates/
    headers/
      types.ts                 # HeaderTemplateManifest, HeaderSlotPayload, etc.
      catalog.ts               # loadCatalog(), getTemplate(), filterTemplates()
      renderHeaderTemplate.ts  # manifest + slots + preset → { html, css }
      validateSlots.ts         # required slot checks, max length
      mergeIntoArtboard.ts     # header fragment + body shell → full srcdoc input
      selection/
        scoreTemplate.ts       # deterministic pre-filter scoring
        rankTemplates.ts       # wrapper for LLM re-rank (phase 3)
    shared/
      tokens.css               # --hdr-* design tokens (extends existing --bg, --ink)
      typography.css           # .hdr-display, .hdr-title, .hdr-label utilities
      emphasis.css             # highlight, gradient, outline, marker variants

  public/templates/headers/
    catalog.json               # generated or hand-maintained index
    hdr-a-01-title-only/
      manifest.json
      template.html            # slot placeholders only in text nodes
      template.css
      preview.png              # static thumbnail for gallery
    hdr-a-02-title-subtitle/
      ...
    hdr-b-09-single-highlight-word/
      ...

inforgraphics_backend/
  src/modules/templates/       # phase 3 — mirror catalog for agent tools
    headers/
      headerTemplateCatalog.ts
      tools/
        listHeaderTemplates.tool.ts
        selectHeaderTemplate.tool.ts
        bindHeaderSlots.tool.ts
```

### Template HTML rules

- Root element: `<header class="hdr" data-template-id="hdr-a-01" data-section="header">`
- Every editable text node: `data-slot="title"` (maps to inspector + agent binding)
- Containers: `data-type="container"`, text: `data-type="text"` (matches existing fixture convention)
- No inline colors — use `var(--ink)`, `var(--accent)`, `var(--hdr-highlight-bg)`, etc.
- BEM-style classes scoped under `.hdr` or `.hdr-{template-id}` to avoid body section collisions

### Example fragment

```html
<header class="hdr hdr-b-09" data-template-id="hdr-b-09-single-highlight-word" data-section="header">
  <div class="hdr-b-09__stack" data-type="container">
    <p class="hdr-lead" data-slot="lead" data-type="text">{{lead}}</p>
    <p class="hdr-highlight" data-slot="highlight" data-type="text">{{highlight}}</p>
    <p class="hdr-trail" data-slot="trail" data-type="text">{{trail}}</p>
  </div>
</header>
```

---

## Rendering pipeline

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────────┐
│ catalog.json    │────▶│ pick templateId  │────▶│ load manifest +     │
│ + templateId    │     │ (user or agent)  │     │ html + css files    │
└─────────────────┘     └──────────────────┘     └──────────┬──────────┘
                                                            │
┌─────────────────┐     ┌──────────────────┐               ▼
│ Slot payload    │────▶│ validateSlots()  │────▶ renderHeaderTemplate()
│ { title, ... }  │     │                  │     (Mustache-style replace)
└─────────────────┘     └──────────────────┘               │
                                                            ▼
                                               ┌────────────────────────┐
                                               │ mergeIntoArtboard()    │
                                               │  artboard shell        │
                                               │  + header html/css     │
                                               │  + body placeholder    │
                                               └──────────┬─────────────┘
                                                          ▼
                                               ┌────────────────────────┐
                                               │ buildIframeSrcdoc()    │
                                               │ (existing pipeline)    │
                                               └────────────────────────┘
```

Integration points with **existing code**:


| Step             | Existing file                              | Change                                                             |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Artboard wrapper | `lib/htmlCanvas/buildIframeSrcdoc.ts`      | Accept optional header/body fragments instead of monolithic HTML   |
| Theme tokens     | `lib/htmlCanvas/buildDesignOverrideCss.ts` | Map palette → `--hdr-`* vars                                       |
| Preset tuning    | `lib/htmlCanvas/presetLayoutCss.ts`        | Per-template responsive overrides via `data-template-id` selectors |
| Session state    | `stores/htmlCanvasSessionStore.ts`         | Add `headerTemplateId`, `headerSlots`, `bodyTemplateId`            |
| Fixture loader   | `lib/htmlCanvas/loadHtmlFixture.ts`        | Extend or parallel with `loadHeaderTemplate()`                     |


---

## Theme & typography system

Headers must look on-brand across all 50 variants without editing each template when palette changes.

### Token layers

```css
:root {
  /* Existing document tokens (keep) */
  --bg: ...;
  --ink: ...;
  --muted: ...;
  --accent: ...;

  /* Header-specific tokens (new) */
  --hdr-display-size: clamp(48px, 8vw, 72px);
  --hdr-title-size: clamp(32px, 5vw, 48px);
  --hdr-subtitle-size: clamp(16px, 2.5vw, 22px);
  --hdr-label-size: 12px;
  --hdr-highlight-bg: color-mix(in srgb, var(--accent) 18%, transparent);
  --hdr-highlight-text: var(--accent);
  --hdr-gap: 12px;
  --hdr-padding-block: 24px;
}
```

### Typography roles (not template-specific)


| Role     | Usage                      | CSS class       |
| -------- | -------------------------- | --------------- |
| Display  | Hero words, large numbers  | `.hdr-display`  |
| Title    | Primary headline           | `.hdr-title`    |
| Subtitle | Supporting line            | `.hdr-subtitle` |
| Label    | Category, pill, badge text | `.hdr-label`    |
| Metric   | Stats, percentages         | `.hdr-metric`   |
| Caption  | Author, credit             | `.hdr-caption`  |


Templates reference roles via classes; `buildDesignOverrideCss` maps heading/body font picks from design settings.

---

## Agent / LLM selection architecture (phase 3)

Agents should **not** browse 50 HTML files. They use the registry + scoring pipeline.

### Selection flow

```
Strategy output (sections, blocks, tone)
        │
        ▼
┌───────────────────────┐
│ 1. Hard filter        │  preset support, required slots ⊆ available content,
│    filterTemplates()  │  status=active, exclude avoidWhen signals
└───────────┬───────────┘
            ▼
┌───────────────────────┐
│ 2. Deterministic score│  tag overlap, block type match, narrative role,
│    scoreTemplate()    │  visualWeight vs brief density, formality match
└───────────┬───────────┘
            ▼
┌───────────────────────┐
│ 3. LLM re-rank (top 8)│  pick best 1 + explain; fallback to top score
│    selectHeaderTemplate│
└───────────┬───────────┘
            ▼
┌───────────────────────┐
│ 4. Slot binding       │  map title/subtitle/kpi blocks → slot payload
│    bindHeaderSlots()  │
└───────────┬───────────┘
            ▼
     renderHeaderTemplate()
```

### Agent tools (backend)


| Tool                     | Input                             | Output                                          |
| ------------------------ | --------------------------------- | ----------------------------------------------- |
| `list_header_templates`  | `{ preset?, group?, tags? }`      | Filtered catalog summaries                      |
| `get_header_template`    | `{ templateId }`                  | Full manifest + slot schema                     |
| `select_header_template` | `{ brief, blocks, preset, tone }` | `{ templateId, score, reason, alternatives[] }` |
| `bind_header_slots`      | `{ templateId, blocks }`          | `{ slots: Record<string, string> }`             |


### Mapping from existing agent blocks


| Semantic block (agentsV2) | Header slot                                |
| ------------------------- | ------------------------------------------ |
| `role: "title"`           | `title`                                    |
| `role: "subtitle"`        | `subtitle`                                 |
| `role: "label"`           | `category`                                 |
| `type: "kpi"` value       | `metric`                                   |
| `type: "kpi"` label       | `label`                                    |
| `iconKey` / emoji         | `icon`                                     |
| highlight span in copy    | `highlight` + split `lead`/`trail` via LLM |


### Bridge to LayoutDocument pipeline

Short term: HTML template library is **independent** of `hero_title_subtitle.json` grid patterns.

Long term: add `visualTemplateId` field to hero section in spatial blueprint:

```typescript
{
  sectionKey: "hero",
  layoutPatternId: "hero_title_subtitle",  // grid logic (existing)
  visualTemplateId: "hdr-b-09-single-highlight-word"  // HTML variant (new)
}
```

LayoutDocument → HTML compiler remains a future phase; until then agents emit `visualTemplateId` + slots directly to HTML canvas path.

---

## Scalability plan

### Horizontal scale (more templates)


| Concern               | Strategy                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| 50 → 200 headers      | Group shared CSS into `shared/emphasis.css`, `shared/split-layouts.css`; templates only override layout grid |
| 200 → 500             | Auto-generate catalog.json from manifests; CI validates all manifests                                        |
| Body/footer sections  | Copy same manifest/slot/render pattern: `lib/templates/body/`, `lib/templates/footer/`                       |
| Full compositions     | `composition.json` references `{ headerId, bodyId, footerId }`                                               |
| User custom templates | Save rendered HTML + manifest snapshot to workspace; `source: "user"` in catalog                             |
| A/B performance       | `selectionHints.performanceScore` updated from analytics; agent prefers higher scores                        |


### Vertical scale (richer templates)


| Feature      | Approach                                                                    |
| ------------ | --------------------------------------------------------------------------- |
| Animation    | Deferred — static first; optional `animation.css` per template later        |
| Lottie/icons | Slot type `icon` accepts `{ type: "emoji" | "iconKey" | "imageUrl" }`       |
| RTL / i18n   | Slot `maxLength` + CSS logical properties (`margin-inline`)                 |
| Dark mode    | Template flag `supportsDark: true`; tokens switch via `[data-theme="dark"]` |
| Versioning   | `manifest.version`; breaking slot changes → new ID (`hdr-a-01-v2`)          |


### Performance

- Templates are static files — cache in memory at server start / build time.
- Gallery thumbnails: pre-rendered PNGs at build (`scripts/generate-template-previews.ts`).
- No runtime LLM call for template HTML structure — only for selection and slot copy splitting.

---

## Implementation phases

### Phase 0 — Foundation (1 week)

**Goal:** Schema, tooling, and 3 pilot templates end-to-end.

- Define `types.ts` for manifest, catalog, slot payload
- Create folder structure under `public/templates/headers/`
- Implement `renderHeaderTemplate()` with slot validation
- Implement `mergeIntoArtboard()` with existing `buildIframeSrcdoc`
- Add shared `tokens.css`, `typography.css`, `emphasis.css`
- Pilot templates:
  - `hdr-a-01-title-only`
  - `hdr-b-09-single-highlight-word`
  - `hdr-c-16-large-number`
- Dev-only template gallery page: `/dev/header-templates`

**Exit criteria:** Select pilot template → see it on canvas with theme palette applied.

---

### Phase 1 — Build the library (3–4 weeks)

**Goal:** All 50 templates authored and registered.

Recommended build order (dependencies first):


| Week | Groups                   | Count | Notes                                        |
| ---- | ------------------------ | ----- | -------------------------------------------- |
| 1    | A (Simple)               | 8     | Establishes base stack, icon/logo slots      |
| 1    | B (Highlight)            | 7     | Shared emphasis.css                          |
| 2    | C + D (Number + Metrics) | 10    | Shared metric typography                     |
| 2    | E (Question)             | 5     | Comparison layout utilities                  |
| 3    | F (Split)                | 5     | Grid/split shared CSS                        |
| 3    | G (Creator)              | 5     | Keyword stack patterns                       |
| 4    | H (Premium)              | 10    | Glass, dark, magazine — most complex         |
| 4    | Icon position variants   | ~10   | Start/end/top for applicable A/F/H templates |


**Per-template checklist:**

- `manifest.json` complete with selectionHints
- `template.html` uses slot placeholders + `data-slot`
- `template.css` uses tokens only
- `preview.png` generated
- Renders on `linkedin_1_1` and `linkedin_4_5`
- Inspector can select/edit text slots on canvas
- Catalog entry added

**Exit criteria:** `catalog.json` lists 50+ active templates; gallery shows all.

#### Phase 1 completion status (audit)

**Overall:** Substantially complete (~85–90%). Core library and dev gallery are in place; remaining work is metadata, thumbnails, icon variants, and automated verification.


| Exit criterion                         | Status | Notes                                                                                                                              |
| -------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 50+ active templates in `catalog.json` | Done   | 53 active entries (50 base + 3 icon variants)                                                                                      |
| All 50 base template IDs authored      | Done   | Every ID in [Complete template ID reference](#complete-template-id-reference) has `manifest.json`, `template.html`, `template.css` |
| Previewable in dev gallery             | Done   | `/dev/header-templates` loads full catalog; preset switcher + theme panels wired                                                   |
| Catalog ↔ filesystem sync              | Done   | `npm run templates:headers:validate` passes                                                                                        |


**Per-template checklist progress:**


| Item                                                 | Status          | Count                                                                 |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------- |
| `manifest.json` complete with `selectionHints`       | **Not started** | 0 / 53                                                                |
| `template.html` uses slot placeholders + `data-slot` | Done            | 53 / 53                                                               |
| `template.css` uses tokens only (no hardcoded hex)   | Done            | 53 / 53                                                               |
| `preview.png` generated                              | **Not started** | 0 / 53                                                                |
| Renders on `linkedin_1_1` and `linkedin_4_5`         | Declared        | All manifests list both presets; no automated render smoke matrix yet |
| Inspector can select/edit text slots on canvas       | Partial         | Gallery passes `editableText: true`; not covered by automated tests   |
| Catalog entry added                                  | Done            | 53 / 53                                                               |


**Group counts (catalog):** A: 11, B: 7, C: 5, D: 5, E: 5, F: 5, G: 5, H: 10.

---

#### Phase 1 remaining work

Track these before marking Phase 1 fully closed.

**1. Manifest metadata (`selectionHints` + `contentSignals`)**

Every manifest should match the [example schema](#1-template-manifest-manifestjson). Today all 53 manifests omit `selectionHints` and `contentSignals`. These fields are required for Phase 3 agent ranking but should be authored during Phase 1 so the registry is complete.

- Add `selectionHints` to all 53 manifests (`bestFor`, `avoidWhen`, `visualWeight`, `formality`)
- Add `contentSignals` to all 53 manifests (`blockTypes`, `narrativeRoles`, `keywords`)
- Extend `types.ts` / `validate-header-catalog.mjs` to enforce presence of both blocks

**2. Gallery thumbnails (`preview.png`)**

Per-template checklist and [Performance](#performance) both call for pre-rendered PNGs. None exist yet; the dev gallery uses a text list only (no thumbnail grid).

- Add `scripts/generate-template-previews.ts` (headless render → PNG per template × preset)
- Generate `preview.png` for all 53 template folders
- Optionally surface thumbnails in `/dev/header-templates` sidebar

**3. Icon position variants (~10 planned, 3 done)**

Week 4 scope: start/end/top variants for applicable templates in groups A, F, and selected H. Only Group A variants exist today:


| Done | Template ID                             |
| ---- | --------------------------------------- |
| ✓    | `hdr-a-03-icon-title-icon-end`          |
| ✓    | `hdr-a-03-icon-title-icon-top`          |
| ✓    | `hdr-a-04-icon-title-subtitle-icon-end` |


Still needed (minimum to hit ~10 total):

- Group A — `-icon-start` variant where base template defaults to end/top (if layout differs from base)
- Group F — icon position variants for `hdr-f-31-left-text-right-icon` (e.g. icon-left vs icon-right swap IDs)
- Group H — selected variants for `hdr-h-41-floating-icon` and related templates where grid structure changes
- Register each new variant in `catalog.json` and re-run `templates:headers:validate`

**4. Automated verification (Phase 1 testing gap)**

[Testing strategy](#testing-strategy) items not yet wired for headers:

- Render smoke test — every template renders with sample slots on `linkedin_1_1` and `linkedin_4_5`
- Inspector smoke test — click/edit `data-slot` text nodes in iframe after render
- CI integration for `templates:headers:validate` + render matrix

**Phase 1 fully closed when:** exit criteria met **and** all four remaining-work sections above are checked off.

---

### Phase 2 — Product integration (1–2 weeks)

**Goal:** Template swap in main editor (not just dev gallery).

- Extend `htmlCanvasSessionStore` with `headerTemplateId`, `headerSlots`
- Header picker UI in sidebar (grouped by A–H, search, preview thumbnail)
- "Swap header" preserves body content below seam
- Wire `buildDesignOverrideCss` for header tokens
- Export composed HTML (header + body) for downstream use

**Exit criteria:** User can swap header variant from sidebar without losing body content.

---

### Phase 3 — Agent selection (2 weeks)

**Goal:** LLM picks best header from brief.

- Copy/sync catalog to backend
- Implement `list_header_templates`, `select_header_template`, `bind_header_slots` tools
- Deterministic `scoreTemplate()` + LLM re-rank prompt
- Wire into agentsV2 strategy → HTML canvas apply path (or interim API)
- Log selection decisions for tuning (`templateId`, `score`, `reason`)

**Exit criteria:** Given a brief, agent returns a header template ID + filled slots applied to canvas.

---

### Phase 4 — Scale to full document (ongoing)

- Body section template library (same architecture)
- Footer template library
- Composition manifest (header + body + footer)
- `visualTemplateId` in spatial blueprint (LayoutDocument bridge)
- Analytics loop on template performance

---

## Testing strategy


| Layer               | What                                                | How                                               |
| ------------------- | --------------------------------------------------- | ------------------------------------------------- |
| Manifest validation | Schema, required files, slot keys                   | CI script: `validate-header-catalog.ts`           |
| Render smoke        | Every template renders without empty required slots | Jest/Playwright matrix with fixture slot payloads |
| Visual regression   | Layout doesn't break on preset switch               | Percy or screenshot diff per template × preset    |
| Token compliance    | No hardcoded hex in template CSS                    | CI regex lint                                     |
| Agent selection     | Correct template for known briefs                   | Golden tests: 20 briefs → expected top-1 template |
| Inspector           | Text slots editable after render                    | Manual + automated iframe click tests             |


---

## Risks & mitigations


| Risk                                                 | Impact                | Mitigation                                                                       |
| ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------- |
| 50 templates diverge visually (inconsistent quality) | Brand feels broken    | Shared typography/emphasis CSS; design review gate per group                     |
| Template HTML incompatible with inspector            | Can't edit on canvas  | Enforce `data-slot`, `data-type` conventions; CI inspector smoke test            |
| Agent picks wrong header                             | Poor first impression | Deterministic pre-filter + LLM re-rank + `avoidWhen` rules; human override in UI |
| Two stacks (HTML vs LayoutDocument) drift            | Double maintenance    | Registry is source of truth; `visualTemplateId` bridges later                    |
| Combinatorial icon variants explode                  | Unmaintainable        | Separate IDs only when layout grid changes; otherwise CSS order utilities        |
| Long titles break layouts                            | Overflow on LinkedIn  | `maxLength` per slot; CSS `line-clamp`; agent truncates with ellipsis            |


---

## Complete template ID reference


| #   | ID                                 | Name                        |
| --- | ---------------------------------- | --------------------------- |
| 1   | `hdr-a-01-title-only`              | Title Only                  |
| 2   | `hdr-a-02-title-subtitle`          | Title + Subtitle            |
| 3   | `hdr-a-03-icon-title`              | Icon + Title                |
| 4   | `hdr-a-04-icon-title-subtitle`     | Icon + Title + Subtitle     |
| 5   | `hdr-a-05-category-title`          | Category + Title            |
| 6   | `hdr-a-06-category-title-subtitle` | Category + Title + Subtitle |
| 7   | `hdr-a-07-author-title`            | Author + Title              |
| 8   | `hdr-a-08-logo-title`              | Logo + Title                |
| 9   | `hdr-b-09-single-highlight-word`   | Single Highlight Word       |
| 10  | `hdr-b-10-highlight-phrase`        | Highlight Phrase            |
| 11  | `hdr-b-11-marker-highlight`        | Marker Highlight            |
| 12  | `hdr-b-12-highlight-box`           | Highlight Box               |
| 13  | `hdr-b-13-underlined-highlight`    | Underlined Highlight        |
| 14  | `hdr-b-14-outline-highlight`       | Outline Highlight           |
| 15  | `hdr-b-15-gradient-highlight`      | Gradient Highlight          |
| 16  | `hdr-c-16-large-number`            | Large Number                |
| 17  | `hdr-c-17-badge-number`            | Badge Number                |
| 18  | `hdr-c-18-number-subtitle`         | Number + Subtitle           |
| 19  | `hdr-c-19-ranking`                 | Ranking                     |
| 20  | `hdr-c-20-year-based`              | Year Based                  |
| 21  | `hdr-d-21-large-percentage`        | Large Percentage            |
| 22  | `hdr-d-22-revenue-number`          | Revenue Number              |
| 23  | `hdr-d-23-followers-growth`        | Followers Growth            |
| 24  | `hdr-d-24-time-saved`              | Time Saved                  |
| 25  | `hdr-d-25-case-study`              | Case Study                  |
| 26  | `hdr-e-26-question-only`           | Question Only               |
| 27  | `hdr-e-27-question-subtitle`       | Question + Subtitle         |
| 28  | `hdr-e-28-curiosity-hook`          | Curiosity Hook              |
| 29  | `hdr-e-29-myth-buster`             | Myth Buster                 |
| 30  | `hdr-e-30-comparison-question`     | Comparison Question         |
| 31  | `hdr-f-31-left-text-right-icon`    | Left Text / Right Icon      |
| 32  | `hdr-f-32-left-metric-right-text`  | Left Metric / Right Text    |
| 33  | `hdr-f-33-two-column`              | Two Column                  |
| 34  | `hdr-f-34-grid-layout`             | Grid Layout                 |
| 35  | `hdr-f-35-zig-zag`                 | Zig-Zag Layout              |
| 36  | `hdr-g-36-stack-words`             | Stack Words                 |
| 37  | `hdr-g-37-hero-word`               | Hero Word                   |
| 38  | `hdr-g-38-three-keywords`          | Three Keywords              |
| 39  | `hdr-g-39-framework-label`         | Framework Label             |
| 40  | `hdr-g-40-pill-label-title`        | Pill Label + Title          |
| 41  | `hdr-h-41-floating-icon`           | Floating Icon Header        |
| 42  | `hdr-h-42-vertical-accent-line`    | Vertical Accent Line        |
| 43  | `hdr-h-43-side-badge`              | Side Badge                  |
| 44  | `hdr-h-44-glass-card`              | Glassmorphism Header        |
| 45  | `hdr-h-45-dark-hero`               | Dark Theme Hero             |
| 46  | `hdr-h-46-spotlight-keyword`       | Spotlight Keyword           |
| 47  | `hdr-h-47-circle-badge-metric`     | Circle Badge Metric         |
| 48  | `hdr-h-48-timeline`                | Timeline Header             |
| 49  | `hdr-h-49-report`                  | Report Header               |
| 50  | `hdr-h-50-magazine-cover`          | Magazine Cover Header       |


### Icon position extension IDs (phase 1 add-ons)


| ID suffix     | Position            |
| ------------- | ------------------- |
| `-icon-start` | Leading icon/logo   |
| `-icon-end`   | Trailing icon/logo  |
| `-icon-top`   | Stacked above title |


Apply to templates in groups A, F, and selected H where layout differs.

---

## Decision log


| Decision                          | Choice                                          | Rationale                                                              |
| --------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- |
| Storage format                    | HTML + CSS fragments, not React components      | Matches current iframe editor; designer-friendly; works with inspector |
| Slot replacement                  | Simple `{{slot}}` mustache at build/render time | No runtime template engine dependency                                  |
| Registry location                 | Frontend `public/` + backend sync for agents    | Single source; backend copy for tools                                  |
| Selection                         | Filter → score → LLM re-rank                    | Cheap, explainable, scales to 200+ templates                           |
| First integration target          | HTML iframe editor                              | Where users edit today                                                 |
| Grid patterns vs visual templates | Keep both; add `visualTemplateId` later         | Avoid breaking agentsV2; incremental bridge                            |


---

## Next action

Start **Phase 0** with schema + 3 pilot templates + dev gallery. Once the render pipeline is proven, batch-author Group A and B templates in parallel (highest reuse of shared CSS).

---

## Related files (current codebase)

```
inforgraphics_frontend/lib/htmlCanvas/buildIframeSrcdoc.ts
inforgraphics_frontend/lib/htmlCanvas/buildDesignOverrideCss.ts
inforgraphics_frontend/lib/htmlCanvas/presetLayoutCss.ts
inforgraphics_frontend/stores/htmlCanvasSessionStore.ts
inforgraphics_frontend/public/fixtures/sample-design-levels.html

inforgraphics_backend/src/modules/agentsV2/layoutPlanner/
inforgraphics_backend/src/modules/agents/layoutCompiler/patterns/
inforgraphics_backend/src/modules/agents/contentStrategist/lib/briefRouter.ts
```

