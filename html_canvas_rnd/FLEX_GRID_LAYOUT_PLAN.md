# HTML/CSS → Layout-Aware JSON → Pixel-Exact Re-Render (Phase Plan)

This plan upgrades `html_canvas_rnd` from the current **flat, frozen SceneGraph v1** into a **layout-aware, nested document JSON** that can reproduce the **iframe (browser) render** with extremely high fidelity, including **flex/grid** alignment behavior.

It incorporates what we discussed:

- The **iframe is the ground truth layout engine** for HTML/CSS.
- Flex/grid are **layout rules**, not pixels.
- “Pixel-exact re-render” requires either:
  - a renderer that can **execute layout rules** (flex/grid) again, or
  - a deterministic way to **re-run the browser layout** and read results.

This document is intentionally implementation-oriented: concrete phases, deliverables, success criteria, and file-level guidance for the current repo.

---

## 0. Non-Negotiable Requirements

### 0.1 Fidelity target

We define “1000% exact” in measurable terms:

- **Geometry**: per-node bbox deltas within tolerance (current pipeline already measures this).
- **Paint fidelity**: text wrapping, backgrounds, borders, shadows, and clipping visually match the iframe.
- **Determinism**: repeated runs produce stable JSON (no random IDs, stable ordering, stable rounding).

### 0.2 Class-Name Agnostic Conversion (Required)

**CSS selector names must never drive conversion logic.** Class names like `.sub`, `.title`, `.badge`, etc. are arbitrary and will differ across designs.

The conversion pipeline must be based on:

- **Computed results** from the browser at the stabilized moment:
  - `getBoundingClientRect()` (geometry)
  - `getComputedStyle()` (final cascaded/inherited styles on each element)
- **DOM structure**, not stylesheet naming conventions:
  - parent/child relationships
  - inline markup boundaries (`span`, `b`, `strong`, `em`, `br`) for rich text

This also means:

- We do **not** “detect `.sub`” as a special category.
- We **do** extract distinct styled parts of text by traversing the text subtree and capturing style at the leaf element that owns each text segment.

### 0.3 Source of truth

We will introduce a new canonical JSON format:

- **`DesignDocument` (v1)**: nested tree, layout rules (flex/grid/constraints), tokenized styles (optional), plus cached absolute geometry.
- SceneGraph v1 remains as a transitional debug artifact or derived view.

---

## 1. Architecture Decision: How To Execute Flex/Grid After JSON

Pixel-exact flex/grid re-render requires a layout executor. There are two viable execution strategies:

### Option A — Browser-Driven Reflow (Highest fidelity, fastest path)

Use the browser engine again (hidden iframe or an offscreen DOM subtree) to compute layout whenever the document changes:

- JSON → HTML/CSS (generated, deterministic) → iframe layout → snapshot → update cached geometry → render.

**Pros**
- Highest fidelity to “real CSS” (grid, wrapping, fonts).
- Minimal need to implement a flex/grid solver.

**Cons**
- Performance: re-running iframe layout on every edit can be expensive.
- Requires careful sandboxing and diffing to avoid UI flicker.

### Option B — JSON Layout Solver (Editor-grade, harder)

Store flex/grid rules in JSON and execute them with a layout engine (Yoga / Taffy / custom), plus a text measurement strategy:

- JSON rules → solver layout → geometry → render.

**Pros**
- Fast, responsive editor (ideal UX).
- No iframe dependency for every edit.

**Cons**
- Hard to match CSS grid fully.
- Text measurement/wrapping must match browser fonts and shaping to be pixel-exact.

### Recommended approach for Naplinc (Hybrid)

Implement **Option A first** to achieve fidelity quickly, while designing the JSON to support Option B later:

- JSON stores **layout rules** (flex/grid) + **cached geometry**.
- Runtime can choose:
  - **Reflow = iframe** (exact), or
  - **Reflow = solver** (fast, later).

---

## 2. New Canonical Schema: `DesignDocument` v1

### 2.1 Goals

- Represent the design as a **nested tree** (`children[]`).
- Store **layout mode** on containers (`absolute` | `flex` | `grid`).
- Store **style** as computed (for fidelity) and optional tokens (for editing).
- Store **cached geometry** to render without reflow if needed.

### 2.2 Suggested shape (conceptual)

