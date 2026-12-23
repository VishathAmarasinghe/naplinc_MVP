# HTML → Scene Graph Conversion

This document explains how `html_canvas_rnd` converts **HTML/CSS** into **Scene Graph JSON** and re-renders it on a canvas-like preview. It is written for engineers who need to understand **why flex/grid “do not work” in JSON**, what the pipeline actually preserves, where fidelity breaks down, and how to author HTML or evolve the system.

**Related docs:** `PHASE_WISE_FINAL_PLAN.md`, `FIX_PRIORITIES.md`, `html_canvas.txt` (product vision).

**Full implementation plan (flex/grid + exact re-render):** `FLEX_GRID_LAYOUT_PLAN.md`.

---

## 1. Core mental model

### 1.1 What we are building

```
LLM / author
    → HTML + CSS (layout *suggestion* — uses browser flex/grid)
    → Hidden iframe (real browser layout engine)
    → DOM snapshot (frozen geometry + partial styles per [data-id])
    → Scene Graph v1 (flat absolute nodes)
    → Scene graph renderer (absolute divs in React)
    → (future) Konva/Fabric editor + export
```

### 1.2 What we are **not** building (in the current R&D path)

| Wrong assumption | Reality in `html_canvas_rnd` today |
|------------------|-------------------------------------|
| JSON stores `display: flex` / `grid` and re-lays out on render | **No.** Flex/grid exist only inside the iframe. Output is **frozen bboxes**. |
| HTML is painted pixel-by-pixel to canvas | **No.** We snapshot **boxes + styles**, then draw **independent layers**. |
| One nested “card” node re-flows its children | **No.** Children are **sibling absolute nodes**; `children: string[]` is metadata only at render time. |
| Validation “PASS” means perfect UI match | **No.** PASS means **bbox + text content** mostly match, not typography runs, SVG, or nested layout semantics. |

### 1.3 The correct abstraction

From `html_canvas.txt`:

> **HTML → Layout computation → JSON scene graph → Canvas objects**

The browser is a **temporary layout engine**. The **scene graph is the artifact**. Flex and grid are **implementation details of step 2**, not properties of step 4.

---

## 2. End-to-end pipeline

```mermaid
flowchart TB
  subgraph input [Input]
    HTML["Fixture HTML\n[data-id] per measurable node"]
    CSS["Embedded CSS\n+ presetLayoutCss"]
    PRESET["Canvas preset\n1080×1080 / 1080×1350"]
  end

  subgraph m2 [Module 2 — Iframe layout engine]
    SRC["buildIframeSrcdoc()"]
    IFRAME["Hidden iframe sandbox"]
    STABLE["waitForLayoutStable()\nfonts · images · rAF · bbox stability"]
  end

  subgraph m3 [Module 3 — DOM snapshot]
    SNAP["snapshotDom()\ngetBoundingClientRect + getComputedStyle"]
  end

  subgraph m4 [Module 4–5 — Scene graph]
    CONV["convertSnapshotToSceneGraph()"]
    FREEZE["freezeSceneGraph()\nround coordinates"]
  end

  subgraph m7 [Module 7 — Re-render]
    RENDER["SceneGraphPreview\nSceneGraphNodeView"]
  end

  subgraph m5 [Module 5 — Validation]
    VAL["runPipelineValidation()\ngeometry · content · hierarchy · styles"]
  end

  HTML --> SRC
  CSS --> SRC
  PRESET --> SRC
  SRC --> IFRAME --> STABLE --> SNAP
  SNAP --> CONV --> FREEZE --> RENDER
  SNAP --> VAL
  FREEZE --> VAL
```

**Entry point:** `lib/htmlLayoutEngine/runHtmlLayoutEngine.ts`  
**UI:** `components/HtmlLayoutEnginePanel.tsx` (iframe preview, scene graph render, rendering JSON, validation report)

---

## 3. Stage-by-stage reference

### 3.1 Module 2 — HTML layout engine (iframe)

**Purpose:** Let the **browser** compute layout (including flex, grid, `%`, `gap`, wrapping, etc.) at a fixed artboard size.

