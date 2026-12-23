# Phase-Wise Final Plan (html_canvas_rnd)

**Architecture & conversion details:** see [`HTML_TO_SCENE_GRAPH_CONVERSION.md`](./HTML_TO_SCENE_GRAPH_CONVERSION.md) (flex/grid behavior, schema, fidelity limits, authoring rules).  
**Full implementation plan for flex/grid + exact re-render:** see [`FLEX_GRID_LAYOUT_PLAN.md`](./FLEX_GRID_LAYOUT_PLAN.md).

This document describes the complete, phase-wise work to implement the R&D pipeline defined in `html_canvas.txt`, in a way that ultimately produces a “render again” output from a generated scene-graph JSON.

Scope: All implementation work lives in `html_canvas_rnd/` (no functional changes required in `inforgraphics_frontend/` for this R&D path).

## Assumptions / Definitions

- **Design-space coordinates**: coordinates measured in the fixed artboard (e.g., 1080×1080 or 1080×1350).
- **Source of truth**: the emitted scene-graph JSON (not HTML).
- **Canvas preview**: the UI inside `html_canvas_rnd/` that displays the intermediate and final outputs.

## Target Outcome

1. A Module that renders **HTML/CSS in a hidden iframe sandbox** at a fixed artboard size (Module 2).
2. A pipeline that measures DOM output and emits enough information to reconstruct a **scene graph JSON**.
3. A renderer that can **re-render the scene graph JSON** back into visuals inside `html_canvas_rnd/`.
4. A validation loop that compares iframe DOM geometry vs rendered scene-graph geometry.

---

## Phase 1 — Module 2 Only (iframe HTML/CSS Layout Engine)

### Deliverables

1. Hidden iframe sandbox that injects:
  - preset-sized artboard container (design-space size)
  - provided HTML markup
  - provided CSS
2. Layout stabilization before measurement:
  - wait for `document.fonts.ready` (iframe)
  - wait for images (`img.decode()` where available, or load/error fallback)
  - wait for 1–2 animation frames
  - (optional but recommended) bbox stability check for `[data-id]` elements
3. `data-id` probing output:
  - normalized `bbox` relative to `#rnd-canvas`
  - minimal element identity (id/tagName/type) for debugging
4. RnD UI with:
  - preset selector
  - fixture loader (single HTML file can contain `<style>`)
  - preview of iframe render
  - bbox overlay + JSON debug output

### Success Criteria

- Sample HTML renders correctly inside the iframe preview.
- “Layout stable” check passes (or stabilizes within tolerance).
- All emitted coordinates are normalized to the artboard root (origin at `#rnd-canvas`).

### Phase 1 Validation Checklist

- iframe render shows all elements (no clipping/scale mismatch)
- bbox overlay shows elements in correct positions
- “stable after stabilization” message is green for the fixture

---

## Phase 2 — Module 3 (DOM Snapshot Engine: geometry + styles/content)

### Deliverables

1. Upgrade the current probes into a structured **DOM snapshot** per `[data-id]` node.
2. For each probed node, emit at least:
  - geometry: normalized `bbox` (already implemented)
  - text content: `textContent` for text-like nodes
  - computed style subset (MVP):
    - typography: `fontFamily`, `fontSize` (px), `fontWeight`, `lineHeight` (px when available)
    - `color` (rgb/rgba; hex optional)
    - `textAlign`, `letterSpacing`, `textTransform` (if relevant)
  - box visuals subset:
    - `backgroundColor` (solid MVP)
    - `borderRadius` (px; per-corner optional later)
    - `boxShadow` (at least first shadow MVP)
  - hierarchy signals:
    - `parentId` OR `childrenIds` derived from DOM traversal
  - optional (later): overflow/clipping indicators (`overflow: hidden`)

### Success Criteria

- The DOM snapshot JSON contains enough information to reconstruct text appearance and basic container visuals.
- Snapshot is consistent across repeated runs after stabilization.

### Phase 2 Validation Checklist

- every important `[data-id]` has geometry + content
- text nodes include correct content strings
- computed typography values are present for text nodes
- container nodes include background/borderRadius/boxShadow where applicable

---

## Phase 3 — Module 4 + Module 5 (DOM → Scene Graph + Layout Freezing)

### Deliverables

