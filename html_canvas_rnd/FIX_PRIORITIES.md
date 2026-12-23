## Fix Priorities (Html → Snapshot → Scene Graph → Render)

**How conversion works (flex/grid, schema, gaps):** [`HTML_TO_SCENE_GRAPH_CONVERSION.md`](./HTML_TO_SCENE_GRAPH_CONVERSION.md).  
**Full implementation plan (flex/grid + exact re-render):** [`FLEX_GRID_LAYOUT_PLAN.md`](./FLEX_GRID_LAYOUT_PLAN.md).

This document lists the **priority-ordered fixes** required to make the `html_canvas_rnd` pipeline match the target infographic layout (iframe source) and pass Phase 5 validation.

Scope: `html_canvas_rnd/` only.

---

## P0 — Blocking Issues (Must Fix First)

### P0.1 Fixture contains multiple HTML documents (duplicate IDs) — **DONE**
- **Symptom**: Massive validation failures and instability (e.g., Δ ~472px), duplicated `data-id`s, inflated node counts.
- **Evidence**: `public/fixtures/sample-design.html` contained **two `<!DOCTYPE html>` blocks** and two closing `</html>` tags.
- **Root cause**: `parseHtmlFixture.ts` extracts `<style>` and uses `doc.body.innerHTML`. When two documents exist, parsing becomes undefined and duplicate `data-id`s break assumptions.
- **Fix applied**:
  - Removed the second concatenated document from `public/fixtures/sample-design.html` (kept the first complete artboard only).
  - Added `takeFirstHtmlDocument()` in `parseHtmlFixture.ts` so accidental double-doc fixtures only parse the first document.
- **Verify**:
  - `sample-design.html` has exactly one `<!DOCTYPE html>` and one `</html>`.
  - All `data-id` values are unique (~176 nodes, not ~352).
  - Re-run layout engine; post-stability delta should improve significantly (target \(< 1px\)).

---

## P1 — Core Visual Fidelity (High Impact / Short Path) — **DONE**

### P1.1 Card header backgrounds not rendering — **DONE**
- **Symptom**: Header bars (sage/coral/teal/orange) disappear in scene-graph render.
- **Root cause**: Fixture marks headers as `data-type="text"` which forces `kind === "text"` in snapshot; conversion emits **text nodes without fills**.
  - Snapshot: `lib/domSnapshot/inferNodeKind.ts`
  - Conversion: `lib/sceneGraph/convertSnapshotToSceneGraph.ts` (text nodes drop `computed.box`)
- **Fix**:
  - In fixture: set header bars to `data-type="container"` (or remove `data-type` and rely on tag inference).
  - Optional: Add a rule in conversion: if a “text” node has a visible `computed.box.backgroundColor/backgroundImage`, emit fills/corner radius on that node (or convert it to `shape/frame` + nested text).
- **Verify**:
  - Scene graph nodes for headers include `fills` (solid color).
  - Scene graph render shows colored header bars.

### P1.2 Text highlights (chips) — text style in JSON — **DONE**
- **Symptom**: “New Algorithm” and “May 2026” highlight rectangles do not appear in scene-graph render.
- **Root causes**:
  - Conversion: text nodes do not emit fills/cornerRadius.
  - Renderer: `SceneGraphNodeView.tsx` explicitly clears `background` for text nodes.
- **Fix applied**:
  - `SceneTextStyle` now includes `background`, `padding`, `borderRadius`, `display`.
  - Snapshot captures padding on text nodes; conversion maps inline highlights to `style.*` (not `node.fills`).
  - Renderer uses `inline-block` chip for `style.background`; block text boxes still use `node.fills`.
- **Verify**:
  - Debug JSON for `hl-algorithm` / `hl-date` shows full `content` + `style.background` + `style.padding`.

### P1.3 Overlapping / corrupted title text — **DONE**
- **Symptom**: Title looks “double-drawn” or visually broken in scene-graph render.
- **Root cause**: Parent `h1` (`data-id="headline"`) contains text + highlighted spans also have `data-id` and will be rendered again. Snapshot captures both; conversion produces two separate text nodes at overlapping bboxes.
- **Fix options (pick one)**:
  - **Option A (fast fixture fix)**: Do not put `data-id` on the parent headline; only on leaf spans/parts.
  - **Option B (conversion fix)**: If a text node has `data-id` text-children, treat the parent as structural/container-only and emit no text content.
  - **Option C (later)**: Add rich-text runs and render as one node.
