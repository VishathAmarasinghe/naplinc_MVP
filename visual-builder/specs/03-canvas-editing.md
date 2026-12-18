# Spec 03: Canvas editing

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every hand edit from the doc's Canvas editing section, the image upload pipeline, live layout checks with a badge and auto-fit, and the Debug JSON panel, all going through id-based operations.

**Architecture:** The parent page reads and edits the script-free iframe DOM directly (same origin, no `allow-scripts`). Every committed action becomes an operation batch sent to the server. While a slider or drag is in progress, the web app applies the ops locally with `@vb/ops` to a preview copy and re-renders. The commit happens on release. `measurePage` and the pure layout checks run in the browser after each redraw.

**Tech Stack:** React, zustand, `@vb/ops`, `@vb/renderer`, `@vb/blocks`, `@vb/measure/dom`, `@vb/checks`, sharp (server), Playwright e2e. No Moveable unless drag handles take more than a day (doc).

**Spec:** `docs/architecture.md` (Canvas editing; Images, icons and backgrounds; Smart blocks; Rendering, checks and export; F21–F31, F35–F41). Global constraints: `specs/README.md`. Interfaces from specs 01–02.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- The canvas never changes `design.json` except through `useProject.applyOps` (spec 01 Task 7). Local preview changes are discarded on commit or cancel.
- Coordinates inside the iframe are unscaled page pixels (the scale transform sits outside the iframe). Convert pointer positions with `toPagePoint(clientX, clientY)` from Task 1, never by hand.
- One commit per gesture: a drag, a slider move or a text edit sends exactly one batch when it ends.
- No browser dialogs. Confirmations are inline (for example, "Delete page? Yes / No").
- Keyboard shortcuts limited to the doc's list: undo (Cmd/Ctrl+Z), redo (Shift+Cmd/Ctrl+Z), arrow keys for reorder, Enter and Escape in text editing, Delete for the selected node.

## Review Focus

1. **Typing a long word in inline editing that overflows the frame.** Expect the badge to turn red as soon as the edit is saved, with Auto-fit offered. Test in Task 13 (S10).
2. **Pasting rich text (from Word or a web page) into inline editing.** Expect plain text only, with no foreign tags in the runs. Test in Task 3.
3. **Dragging a free part off the page.** Expect the position to be clamped so that at least 40px of the part stays on the page. Test in Task 4.
4. **Uploading a HEIC, a corrupt JPEG or a 20 MB file.** Expect a clear message ("Unsupported image type" or "Image is larger than 15 MB"), no asset written and the design unchanged. Test in Task 7.
5. **Switching projects or pages while a slider drag is in progress.** Expect the drag to be cancelled, with no op sent to the wrong project. Test in Task 8.

---

### Task 1: Iframe bridge and overlay layer

**Files:**
- Create: `apps/web/src/canvas/bridge.ts`, `Overlay.tsx`, `usePreview.ts`
- Modify: `apps/web/src/canvas/CanvasView.tsx`
- Test: `apps/web/src/canvas/bridge.test.ts` (jsdom)

**Interfaces:**
- Consumes: `CanvasView.onFrameReady(doc)` (spec 02 Task 10), `apply` from `@vb/ops`.
- Produces:

```ts
class CanvasBridge {
  constructor(doc: Document, scale: number);
  nodeIdAt(target: EventTarget | null): { nodeId: string; itemId?: string } | null;  // closest [data-vb-id] / [data-vb-item]
  rectOf(nodeId: string, itemId?: string): { x: number; y: number; w: number; h: number } | null;  // page coords
  element(nodeId: string): HTMLElement | null;
  toPagePoint(clientX: number, clientY: number, iframeRect: DOMRect): { x: number; y: number };
  on(type: 'click' | 'dblclick' | 'pointerdown' | 'pointermove' | 'pointerup' | 'keydown', fn: (e: Event) => void): () => void;
}
function usePreview(): { previewDesign: Design | null; preview(ops: Operation[]): void; cancel(): void; commit(label?: string): Promise<void> };
```