| Step | Implementation | Notes |
|------|----------------|-------|
| Build document | `lib/htmlLayoutEngine/buildIframeSrcdoc.ts` | Injects HTML into `#rnd-canvas`, base font stack, `presetLayoutCss(preset)` |
| Load iframe | `loadIframeSrcdoc.ts` | Sandboxed iframe, off-screen |
| Stabilize | `waitForLayoutStable.ts` | `document.fonts.ready`, image decode, 1–2 rAF, optional bbox stability over all `[data-id]` |
| Measure | (probes via snapshot) | Coordinates normalized to artboard origin |

**Preset tuning:** `lib/htmlLayoutEngine/presetLayoutCss.ts` overrides fixture CSS per preset (e.g. smaller `.cardHead` on `linkedin_1_1`). The snapshot reflects **iframe** styles, not necessarily the raw fixture file alone.

**Important:** If flex/grid “look wrong” in the **iframe** column, fix HTML/CSS first. No converter can recover from a bad layout pass.

---

### 3.2 Module 3 — DOM snapshot

**Purpose:** Capture **one record per `[data-id]`** element after layout is stable.

**File:** `lib/domSnapshot/snapshotDom.ts`

#### What is captured per node

| Field | Source | Used for |
|-------|--------|----------|
| `id` | `data-id` attribute | Stable identity across pipeline |
| `kind` | `data-type` + tag heuristics (`inferNodeKind.ts`) | `text` / `container` / `image` |
| `bbox` | `getBoundingClientRect()` minus artboard origin | Absolute x, y, width, height |
| `parentId` / `childrenIds` | Nearest ancestor with `data-id` | Hierarchy metadata |
| `text` | `textContent` on text-like nodes | Plain string only |
| `computed.typography` | `getComputedStyle(el)` on **that element** | Single font block per node |
| `computed.box` | Background, padding, radius, shadow, border | Fills, chips, frames |
| `computed` layout | `display`, `position`, `overflow`, `zIndex`, `transform` | Conversion heuristics only |

#### What is **not** captured

- CSS class names (`.cardHead`, `.num`, `.sub`)
- Flex/grid **container rules** (`flex-direction`, `grid-template-columns`, `gap`, `place-items`, …)
- Per-child style differences inside one text node (e.g. `<span class="sub">` vs parent)
- SVG path geometry (icons are empty containers or ignored)
- Pseudo-elements (`::before`, `::after`)
- Inherited-only semantics unless reflected in **that element’s** computed style or bbox

#### `data-id` contract

Only elements with **`[data-id]`** become nodes. The pipeline does not see:

- `.copy` wrappers without `data-id`
- `<b>` inside a text node (merged into parent `textContent`)
- Grid/flex **relationships** unless each visual piece has its own `data-id` and bbox

**Authoring rule:** Put `data-id` on every **visually distinct** layer you need in the editor (header bar, title line, subtitle line, badge circle, body paragraph, etc.).

---

### 3.3 Module 4 — DOM → Scene Graph conversion

**Files:** `lib/sceneGraph/convertSnapshotToSceneGraph.ts`, `buildSceneGraphFromSnapshot.ts`

#### Output schema: Scene Graph v1

```ts
{
  schemaVersion: 1,
  document: { width, height, background, meta, ... },
  nodes: SceneGraphNode[]  // flat array, absolute coordinates
}
```

**Node types:** `frame` | `group` | `shape` | `text` | `image`

| Snapshot signal | Scene type | Visual fields |
|-----------------|------------|---------------|
| `kind: text` | `text` | `content`, `style`, optional `fills` for block boxes |
| `kind: image` | `image` | `src`, `objectFit` |
| Container + children + visual box / clip | `frame` | `fills`, `strokes`, `cornerRadius`, `effects`, `clipContent` |
| Container + children, no box | `group` | Often **not drawn** (structural only) |
| Leaf with box, no children | `shape` | Box visuals |

#### Type inference (containers)

`inferSceneType()` in `convertSnapshotToSceneGraph.ts`:

- Text → `text`
- Image → `image`
- Has children + background/radius/shadow/border or `overflow: hidden` → `frame`
- Has children only → `group` (invisible in renderer unless it has fills)
- Leaf with box → `shape`

#### Text: two rendering paths