- **Verify**:
  - No overlapping title layers; title renders once with correct highlights.

---

## P2 — Missing Icons (SVG)

### P2.1 SVG icons do not appear
- **Symptom**: Iconography in the left/right top cards is missing in scene-graph render.
- **Root cause**: Scene graph has no vector primitive; snapshot does not convert SVG paths to shapes; conversion only supports `text`, `image`, and box visuals.
- **Fix options**:
  - **Option A (recommended MVP)**: Rasterize SVG to data URL during snapshot and emit as `type: "image"` nodes.
  - **Option B (hybrid R&D)**: Preserve a limited “raw SVG” node and render it directly in the scene-graph renderer.
  - **Option C (fixture-only)**: Replace SVG with `<img>` icons or emoji (lowest effort, less faithful).
- **Verify**:
  - Icons appear in scene-graph render and their bboxes match.

---

## P2 — Multi-Preset Support (1080×1080 and 1080×1350)

### P2.2 4:5 layout reflow / clipping — **DONE**
- **Symptom**: `linkedin_4_5` reflows/clips differently; stability/geometry deltas spike.
- **Root cause**: Layout rules designed for 1:1 may not fit 4:5; grid rows and large headline can drive different wrapping between passes.
- **Fix applied**:
  - `lib/htmlLayoutEngine/presetLayoutCss.ts` — injected per preset in `buildIframeSrcdoc` (tighter scale for 1:1, roomier for 4:5).
  - `#rnd-canvas[data-preset]` attribute on iframe root.
  - Stronger stabilization: extra animation frame + `stabilityMaxFrames: 12` in panel.
  - Post-stability check uses `normalizeBbox` on same DOM nodes (not full re-snapshot).
- **Verify**:
  - Both presets pass stability and have low geometry deltas.

---

## P3 — Quality Improvements (After Core Fidelity) — **DONE**

### P3.1 Line-height warnings (`lineHeightPx: null`) — **DONE**
- **Symptom**: Many style warnings: “has no resolved lineHeight”.
- **Root cause**: CSS `line-height: normal` cannot be converted to px reliably.
- **Fix applied**:
  - Validator no longer warns on `lineHeight === null` (valid CSS `normal`).
  - Renderer uses `resolvedLineHeightCss()` (~1.2× font size when null).
  - Serif stack warnings only for bare Times fallback, not `ui-serif` stacks.
- **Verify**:
  - Style warnings drop sharply without geometry drift.

### P3.2 Text content mismatches (punctuation/parentheses) — **DONE**
- **Symptom**: Validation content mismatch for `lead-2`, `lead-5`.
- **Root cause**: Content trimming/normalization between snapshot and scene graph.
- **Fix applied**:
  - `captureTextContent()` preserves full `textContent` in snapshot (no `.trim()` on store).
  - `textContentMatches()` for validation (collapses whitespace only for compare).
- **Verify**:
  - Content validation: 100% pass.

---

## Recommended Execution Order (Fastest Path to PASS)

1. **P0.1** Fix fixture to a single HTML document (remove duplicates).
2. **P1.1** Fix `data-type` misuse for colored header bars.
3. **P1.2** Support fills on text nodes or split `{shape}+{text}` for highlight chips; update renderer to respect those fills.
4. **P1.3** Remove parent+child text overlap in the headline.
5. **P2.1** Implement icon strategy (SVG → image or hybrid SVG node).
6. **P2.2** Add preset-aware CSS rules for 1:1 vs 4:5.
7. **P3** Reduce warnings and tighten content preservation.

---

## “Definition of Done” (Acceptance Checklist)

- **Stability**: post-stabilization Δ \(< 1px\)
- **Geometry**: 100% nodes within tolerance (or agreed thresholds)
- **Content**: 100% text nodes match
- **Visual**: scene-graph render matches iframe source closely (highlights, header colors, cards, icons)