```ts
type DesignDocument = {
  type: "document";
  id: string;
  version: "1.0";
  canvas: { width: number; height: number; background: string };
  styles?: {
    fonts?: Record<string, string>;
    colors?: Record<string, string>;
  };
  nodes: DesignNode[];
  meta: {
    preset: string;
    createdAt: string;
    source: "html-css";
  };
};

type DesignNode =
  | DesignFrame
  | DesignText
  | DesignImage
  | DesignShape;

type BaseNode = {
  id: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;

  // The key part: nested tree.
  children?: DesignNode[];

  // Layout box: either absolute artboard coords or parent-relative.
  layout: { x: number; y: number; width: number; height: number };

  // Cached / last-measured bbox from browser layout (for diagnostics and fallback).
  measured?: { x: number; y: number; width: number; height: number };
};

type DesignFrame = BaseNode & {
  type: "frame" | "group" | "card";
  layoutMode: "absolute" | "flex" | "grid";
  flex?: { direction: "row" | "column"; justify: string; align: string; gap?: number; padding?: [number, number, number, number]; wrap?: boolean };
  grid?: { columns: Array<{ type: "px" | "fr" | "auto"; value: number }>; rows?: Array<{ type: "px" | "fr" | "auto"; value: number }>; gap?: number; rowGap?: number; columnGap?: number };
  clip?: { overflowHidden?: boolean; cornerRadius?: number | [number, number, number, number] };
  fills?: Array<{ type: "solid"; color: string } | { type: "linear-gradient"; value: string }>;
  strokes?: Array<{ color: string; width: number }>;
  effects?: Array<{ type: "shadow"; value: string }>;
};

type DesignText = BaseNode & {
  type: "text";
  content: string;
  // Future-proof: rich text runs.
  runs?: Array<{ text: string; style: Partial<TextStyle> }>;
  style: TextStyle;
};

type TextStyle = {
  fontFamily: string;
  fontSize: number;
  fontWeight: string | number;
  lineHeight?: number | null;
  letterSpacing?: string;
  textAlign?: "left" | "center" | "right";
  color: string;
  background?: string;
  padding?: [number, number, number, number];
  borderRadius?: number;
};
```

**Note**: This schema intentionally resembles your desired “document/canvas/styles/nodes” model while remaining grounded in what the browser can compute.

---

## 3. Phase 1 — Add Layout Metadata to Snapshot (No Behavior Change Yet)

### Objective

Enrich snapshot output with flex/grid fields derived from `getComputedStyle()`, without changing rendering yet.

### Deliverables

- Extend DOM snapshot types to include:
  - `layout.display` (already)
  - `layout.flex`: direction, wrap, justify, align, gap, padding
  - `layout.grid`: template columns/rows (best-effort), gap
  - `layout.positioning`: absolute/relative, inset offsets
- Extend the Debug JSON panel to show these fields.

### Success criteria

- Snapshot JSON clearly identifies which nodes are flex/grid containers (`display: flex|grid`).
- For the fixture:
  - `.cardHead` shows flex + center alignment.
  - `.li` shows grid with two columns (or at minimum: grid + computed used column widths).

### Notes

This is instrumentation. It does not yet “fix” rendering issues.

---

## 4. Phase 2 — Emit Nested `DesignDocument` v1 (Tree + Measured Geometry)

### Objective

Create the new canonical JSON format from the stabilized iframe render:

HTML/CSS (iframe) → DOM snapshot (tree + computed styles) → DesignDocument JSON.

### Deliverables

- New exporter:
  - `snapshotDomTree()` (or extend current `snapshotDom()` to emit a real tree of objects, not just ids).
  - `exportDesignDocumentFromSnapshot(snapshot)`:
    - nested `children[]`
    - `layout` populated from bboxes (prefer parent-relative for editor)
    - `measured` stored as absolute artboard bbox
    - `layoutMode` inferred:
      - display flex → `layoutMode: "flex"`
      - display grid → `layoutMode: "grid"`
      - otherwise → `layoutMode: "absolute"`
- UI: new Debug tab “DesignDocument JSON”.

### Success criteria

- The JSON matches the desired document shape (document/canvas/styles/nodes).
- Nodes render-able without relying on IDs-only child pointers.

---

## 5. Phase 3 — Nested Renderer (Still Using Frozen Geometry)

### Objective

Render the nested document tree correctly (clipping, stacking context, grouped structure), but still position children using measured geometry (frozen bboxes).

This phase addresses major current pain points:

- Card clipping (`overflow: hidden`) should clip children.
- Children should be composited under their parent rather than as unrelated siblings.

### Deliverables

- New renderer component:
  - `DesignDocumentPreview` that renders nodes recursively.
- Render rules:
  - parent-relative offsets
  - apply clip on frames where computed overflow is hidden
  - maintain z-order deterministically (document order + z-index hints)
- Validation:
  - compare measured geometry vs rendered geometry (existing)
  - add “clip fidelity” checks for known card containers

### Success criteria

- Cards show correct header/body containment and clipping.
- Known “badge becomes chip” class of issues can now be fixed by node classification in the document model.

---

## 6. Phase 4 — Flex/Grid Reflow Execution (Browser-Driven, Pixel-Exact)

### Objective

Execute flex/grid *again* from JSON so that if a container size changes, children reflow exactly like the iframe.

This is the first phase where flex/grid become “real” behavior, not metadata.

### Approach (Option A)

- Deterministically generate HTML/CSS from DesignDocument:
  - layoutMode flex/grid maps back to CSS.
  - set stable `data-id` per node.
  - emit inline styles for measured computed visuals (or mapped tokens).