| Path | Detection | JSON shape | Renderer |
|------|-----------|------------|----------|
| **Block text** | No inline highlight heuristic | `content` + `style`; optional `fills` on node | `TextBlockView` — fixed bbox, flex + `<p>` |
| **Inline highlight / chip** | `isInlineTextHighlight()` — colored bg + (inline display OR padding OR radius with non-block/flex display) | `style.background`, `style.padding`, `style.borderRadius` | `TextHighlightView` — `inline-block` span, **ignores node width/height** |

**Known bug class:** Elements like `.num` (circle badges) use `display: grid` + `border-radius: 999px` + background. They are misclassified as **highlights**, so the renderer draws a tiny chip instead of a 30×30 circle. See `FIX_PRIORITIES.md` and card list issues.

#### Parent text omission

`buildOmitParentTextIds()` clears `content` on a text node if it has **text children** with their own `data-id` (avoids double-drawing the headline). Parent bbox may still exist.

#### Z-order

`assignZIndex.ts` — deterministic order from DOM + computed `z-index`. Render sorts by `zIndex` ascending.

#### Hierarchy in JSON vs render

- `children?: string[]` on nodes lists child **ids**
- **Renderer does not nest:** `SceneGraphPreview` maps all nodes flat to absolute positions
- **No parent clipping** unless `clipContent: true` on that node (only from **own** `overflow: hidden`, not ancestor `.card { overflow: hidden }`)

---

### 3.4 Module 5 — Layout freezing

**File:** `lib/sceneGraph/freezeSceneGraph.ts`

Rounds `x`, `y`, `width`, `height` to 3 decimal places. Does **not**:

- Convert to parent-relative coordinates
- Recompute layout
- Store flex/grid at all

**Meaning of “freeze”:** Coordinates are **absolute in artboard space**, taken from the browser’s layout pass. Flex/grid are **discarded** after snapshot.

---

### 3.5 Module 7 — Scene graph renderer

**Files:** `components/SceneGraphPreview.tsx`, `SceneGraphNodeView.tsx`, `lib/sceneGraph/renderStyles.ts`

Strategy: **Option A** from the phase plan — HTML/CSS absolute positioning in a fixed-size div (not Konva yet).

| Feature | Support level |
|---------|----------------|
| Solid fills, border radius | Good |
| Single box-shadow | Parsed MVP |
| Linear gradients / raw `background-image` | Partial (`parseBackground.ts`) |
| Text: single style per node | Good |
| Rich text (`<b>`, mixed spans) | **Not supported** — plain `content` only |
| Text highlights (headline chips) | Supported via `style.background` |
| Circular numbered badges | **Broken** when misclassified as highlight |
| SVG icons | **Not supported** (P2.1) |
| Flex/grid re-layout | **Not supported** |
| Parent overflow clip | **Partial** — own node only |
| Nested groups | **Metadata only** |

Artboard wrapper uses `overflow: hidden`, which can clip overflow text that the iframe still shows.

---

### 3.6 Module 5 — Validation

**File:** `lib/validation/runPipelineValidation.ts`

| Check | What it proves | What it does **not** prove |
|-------|----------------|----------------------------|
| Geometry | Scene bbox ≈ snapshot bbox (1px boxes, 2px text) | Visual match, colors, fonts loading identically |
| Content | `textContent` matches (whitespace-normalized) | Bold/italic, line breaks from `display:block` spans |
| Hierarchy | Parent/child ids + bbox relationships | Nested render or clip |
| Style fidelity | Valid colors, non-empty text | Per-span styles, grid alignment |
| Stability | Post-snapshot bbox drift &lt; 0.5px | — |

A **PASS** report can still show **broken cards** (titles, badges, icons) because those are **semantic/style** failures, not bbox failures.

---

## 4. Flex, grid, and “why conversion feels poor”

### 4.1 By design: layout is not in the scene graph

```mermaid
flowchart LR
  subgraph browser [Browser — layout active]
    F["display: flex / grid"]
    G["gap, align, wrap"]
    B["getBoundingClientRect"]
  end

  subgraph json [Scene Graph — layout frozen]
    A["x, y, width, height"]
    S["style subset"]
    C["content string"]
  end

  F --> B
  G --> B
  B --> A
  B --> S
  F -.->|"discarded"| X["❌ not stored"]
  G -.->|"discarded"| X
```

Flex and grid **do their job once** in the iframe. The converter **only reads the result boxes**. The re-renderer **cannot reflow** when you resize a card or change copy length.