- `Overlay` draws absolutely positioned boxes over the iframe from `rectOf × scale`: the selection box (2px accent outline), hover outline (1px dashed), drop indicator, snap guides, and the width handle for free nodes.
- `usePreview.preview(ops)` applies ops locally (`author: 'user'`) to the current design and re-renders the canvas from `previewDesign`. `commit` sends the accumulated ops once; `cancel` restores. `CanvasView` renders `previewDesign ?? design`.

- [ ] **Step 1: Write the failing tests**

```ts
test('nodeIdAt returns the closest data-vb-id and item id', ...);
test('toPagePoint divides by scale and subtracts iframe offset', () => { /* scale 0.5, iframe at (100,50): client (300,250) -> page (400,400) */ });
test('usePreview: preview twice then commit sends one batch with both ops', ...);
test('usePreview: cancel restores the committed design', ...);
```

- [ ] **Step 2–4:** `npx vitest run apps/web` (FAIL), implement, run (PASS).

- [ ] **Step 5: Commit**

```bash
git checkout -b vb/03-canvas-editing
git add visual-builder/apps/web && git commit -m "visual-builder: canvas bridge, overlay and local preview" -- visual-builder/
```

---

### Task 2: Selection

**Files:**
- Create: `apps/web/src/canvas/selection.ts`, `useSelection.ts`
- Modify: `Toolbar.tsx` (Select parent, Delete)
- Test: `apps/web/src/canvas/selection.test.ts`

**Interfaces:**
- Produces (pure, on the design tree):

```ts
type Selection = { nodeId: string; itemId?: string } | null;
function selectOnClick(design: Design, pageId: string, hit: { nodeId: string; itemId?: string }, current: Selection): Selection;
function selectOnDoubleClick(design: Design, pageId: string, hit: { nodeId: string; itemId?: string }, current: Selection): Selection;
function selectParent(design: Design, current: Selection): Selection;
```

- Rules:
  - **Click** selects the nearest ancestor-or-self of the hit that has a `name` and is not the page root. If none exists, it selects the hit itself. If the current selection already contains the hit, the click keeps the current selection.
  - **Double-click** on a hit inside the current selection selects the child of the current selection on the path to the hit ("goes inside"). For a block, it selects the hit item (`itemId`). For a text node that is already selected, it starts text editing (Task 3).
  - **Select parent** goes to the nearest named ancestor, or the parent when none is named. From the page root it gives `null`.
  - **Escape** clears the selection. **Delete** sends `delete` for the selected node (never the page root).

- [ ] **Step 1: Write the failing tests** (on the sample design)

```ts
test('click on a run span inside Headline selects n2 (named)', ...);
test('click inside an unnamed div selects nearest named ancestor', ...);
test('second click inside the selected group keeps the group', ...);
test('double-click inside the selected group selects the next level down', ...);
test('double-click inside a block selects the item', () => { /* -> { nodeId: 'n3', itemId: 's1' } */ });
test('select parent from page root child returns null at root', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: canvas selection rules"`.

---

### Task 3: Inline text editing and highlights

**Files:**
- Create: `apps/web/src/canvas/textEdit.ts`, `domToRuns.ts`, `TextEditBar.tsx`
- Test: `apps/web/src/canvas/domToRuns.test.ts` (jsdom), `textEdit.test.ts`

**Interfaces:**
- Produces: `domToRuns(el: HTMLElement): Run[]`, `toggleMark(doc: Document, mark: 'primary' | 'accent'): void` (wraps or unwraps the current selection range in `span[data-mark]`), `startTextEdit(bridge, nodeId, onSave: (runs: Run[]) => void, onCancel: () => void): () => void`.
- Rules:
  - Editing sets `contentEditable="true"` on the node's element in the iframe and focuses it.
  - **Enter** saves: it sends `setRuns`, and the server auto-locks `runs` because the author is the user. **Shift+Enter** inserts `<br>`. **Escape** cancels and re-renders. A blur saves.
  - Paste is intercepted and inserted as plain text only.
  - `domToRuns` maps: text → run; `span[data-mark]` → `mark`; `b`/`strong` or `font-weight ≥ 600` → `bold`; `i`/`em` → `italic`; `br` → `\n`. Unknown elements contribute their text only. Adjacent runs with equal properties merge. Empty runs are dropped.
  - `TextEditBar` floats above the edited node with "Highlight" (accent), "Highlight box" (primary) and "Clear highlight".