1. Conversion layer that transforms DOM snapshot into **scene graph JSON**.
2. Minimum scene-graph mapping rules (MVP):
  - `p/span/text-like` → `type: "text"` with:
    - `content`
    - font size/weight/lineHeight/color/textAlign
  - `div/img`:
    - `img` → `type: "image"` with `src` and object-fit mapping (MVP)
    - `div` with `backgroundColor` / borderRadius / boxShadow → `type: "shape"` or `"frame"`
  - `overflow: hidden` + border radius → interpret as clipping frame (freeze/clip later in render)
3. “Freeze layout”:
  - all nodes must end up with **absolute design-space coordinates**
  - relative layout concepts (flex/grid) are treated as a temporary DOM rendering mechanism; output must be absolute
4. Z-ordering:
  - use DOM order and/or computed z-index where present (MVP)
  - deterministic ordering for stable diffs

### Success Criteria

- Scene-graph JSON can be generated for the fixture with:
  - correct hierarchy (frames/groups)
  - visually meaningful styles (text + background + rounding + shadow)
  - correct geometry

### Phase 3 Validation Checklist

- scene-graph node count is reasonable vs `[data-id]` nodes
- hierarchy relationships preserve grouping and clipping
- bbox geometry from scene graph matches iframe bbox within tolerance

---

## Phase 4 — Module 7 (Scene Graph Rendering Engine inside html_canvas_rnd)

### Deliverables

1. Implement a renderer that takes your scene-graph JSON and re-renders it inside `html_canvas_rnd/`.
2. MVP renderer strategy options:
  - Option A (fast): render using HTML/CSS absolute positioning inside a fixed-size artboard div.
  - Option B (later): switch to Konva/Fabric if you need interactive editing soon.
3. Render features required for MVP fidelity:
  - text layout: font size/weight/line height alignment
  - shapes: solid background + borderRadius
  - clipping: overflow hidden + border radius (best-effort MVP)
  - shadow: first boxShadow approximation (MVP)
  - layering: deterministic z-index ordering

### Success Criteria

- Rendering from scene-graph JSON reproduces the iframe layout visually.
- Node geometry (measured bboxes from rendered DOM, if implemented) matches iframe bboxes within tolerance.

### Phase 4 Validation Checklist

- visual comparison between iframe and scene-graph render is “close”
- bbox comparison passes for all `[data-id]` elements present in the scene graph

---

## Phase 5 — Validation Loop + Iteration ✅

### Deliverables

1. Automated comparison (even if lightweight):
  - run Module 2 (iframe)
  - run Modules 3–7 pipeline
  - compare geometry bboxes per node id
  - output a diff report (max delta px, failed node ids)
2. Iteration plan:
  - add missing style fields whenever deltas are large
  - extend shape/effects support (gradients first, then more effects)

### Success Criteria

- For the first production-worthy fixture, the geometry diff is within an agreed tolerance (for example, < 2px for text containers and < 1px for simple boxes; pick thresholds after first comparisons).

### Phase 5 Validation Checklist

- `lib/validation/` — `runPipelineValidation`, post-stability measure, style fidelity checks
- Validation report attached to `runHtmlLayoutEngine` result
- UI: `ValidationReportPanel` + Validation debug JSON tab
- Tolerances: 1px boxes, 2px text, 0.5px post-stabilization drift
- Font stack on iframe srcdoc + scene graph re-render (avoids Times fallback)
- Text re-render: top-aligned flex, `pre-wrap` wrapping

### Implementation Notes

- Entry: `runPipelineValidation({ snapshot, sceneGraph, postStabilityDeltaPx })`
- UI panel: `components/ValidationReportPanel.tsx`

---

## Suggested “Minimum Viable” Feature Subset (to avoid blocking)

Start with:

- text nodes: content + typography basics
- solid backgrounds + borderRadius
- boxShadow (single shadow MVP)
- hierarchy: frames/groups based on DOM nesting + overflow hidden
- images (optional early; only if you have local fixtures that load reliably)

Defer:

- gradients to full fidelity (unless your fixtures require it immediately)
- complex filter chains (blur/brightness overlays)
- perfect text line-break reconstruction beyond what the browser already does

---

## Milestone Timeline (What “Done” Means)

1. **Phase 1 Done**: iframe render + normalized bbox probes work with stability. ✅
2. **Phase 2 Done**: DOM snapshot includes computed typography and container visuals + hierarchy. ✅
3. **Phase 3 Done**: DOM snapshot converts to scene graph JSON that preserves styles + absolute geometry. ✅
4. **Phase 4 Done**: scene graph JSON re-renders with minimal visual mismatch. ✅
5. **Phase 5 Done**: validation report demonstrates acceptable bbox diffs + iterative improvements. ✅