### 4.2 When flex/grid “break” in practice

| Symptom | Typical cause |
|---------|----------------|
| Title truncated / subtitle missing | One `data-id` on parent text; nested styled spans / line breaks not preserved as runs; single computed style; tight bbox + `overflow: hidden` on preview |
| List text “centered” or overlapping | Badge nodes rendered as highlight chips; row frames stacked absolutely without column layout |
| Icons missing | SVG not converted to `image` nodes |
| Header bar missing | `data-type="text"` on colored header (historical); should be `container` + child label |
| Double headline | Parent + child both have `data-id` and text (mitigated by omit parent content) |
| 1:1 vs 4:5 differences | `presetLayoutCss` changes font sizes and spacing |

### 4.3 What “good” HTML authoring looks like for this pipeline

1. **One measurable layer = one `data-id`.**  
   Header: `state-head` (container) + `state-head-title` + `state-head-sub` (text), not one div with nested spans only.

2. **Use `data-type` correctly.**  
   - Colored bars, cards, rows: `data-type="container"`  
   - Leaf copy: `data-type="text"`  
   - Photos: `data-type="image"` or `<img data-id="...">`

3. **Do not put `data-id` on flex/grid parents** unless you need the group bbox; put ids on **leaves** that must be editable.

4. **Prefer stable absolute-friendly structures** for MVP (as `html_canvas.txt` suggests): absolute positioning or shallow grids where every cell has its own id.

5. **Badges and circles:** ensure conversion treats them as **shaped text boxes** (fixed width/height + `fills`), not highlight chips.

6. **Avoid relying on** unprefixed wrappers (`<div class="copy">` without id) for layout you expect in JSON.

---

## 5. CSS → snapshot → JSON mapping tables

### 5.1 Typography

| CSS (computed on element) | Scene graph |
|---------------------------|-------------|
| `font-family` | `style.fontFamily` |
| `font-size` | `style.fontSize` (px) |
| `font-weight` | `style.fontWeight` |
| `line-height` | `style.lineHeight` (px or null → renderer uses ~1.2×) |
| `color` | `style.color` |
| `text-align` | `style.textAlign` (`start` → `left`) |
| `letter-spacing`, `text-transform` | `style.*` |
| Child `<span>` / `<b>` styles | **Must be preserved** as text runs (class-name agnostic); relying only on parent computed style loses fidelity |
| `text-align: center` on `.cardHead` | Inherited by child **only if** child doesn’t override; snapshot reads child element |

### 5.2 Box visuals

| CSS | Scene graph |
|-----|-------------|
| `background-color` (container) | `fills: [{ type: "solid", color }]` |
| `background-image` (gradient) | `fills` linear-gradient or `raw-background-image` |
| `border-radius` | `cornerRadius` per corner |
| `box-shadow` | `effects: [{ type: "shadow", ... }]` |
| `border` | `strokes` |
| `overflow: hidden` on **this** node | `clipContent: true` on `frame` |
| `overflow: hidden` on **ancestor** `.card` | **Not propagated** to children |

### 5.3 Layout (intentionally not in scene graph)

These affect **snapshot bboxes only**:

- `display: flex | grid | block | inline-block | grid`
- `flex-direction`, `justify-content`, `align-items`, `gap`
- `grid-template-columns`, `grid-template-rows`
- `position`, `top`, `left`, `%` widths
- `min-height`, `auto` margins

---

## 6. Alternative target: nested “Design Document” JSON

Some product specs describe a **different** schema (not implemented as canonical output today):

```json
{
  "type": "document",
  "canvas": { "width", "height", "background" },
  "styles": { "fonts": {}, "colors": {} },
  "nodes": [
    {
      "type": "card",
      "layout": { "x", "y", "width", "height" },
      "children": [
        { "type": "text", "content": "...", "style": { "fontFamily": "heading" } }
      ]
    }
  ]
}
```

| Aspect | Scene Graph v1 (current) | Design Document (target) |
|--------|--------------------------|-------------------------|
| Coordinates | Absolute artboard | Often parent-relative `layout` |
| Tree | Flat `nodes[]` + id children | Nested `children[]` |
| Types | frame/group/shape/text/image | card, stack, infoRow, button, … |
| Tokens | Raw computed CSS | `styles.fonts`, `styles.colors` |
| Layout engine on render | None | Would need flex/stack engine or pre-bake |