- [ ] **Step 1: Write the failing tests**

```ts
test('domToRuns round-trips renderRuns output', () => { /* for each fixture runs: domToRuns(parse(renderRuns(runs))) equals runs */ });
test('pasted <p><b>Hi</b> there</p> becomes plain text', ...);
test('adjacent equal runs merge', ...);
test('br becomes \\n', ...);
test('toggleMark wraps a selected word and unwraps when toggled again', ...);
test('save sends one setRuns op for the node', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: inline text editing with highlights"`.

---

### Task 4: Reorder, free move, snapping, width handle

**Files:**
- Create: `apps/web/src/canvas/drag.ts`, `snap.ts`, `reorder.ts`, `freeMove.ts`
- Modify: `Toolbar.tsx` (Free move / Back to layout)
- Test: `apps/web/src/canvas/snap.test.ts`, `reorder.test.ts`, `freeMove.test.ts`

**Interfaces:**
- Produces:

```ts
function dropAfterId(siblings: { id: string; rect: Rect }[], pointer: { x: number; y: number }, axis: 'x' | 'y', draggedId: string): string | null;
function arrowMove(design: Design, nodeId: string, dir: 'prev' | 'next'): Operation | null;     // move one step among siblings
const GUIDES = { x: [64, 540, 1016], y: [64, 675, 1286] };
function snap(rect: Rect, threshold?: number): { x: number; y: number; guides: { axis: 'x' | 'y'; at: number }[] };  // threshold default 8
function clampOnPage(rect: Rect, minVisible?: number): Rect;                                      // minVisible default 40
function freeOp(bridge: CanvasBridge, design: Design, nodeId: string): Operation;                 // builds `free` with position, spacer, inherited
```

- Rules:
  - Dragging starts after 4px of movement on the selected node.
  - **Laid-out node:** reorder among its siblings only. The axis comes from the parent's computed `flex-direction` (`row` → `x`, else `y`; grid → `y`). The drop indicator sits at the gap. Dropping sends `move { id, parentId: same parent, afterId }`.
  - **Free node:** move with `snap` against `GUIDES`, matching the rect's left/centre/right edges to x guides and top/middle/bottom to y guides. The position is clamped with `clampOnPage`. Dropping sends `set position.x` and `position.y` in one batch.
  - **Free move button:** sends `freeOp`. `position` is the node's current rect; `z` is the highest z among free nodes + 1; `spacer` is the current rect's size. `inherited` holds the computed `font-family`, `font-size`, `font-weight`, `line-height`, `color`, `text-align` and `letter-spacing` of the node's element.
  - **Back to layout:** sends `attach { id }`.
  - **Width handle** (free nodes only): drag the right edge to set `position.w`, minimum 40, snapping the right edge to the x guides.
  - **Arrow keys** on a selected laid-out node: Up or Left sends `arrowMove(prev)`, Down or Right sends `arrowMove(next)`.

- [ ] **Step 1: Write the failing tests**

```ts
test('snap pulls a rect whose centre is 5px from 540 onto 540', ...);
test('snap does nothing at 9px', ...);
test('snap reports the guides used', ...);
test('clampOnPage keeps 40px visible', () => { /* rect x=1070,w=300 -> x=1040 */ });
test('dropAfterId on a column: pointer above first sibling midpoint -> null', ...);
test('arrowMove next on the last sibling -> null', ...);
test('freeOp copies computed inherited styles and spacer size', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: reorder, free move with snapping and width handle"`.

---

### Task 5: Text style: size steps, colour, font

**Files:**
- Create: `apps/web/src/panels/StylePanel.tsx`, `apps/web/src/panels/typeSteps.ts`
- Test: `apps/web/src/panels/typeSteps.test.ts`