- Run layout in a sandbox DOM:
  - hidden iframe or offscreen DOM subtree.
- Snapshot bboxes and styles again.
- Update `measured` + `layout` in JSON.
- Render the updated JSON.

### Deliverables

- `designDocumentToHtmlCss(document)`:
  - stable output
  - no dependency on original fixture HTML
- `reflowDesignDocument(document, preset)`:
  - produces updated measured geometry
  - can be triggered:
    - on “Run layout engine”
    - later on edit operations (resize, text change)
- Validation loop:
  - Compare “fixture iframe” vs “JSON→HTML→iframe” to ensure round-trip fidelity.

### Success criteria

- Round-trip pipeline matches the original iframe layout within tight tolerance:
  - Fixture HTML → snapshot → DesignDocument
  - DesignDocument → HTML/CSS → iframe → snapshot
  - Final render equals original iframe.

This is the first realistic way to claim “pixel-exact” without writing a full CSS engine.

---

## 7. Phase 5 — Rich Text Runs (Fix Card Titles/Subtitles and Bold)

### Objective

Fix the biggest typography fidelity gaps that are not representable as a single text style:

- Header title + subtitle (`.sub`) with different font.
- Paragraph bold segments (`<b>…</b>`).

**Important:** `.sub` above is only an example from the current fixture. The real requirement is: *any* nested text markup with different computed typography must be preserved as runs, regardless of class name.

### Deliverables

- Snapshot enhancement:
  - For text nodes, capture DOM text runs by walking child nodes and collecting:
    - text
    - computed font properties at the leaf (`span`, `b`, etc.)
- DesignDocument:
  - `runs[]` for text nodes.
- Renderer:
  - First implementation may render runs as nested spans inside an absolutely positioned text box.
- Round-trip HTML generator:
  - emits spans for runs to reproduce exact styling.

### Success criteria

- `state-head-label` becomes two runs or two child nodes, reproducing line break and styles.
- List paragraphs preserve bold lead-ins.

---

## 8. Phase 6 — SVG Icons (Deferred Earlier, Needed for Full Fidelity)

### Objective

Support SVG so the “exact” claim includes icons.

### Approach options

- Rasterize SVG in the iframe at snapshot time (image data URL).
- Store raw SVG as node type and render inline.

### Success criteria

- Icons appear and are positioned correctly in both presets.

---

## 9. Phase 7 — Tokenization (Optional, For Editing UX)

### Objective

Move from raw computed CSS values to stable design tokens (`styles.colors.*`, `styles.fonts.*`) while preserving fidelity.

### Deliverables

- Extract palette/fonts from:
  - CSS variables (`--sage`, `--coral`, etc.), or
  - clustering repeated computed colors.
- Replace raw colors in nodes with token references plus fallback:
  - `style.colorToken = "text"`
  - `style.color = "rgba(...)"` (fallback / resolved)

### Success criteria

- JSON becomes editable in meaningful terms without losing the ability to re-render exactly.

---

## 10. Validation: What “Exact” Means (Automated)

To credibly claim “exact,” validation must cover more than bboxes.

### Add validation tiers

1. **Geometry** (already): bbox deltas per node.
2. **Text**:
   - content match (already)
   - run count / run styles match (new)
3. **Paint**:
   - background colors
   - border radius
   - shadow parameters
4. **Clip**:
   - children outside rounded frames are clipped (pixel test or DOM-based heuristics)
5. **Screenshot diff (optional)**:
   - render iframe + render JSON → capture both → pixel diff with threshold.

---

## 11. Work Breakdown / Milestones

### Milestone M1 (Fast, visible progress)

- Phase 1 + Phase 2:
  - snapshot includes flex/grid metadata
  - DesignDocument JSON exists in UI

### Milestone M2 (Fix current card issues structurally)

- Phase 3:
  - nested renderer + clip propagation

### Milestone M3 (Flex/grid “real” behavior)

- Phase 4:
  - JSON→HTML round-trip reflow, matching original iframe

### Milestone M4 (Typography parity)

- Phase 5:
  - rich text runs for subtitle + bold

### Milestone M5 (Full fixture parity)

- Phase 6 (SVG icons)
- Optional screenshot diff as the final guardrail

---

## 12. Practical Notes (Current Repo Constraints)

- Today’s `SceneGraphPreview` is a flat absolute renderer. It cannot express layout rules.
- The quickest “exact” solution is to **keep using the browser** as the layout and text shaping engine, including for reflow.
- A solver-based approach can be added later, but it is not the shortest path to “exact.”

---

## 13. Next Actions (What to implement first)

If we start now, the recommended first commits are:

1. Snapshot: add computed flex/grid fields (Phase 1).
2. Export: emit nested DesignDocument JSON (Phase 2).
3. UI: show “DesignDocument JSON” + render with nested renderer (Phase 3).
4. Round-trip: DesignDocument → HTML/CSS → iframe → snapshot → compare (Phase 4).