The R&D UI **Rendering JSON** tab shows **Scene Graph v1**. Converting to Design Document requires a **separate exporter** with semantic rules (not just bbox copy).

---

## 7. Known fidelity gaps (prioritized)

See `FIX_PRIORITIES.md` for status. Summary:

| ID | Issue | Layer |
|----|-------|-------|
| P1.x | Header bars, highlights, headline overlap | Fixture + conversion + renderer |
| P2.1 | SVG icons | Snapshot / conversion |
| P2.2 | Preset reflow | `presetLayoutCss` |
| — | `.num` badges as highlight chips | `isInlineTextHighlight` + renderer |
| — | Compound header text (title + `.sub`) | Snapshot granularity |
| — | No rich text | Snapshot + renderer |
| — | No nested clip from `.card` | Conversion + renderer |
| — | Flat render ignores hierarchy | Renderer architecture |

---

## 8. Evolution paths (recommended order)

1. **Fix conversion heuristics** — badges, grid display exclusion, header text splits in fixture.  
2. **Propagate clipping** — walk ancestors for `overflow: hidden` → `clipContent` on card frames.  
3. **Nested renderer (optional)** — render `frame` children inside parent with clip (still frozen coords).  
4. **Rich text runs** — `content: [{ text, bold, fontSize }]` from DOM walk.  
5. **SVG → image** — rasterize or embed for icon nodes.  
6. **Design Document exporter** — semantic types + token registry for agent output.  
7. **Konva/Fabric** — replace div renderer for editing (Module 7 in `html_canvas.txt`).

---

## 9. File map

| Concern | Path |
|---------|------|
| Run pipeline | `lib/htmlLayoutEngine/runHtmlLayoutEngine.ts` |
| Iframe document | `lib/htmlLayoutEngine/buildIframeSrcdoc.ts` |
| Preset CSS overrides | `lib/htmlLayoutEngine/presetLayoutCss.ts` |
| Layout stability | `lib/htmlLayoutEngine/waitForLayoutStable.ts` |
| DOM snapshot | `lib/domSnapshot/snapshotDom.ts` |
| Styles extraction | `lib/domSnapshot/extractComputedStyles.ts` |
| Node kind | `lib/domSnapshot/inferNodeKind.ts` |
| Text capture | `lib/domSnapshot/normalizeTextContent.ts` |
| Scene graph types | `lib/sceneGraph/types.ts` |
| Conversion | `lib/sceneGraph/convertSnapshotToSceneGraph.ts` |
| Freeze | `lib/sceneGraph/freezeSceneGraph.ts` |
| Validation | `lib/validation/runPipelineValidation.ts` |
| Re-render | `components/SceneGraphPreview.tsx`, `SceneGraphNodeView.tsx` |
| Fixture | `public/fixtures/sample-design.html` |
| UI playground | `components/HtmlLayoutEnginePanel.tsx` |

---

## 10. Quick diagnostic checklist

When the **scene graph render** diverges from the **iframe**:

1. Compare **Rendering JSON** node bboxes to iframe overlay (probes). If bboxes differ → snapshot/stability issue.  
2. If bboxes match but visuals differ → renderer or style heuristic (highlight vs block, missing fill, rich text).  
3. If iframe itself is wrong → HTML/CSS or `presetLayoutCss`, not conversion.  
4. Check `state-1-num` (etc.): `style.background` + small chip → badge misclassification.  
5. Check compound headers: one text node with merged `content` → need split `data-id`s.  
6. Validation PASS but UI bad → expected; extend checks beyond geometry.

---

## 11. Glossary

| Term | Meaning |
|------|---------|
| **Artboard** | `#rnd-canvas` fixed pixel surface (e.g. 1080×1080) |
| **Design-space** | Coordinates relative to artboard top-left |
| **Freeze** | Store absolute x/y/width/height; drop flex/grid |
| **Scene Graph v1** | Flat `nodes[]` format used by the R&D renderer |
| **Probe** | Legacy name for per-node bbox record (now part of snapshot) |
| **Highlight / chip** | Text with `style.background` rendered `inline-block` |

---

*Last updated to match the `html_canvas_rnd` implementation (Phases 1–5). Update this doc when conversion rules or schema versions change.*