**Interfaces:**
- Produces: `nextSize(currentPx: number, scale: BrandKit['typeScale'], dir: 'up' | 'down', role: NodeRole | undefined, minBody: number): number | null`.
- Rules:
  - Steps are the sorted `typeScale` values (22, 28, 34, 44, 56, 72, 96, 120).
  - **Up:** the next step strictly above the current size; `null` above 120.
  - **Down:** the next step strictly below; never below `minBody` for roles `body`, `caption`, `label`, `source` and `subtitle`. A size between steps snaps to the next step in the chosen direction.
- `StylePanel` shows the following for the selected node:
  - Size − / + (sends `set style.font-size`).
  - Colour: a token swatch list from `design.tokens` sending `set style.color` with `$name`, plus a hex input accepting `#RRGGBB` only.
  - Font: a select of the brand's heading, body and mono families sending `set style.font-family` with the quoted family.
  - For a group, the style is set on the group (children inherit).

- [ ] **Step 1: Write the failing tests**

```ts
expect(nextSize(72, scale, 'up', 'title', 22)).toBe(96);
expect(nextSize(80, scale, 'up', 'title', 22)).toBe(96);
expect(nextSize(80, scale, 'down', 'title', 22)).toBe(72);
expect(nextSize(22, scale, 'down', 'body', 22)).toBeNull();
expect(nextSize(120, scale, 'up', 'title', 22)).toBeNull();
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: text size steps, colour and font controls"`.

---

### Task 6: Theme tokens and theme switch

**Files:**
- Create: `apps/web/src/panels/ThemePanel.tsx`
- Test: `apps/web/e2e/theme.spec.ts` (part of S13)

**Interfaces:**
- Consumes: `setToken` (with `deriveVariants` default true), `setTheme`, `themeTokens(brand, name)`.
- `ThemePanel` lists base tokens (names without `-dark`/`-light`) with a colour input each; a change previews live and commits `setToken` on input `change`. A theme select sends `setTheme { theme, tokens: themeTokens(brand, theme) }`. Tokens in `design.lockedTokens` show a small lock icon. The user can still edit them; agents skip them.

- [ ] **Step 1: Write the failing test**

```ts
test('S13: changing accent recolours every linked part including accent-dark', async ({ page }) => {
  // fixture: headline accent run uses $accent, a shape uses $accent-dark
  // set accent to #00AA88 via the panel
  // in the frame: computed colour of [data-mark="accent"] is rgb(0,170,136); the $accent-dark shape equals mix('#00AA88','#000000',0.25)
});
test('switching to light theme changes --bg on the page wrapper', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: theme token editing and theme switch"`.

---

### Task 7: Image upload pipeline

**Files:**
- Create: `packages/assets/src/upload.ts`
- Create: `apps/server/src/routes/assets.ts`
- Test: `packages/assets/src/upload.test.ts`, `apps/server/src/routes/assets.test.ts`

**Interfaces:**
- Consumes: `Storage.saveAsset` (spec 01 Task 5), `UPLOAD_MAX_BYTES`, `PREVIEW_MAX_PX`.
- Produces:

```ts
type ProcessedUpload = { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp'; mime: string; width: number; height: number; brightness: number };
function processUpload(buf: Buffer): Promise<ProcessedUpload>;   // throws UploadError('unsupported' | 'too_large' | 'corrupt')
```

- With sharp: check the size first (`too_large` above 15 MB). Read `metadata()`; the format must be `jpeg`, `png` or `webp` (`unsupported` otherwise); a decode failure gives `corrupt`.
- `original` = `sharp(buf).rotate()` re-encoded in the same format with no metadata: rotation is fixed and EXIF/GPS removed.
- `preview` = the rotated image resized to fit inside 2160×2160 without enlargement.
- `width` and `height` are the rotated original's size. `brightness` = `greyscale().stats().channels[0].mean / 255` of the preview, rounded to 3 decimals.
- Asset providers are a registry, `ASSET_PROVIDERS: Record<string, { search?(q): Promise<unknown[]>; fetch?(id): Promise<Buffer>; rights: string }>` in `packages/assets/src/providers.ts`, holding only `upload` now (stock and AI images are Later, doc F42).
- `POST /api/projects/:id/assets` (multipart field `file`) → 201 `Asset`; errors: 413 `{ error: 'too_large', message: 'Image is larger than 15 MB' }`, 415 `{ error: 'unsupported', message: 'Unsupported image type: use PNG, JPEG or WebP' }`, 422 `{ error: 'corrupt', message: 'The image could not be read' }`. The vision focus suggestion (doc's upload step 4) is Later.

- [ ] **Step 1: Write the failing tests**

```ts
test('JPEG with EXIF orientation 6 (400x200) comes out 200x400', async () => {
  const input = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#808080' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const r = await processUpload(input); expect([r.width, r.height]).toEqual([200, 400]);
});
test('original has no EXIF after processing', ...);           // (await sharp(r.original).metadata()).exif is undefined
test('preview of a 5000x3000 PNG is 2160x1296', ...);
test('brightness of a white image is 1 and black 0', ...);
test('GIF is unsupported; random bytes are corrupt; 16 MB is too_large', ...);
test('route writes a1 and a1.preview and returns Asset; error leaves assets/ empty', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: image upload pipeline"`.

---

### Task 8: Image controls and background panel

**Files:**
- Create: `apps/web/src/panels/ImagePanel.tsx`, `imageMath.ts`, `BackgroundPanel.tsx`, `UploadButton.tsx`
- Test: `apps/web/src/panels/imageMath.test.ts`, `apps/web/e2e/image.spec.ts` (S14), `apps/web/e2e/background.spec.ts` (S17)

**Interfaces:**
- Consumes: `computeCrop`, `blurWarning` (spec 02 Task 3), `usePreview` (Task 1), upload route (Task 7).
- Produces:

```ts
function dragFocus(crop: Crop, focus: { x: number; y: number }, dx: number, dy: number, flip: boolean): { x: number; y: number };
// x' = clamp(focus.x - (flip ? -dx : dx) / crop.imgW, 0, 1); y' = clamp(focus.y - dy / crop.imgH, 0, 1)
function frameForRatio(w: number, ratio: '4:5' | '1:1' | '16:9'): { w: number; h: number };   // h = round(w*5/4 | w | w*9/16)
function cropBox(crop: Crop, frame: { w: number; h: number }): { x: number; y: number; w: number; h: number };  // fractions of the original
```

- `ImagePanel` (image node selected):
  - Drag inside the frame previews `set focus`. Zoom slider 1–4 (step 0.05). Ratio buttons 4:5, 1:1, 16:9 (`set frame`). Shape select. Flip toggle.
  - Brightness, contrast and saturation sliders 0–200. Tint: token, plus opacity 0–0.8.
  - Reset: zoom 1, focus 0.5/0.5, filters 100, no tint, flip false.
  - The original preview shows the `cropBox` outline. The blur warning text comes from `blurWarning`.
  - "Replace image" uploads and sends `set asset`. ("Add image" inserts `{ type: 'image', frame: { w: 952, h: 600, shape: 'rounded' }, focus: {0.5, 0.5}, zoom: 1 }` after the selection.)
- `BackgroundPanel` (no selection, or page selected):
  - Presets: Plain `[solid $bg]`; Gradient `[gradient 155 $bg→$bg-dark]`; Gradient with dots `[gradient, dots gap 54 $ink 0.16]`; Picture with darkening `[image <asset> focus 0.5/0.5, overlay #000000 0.55]`, which asks for an upload when the project has none.
  - Colour pickers for the solid and gradient colours, and a Darken slider 0–0.9 for the overlay opacity.
  - Everything is sent as `setBackground`. A text tone select (Auto, Light text, Dark text) sends `setPage { pageId, textTone }`.
- Switching project or page during a drag calls `usePreview.cancel()`.

- [ ] **Step 1: Write the failing tests**

```ts
test('dragFocus moves focus opposite to drag and clamps', ...);
test('frameForRatio 952 16:9 -> 952x536', ...);
test('cropBox at zoom 2 centred is the middle half', ...);
// e2e
test('S14: upload rotated low-res photo, crop tight, change ratio and shape', async ({ page }) => {
  // upload fixture rotated-800x600.jpg (orientation 6) -> asset width 600 height 800
  // insert image, zoom to 3 -> blur warning visible "May look blurry"
  // ratio 1:1 then shape oval -> frame h equals w; border-radius 50%
});
test('S17: text tone switches with darkening and contrast estimate passes at each setting', ...);
test('switching page during zoom drag sends no op', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: image crop controls and background panel"`.

---

### Task 9: Icon search and smart-block editing

**Files:**
- Create: `apps/web/src/panels/IconPicker.tsx`, `BlockPanel.tsx`, `blockOps.ts`
- Test: `apps/web/src/panels/blockOps.test.ts`, `apps/web/e2e/icons.spec.ts` (S18), `apps/web/e2e/blocks.spec.ts` (S19)

**Interfaces:**
- Consumes: `/api/icons/search`, `getBlock(name).editor`, `.lists`, `.designs` (spec 02 Task 4).
- Produces: `addItemOp(block: BlockNode, listPath: string, afterId: string | null, design: Design): Operation` (new item from the list's item schema with empty strings, `value: 0`, `icon: 'tabler:circle'`, fresh id from `nextId`), `canAdd(block, listPath): boolean`, `canRemove(block, listPath): boolean`.
- `IconPicker` opens when an icon node or an icon field is clicked: a search box (debounced 200 ms) and a result grid. Choosing a result sends `set icon` (icon node) or `set data.<path>` (block field).
- `BlockPanel` (block or block item selected):
  - Fields from `editor`. Each list shows add, remove and up/down buttons (`blockItem`). Add is disabled at `max` with the tooltip "At most N items"; remove is disabled at `min`.
  - Design select (`set design`) and palette select (`set palette`).
  - Number fields commit on blur.

- [ ] **Step 1: Write the failing tests**

```ts
test('addItemOp creates an item with a fresh id after the given item', ...);
test('canAdd is false at the list max', ...);
// e2e
test('S18: every icon on a growth timeline exists; replacing one by search saves tabler:<name>', ...);
test('S19: add 5th and 6th steps, switch to cards, edit a chart value; 7th add is disabled and the server refuses it', async ({ page, request }) => {
  // UI part; then POST blockItem add directly -> 400 with message 'items: at most 6'
  // bar heights in the frame are proportional to the edited numbers
});
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: icon search and smart-block editing"`.

---

### Task 10: Page strip editing

**Files:**
- Modify: `apps/web/src/canvas/PageStrip.tsx`
- Test: `apps/web/e2e/pages.spec.ts`

**Interfaces:**
- Carousel only (single designs show one page without controls).
- Add: `addPage` after the current page, with an empty root (same root style as `newDesign`) and a copy of the current page's background; the server assigns no ids, so the client allocates them from `nextId`.
- Duplicate: `duplicatePage`. Delete: inline confirm, then `deletePage`; disabled for the last page. Drag to reorder: `movePage`. Add is disabled at 8 pages.

- [ ] **Step 1: Write the failing test**

```ts
test('add, duplicate, reorder and delete pages; 9th add disabled', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: page strip editing"`.

---

### Task 11: Live layout checks, badge and auto-fit

**Files:**
- Create: `packages/measure/src/dom/measurePage.ts`, `dom/index.ts`
- Create: `packages/checks/src/layout.ts`, `autofit.ts`, `index.ts`
- Create: `apps/web/src/checks/useLiveChecks.ts`, `CheckBadge.tsx`, `offscreenMeasure.ts`
- Test: `packages/checks/src/layout.test.ts`, `autofit.test.ts`, `apps/web/e2e/checks.spec.ts`

**Interfaces:**
- Produces:

```ts
// @vb/measure/dom — self-contained: no imports, no closures over module scope, so Playwright can run it with page.evaluate(measurePage, pageId)
function measurePage(pageId: string, doc?: Document): PageMeasurement;   // doc defaults to the global `document`
// @vb/checks
function runLayoutChecks(design: Design, pageId: string, m: PageMeasurement, brand: BrandKit): CheckItem[];
function checkOverflow(m): CheckItem[]; function checkMargins(m, brand): CheckItem[]; function checkTextSize(m, brand): CheckItem[];
function checkOverlap(m): CheckItem[]; function checkContrastEstimate(m, design, page): CheckItem[];
function autoFit(args: { design: Design; pageId: string; brand: BrandKit; measure: (d: Design) => Promise<PageMeasurement>; maxSteps?: number }):
  Promise<{ ops: Operation[]; result: 'fixed' | 'split-needed' | 'not-overflow' }>;
```

- `measurePage`: for every `[data-vb-id]` and `[data-vb-item]` inside `[data-vb-page="<pageId>"]`, it records a `MeasuredNode` (spec 01 Task 4):
  - `box` relative to the page element.
  - `kind` from the attributes (text = has runs-rendered text and no element children other than inline spans/br).
  - `clipped` = `max(0, scrollWidth − clientWidth)`, `max(0, scrollHeight − clientHeight)` for elements whose computed `overflow` is not `visible`, or whose fixed height is smaller than their content.
  - `fontSizePx` = computed size of the element; `minFontSizePx` = the smallest computed size among text-bearing descendants.
  - `color` = computed colour as hex; `bgColor` = the first ancestor with an opaque `background-color`, or `null` when gradients or images are behind.
  - `textLength` = `innerText.length`; `decoration` from `data-role="decoration"`; `free` from computed `position: absolute` under the root.
  - It sets `fontsReady` from `document.fonts.status === 'loaded'`.
- Check rules (messages give exact pixels and part names, as the doc requires; the name falls back to `"<tag> n12"`):
  - **Overflow:** a box beyond the page → `error`, message `"<name> is <px>px past the <left|right|top|bottom> edge"`. Clipped content above 1px → `error`, message `"<name> text is cut off by <px>px"`.
  - **Margins:** non-decoration named or text nodes must sit inside `[64, 1016] × [64, 1286]`, else `error`, message `"<name> is <px>px past the <edge> margin"`. Exempt: full-bleed images (box touching two or more page edges) and background layers.
  - **Text size:** `minFontSizePx < 22` on any non-decoration text node → `error`, message `"<name> text is <px>px; minimum is 22px"`.
  - **Overlap:** leaf text nodes whose boxes intersect by more than 4px², neither containing the other → `error`, message `"<a> overlaps <b> by <w>×<h>px"`.
  - **Contrast (estimate):** text colour vs `bgColor`, or vs the page's resolved `$bg` when `bgColor` is null and there is no image layer. Below 4.5 → `error`, message `"<name> contrast is <r>:1; needs 4.5:1"`, with `estimated: true`. Over image layers the browser reports nothing (the server checks pixels in spec 06).
- `autoFit`: while overflow or clipping errors exist and steps < `maxSteps` (20):
  1. Pick the overflowing text node with the largest `textLength` (inside the overflowing container, or the page).
  2. Lower its `style.font-size` one `typeScale` step, then in 2px steps, never below 22.
  3. Re-measure.
  Return `fixed` when no overflow remains, `split-needed` when no text can shrink further, and `not-overflow` when there was nothing to fix. The ops are `set style.font-size` per changed node (one batch).
- Browser:
  - `useLiveChecks` runs after every canvas redraw (committed or preview) and calls `measurePage(pageId, iframe.contentDocument)` from the parent page (the iframe runs no scripts). Computed styles are read through `doc.defaultView.getComputedStyle`, never the parent's `getComputedStyle`.
  - It marks `performance.mark('vb:redraw-start')` before the redraw and `performance.measure('vb:edit-to-checks', 'vb:redraw-start')` after the checks; the last duration is kept in the store for the Debug panel.
  - `CheckBadge`: green "All checks pass", or red with the first error's message; an Auto-fit button when the first error is overflow; "Contrast is estimated over photos" in small text when an image layer exists.
  - `offscreenMeasure` gives `autoFit` a hidden 1080×1350 iframe for re-measuring. A `split-needed` result shows "This page has too much content. Split it into two pages?" (the split itself comes in spec 06 Task 8; until then the button is disabled).

- [ ] **Step 1: Write the failing tests** (unit tests use hand-built `PageMeasurement` objects)

```ts
test('caption 46px below the bottom margin -> "Caption is 46px past the bottom margin"', ...);
test('full-bleed photo is exempt from margins', ...);
test('18px body -> "Body text is 18px; minimum is 22px"', ...);
test('two overlapping titles -> overlap error naming both', ...);
test('#777777 on #FFFFFF -> contrast 4.48:1 error, estimated true', ...);
test('autoFit shrinks the longest text first and stops at 22px with split-needed', async () => { /* fake measure function */ });
// e2e
test('measurePage in the browser reports the sample design with fontsReady true', ...);
test('edit to redraw with checks under 300 ms', ...);          // read the stored vb:edit-to-checks duration
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: measurePage, layout checks, live badge and auto-fit"`.

---

### Task 12: Debug JSON panel

**Files:**
- Create: `apps/web/src/debug/DebugPanel.tsx`, `JsonTab.tsx`, `parseJsonWithLine.ts`
- Test: `apps/web/src/debug/parseJsonWithLine.test.ts`, `apps/web/e2e/debug-json.spec.ts` (S22)

**Interfaces:**
- Produces: `parseJsonWithLine(text: string): { ok: true; value: unknown } | { ok: false; message: string }`, with messages like `"Line 4: Unexpected token }"`.
- A collapsible Debug panel under the chat panel. Spec 04 adds run tabs to it. Tabs:
  - **Selected node:** editable JSON, Apply → `replace { id, node }`.
  - **Page:** editable JSON of the page, Apply → `replace` of the root plus `setBackground` in one batch.
  - **HTML:** read-only `renderPage` output.
  - **Last operation:** the latest ops log entry.
  - **Timing:** the last `vb:edit-to-checks` duration.
- Invalid JSON shows the parse message and sends nothing. A 400 from the server shows the first issue (for example `"style.filter: property not allowed"`). The design stays unchanged.

- [ ] **Step 1: Write the failing tests**

```ts
test('parseJsonWithLine reports the line number', ...);
test('S22: valid change applies; invalid JSON rejected with message; unknown style rejected by server; design unchanged', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: debug JSON panel"`.

---

### Task 13: Scenario checks for this step

**Files:**
- Create: `apps/web/e2e/scenarios-step3.spec.ts` (S10, S11 hand-edit part, S12), fixtures `apps/web/e2e/fixtures/{titles,free-move}.json`
- Test: the file itself

**Interfaces:** uses everything above. S13, S14, S17, S18, S19 and S22 were written in their tasks; this file adds the rest and a `test.describe('step 3 scenarios')` index that imports nothing new.

- [ ] **Step 1: Write the tests**

```ts
test('S10: doubling every title overflows; badge red; Auto-fit makes it green or offers split', ...);
test('S11 (hand part): rewrite a title inline -> runs locked in design.json', ...);
test('S12: free-move the key, reload, still there; spacer keeps layout; Back to layout restores the original order', ...);
```

- [ ] **Step 2: Run all step-3 e2e tests**

Run: `npx playwright test apps/web/e2e`
Expected: PASS for S10, S11 (hand part), S12, S13, S14, S17, S18, S19, S22.

- [ ] **Step 3: Commit** — `git add visual-builder/apps/web && git commit -m "visual-builder: step 3 scenario tests" -- visual-builder/`

---

## Done when

Every control in the doc's Canvas editing list works by hand; S10–S14, S17–S19 and S22 pass in Playwright; the live badge updates in under 300 ms per page on the sample design.
