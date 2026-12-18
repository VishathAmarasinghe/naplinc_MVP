# Spec 02: Renderer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One pure `renderPage(design, pageId, ctx)` that turns design JSON into a full HTML document for every node type, the ten smart blocks, icons and background layers, and a canvas that shows it with page strip, undo and redo.

**Architecture:** `@vb/blocks` holds a registry of block definitions (schema, limits, editor fields, render function). `@vb/renderer` turns nodes into HTML strings and wraps a page in a document shell with fonts, tokens and backgrounds. The browser and the server call the same functions; only `RenderCtx` differs (URLs and mode).

**Tech Stack:** TypeScript, Zod, `@tabler/icons` (SVG source), `@fontsource/outfit`, `@fontsource/jetbrains-mono`, React for the canvas view.

**Spec:** `docs/architecture.md` (Rendering, checks and export; Brand kit and type scale; Images, icons and backgrounds; Smart blocks; Build decisions 3, 13, 14). Global constraints: `specs/README.md`. Types from spec 01.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- Render functions are **pure and deterministic**: the same input gives a byte-identical string. No `Date`, no randomness, no global state.
- Every rendered node carries `data-vb-id="<id>"`; named nodes also carry `data-name`, roles `data-role`; block items carry `data-vb-item="<itemId>"`; the page wrapper carries `data-vb-page="<pageId>"`; background layers `data-vb-bg="<index>"`. These attributes are the contract for selection (spec 03) and measuring (spec 03 Task 11).
- All text is HTML-escaped; attribute values are escaped; token refs `$name` become `var(--name)`.
- The document shell resets margins: `*{box-sizing:border-box;margin:0;padding:0}`. Defaults: body font = brand body family at `typeScale.body` px with `lineHeight.body`; `h1,h2,h3` use the heading family and `lineHeight.heading`; colour `var(--ink)`. The design prompt (spec 05) states these defaults.

## Review Focus

1. **Text with `<`, `&` or quotes in runs, names or block data.** Expect it shown literally, never parsed as markup. Test in Task 2.
2. **An icon name that is not in the set** (old design, deleted icon). Expect a visible dashed placeholder and no crash. Test in Task 8.
3. **An image node whose asset is missing from the project.** Expect a `$panel` coloured frame with the text "Missing image", and no exception. Test in Task 3.
4. **A block whose data fails its schema** (hand-edited JSON). Expect the block to render an error box naming the first issue, while the rest of the page still renders. Test in Task 4.
5. **Fonts not yet loaded when the canvas first paints.** Expect the canvas to wait for `document.fonts.ready` before showing the page (no flash of fallback fonts in thumbnails). Test in Task 10.

---

### Task 1: Render context, tokens and the document shell

**Files:**
- Create: `packages/renderer/src/context.ts`, `css.ts`, `escape.ts`, `shell.ts`, `index.ts`
- Test: `packages/renderer/src/css.test.ts`, `shell.test.ts`

**Interfaces:**
- Consumes: `BrandKit`, `Design`, `Hex`, `CANVAS` (spec 01 Task 2).
- Produces:

```ts
type RenderMode = 'canvas' | 'export' | 'thumbnail' | 'baseline';
type RenderCtx = {
  brand: BrandKit;
  icon: (name: string) => string | undefined;                 // SVG markup for 'tabler:<name>'
  assetUrl: (assetId: string) => string;                      // preview file URL
  assets: Record<string, { width: number; height: number; brightness: number }>;
  filesBaseUrl: string;                                       // '/files' in the browser, 'http://vb.local/files' on the server
  mode: RenderMode;
};
function resolveValue(value: string): string;                 // '$accent' -> 'var(--accent)' everywhere in the string
function styleToCss(style: Record<string, string> | undefined, extra?: Record<string, string>): string;
function escapeHtml(s: string): string; function escapeAttr(s: string): string;
function tokensCss(tokens: Record<string, Hex>): string;      // '--bg:#14122B;--ink:#FFFFFF;...' sorted by name
function fontFaceCss(brand: BrandKit, filesBaseUrl: string): string;
function renderShell(args: { ctx: RenderCtx; tokens: Record<string, Hex>; pageId: string; toneVars: string; backgroundHtml: string; bodyHtml: string }): string;
```

- Font files follow fontsource naming: `${filesBaseUrl}/fonts/<slug>/<slug>-latin-<weight>-normal.woff2`, `slug` = family lowercased with spaces as `-`. One `@font-face` per family and weight, `font-display: block`.
- `renderShell` returns `<!doctype html><html><head><meta charset="utf-8"><style>…</style></head><body><div data-vb-page="…" style="position:relative;width:1080px;height:1350px;overflow:hidden;…tokens…;…toneVars…">{backgroundHtml}{bodyHtml}</div></body></html>`.

- [ ] **Step 1: Write the failing tests**

```ts
expect(resolveValue('1px solid $accent')).toBe('1px solid var(--accent)');
expect(resolveValue('linear-gradient(155deg, $bg, $bg-dark)')).toBe('linear-gradient(155deg, var(--bg), var(--bg-dark))');
expect(resolveValue('#FFC94A')).toBe('#FFC94A');
expect(styleToCss({ 'font-size': '96px', color: '$ink' })).toBe('font-size:96px;color:var(--ink)');
expect(escapeHtml('<b> & "x"')).toBe('&lt;b&gt; &amp; &quot;x&quot;');
test('fontFaceCss emits one face per family-weight with fontsource file names', ...); // contains '/files/fonts/outfit/outfit-latin-700-normal.woff2'
test('renderShell is deterministic and sets 1080x1350 page box', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run packages/renderer`

- [ ] **Step 5: Commit**

```bash
git checkout -b vb/02-renderer
git add visual-builder/packages/renderer && git commit -m "visual-builder: render context, css helpers and document shell" -- visual-builder/
```

---

### Task 2: Element nodes, runs, spacers and free nodes

**Files:**
- Create: `packages/renderer/src/nodes/element.ts`, `runs.ts`, `spacer.ts`, `nodes/index.ts` (`renderNode` dispatcher)
- Test: `packages/renderer/src/nodes/element.test.ts`, `runs.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `renderNode(node: Node, env: NodeEnv): string`, `type NodeEnv = { ctx: RenderCtx; tokens: Record<string, Hex>; isRoot: boolean }`, `renderRuns(runs: Run[]): string`.
- Rules:
  - Element: `<tag data-vb-id data-name? data-role? style>` plus `attrs` (SVG attributes only on SVG tags). `move` appends `translate(xpx, ypx)` to any existing `transform`.
  - Root node: forced `position:absolute;left:0;top:0;width:1080px;height:1350px` before its own style.
  - Free node (`position` set): `position:absolute;left;top;width;height?;z-index`, rendered where it sits in the tree (ops put free nodes at the root, so coordinates are page coordinates).
  - Runs: plain text escaped, `\n` → `<br>`. `mark: 'accent'` → `<span data-mark="accent" style="color:var(--accent)">`. `mark: 'primary'` → `<span data-mark="primary" style="background:var(--accent);color:var(--on-accent);padding:0 0.15em;box-decoration-break:clone;-webkit-box-decoration-break:clone">`. `bold` → `font-weight:700`, `italic` → `font-style:italic`, `color` → `color:<resolved>`. A run with several props is one span.
  - SVG `<text>`: runs rendered as plain escaped text (marks ignored, by Build decision 11).
  - Spacer: `<div data-vb-id data-vb-spacer style="width:wpx;height:hpx;flex:none"></div>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('headline with accent run', () => {
  expect(renderNode(h1, env)).toBe('<h1 data-vb-id="n2" data-name="Headline" data-role="title"><span>One key opens</span><span data-mark="accent" style="color:var(--accent)">all your doors</span></h1>');
}); // exact form fixed here; plain runs are wrapped in <span> so editing (spec 03) can map DOM back to runs; an empty style emits no style attribute
test('runs escape markup and turn \\n into <br>', ...);
test('move combines with existing transform', () => { /* style transform 'rotate(2deg)', move {x:-40,y:0} -> 'transform:rotate(2deg) translate(-40px, 0px)' */ });
test('free node renders absolute with page coordinates and z-index', ...);
test('svg rect keeps geometry attrs and data-vb-id', ...);
test('spacer renders fixed box', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

- [ ] **Step 5: Commit** — `git add visual-builder/packages/renderer && git commit -m "visual-builder: render element nodes, runs, spacers and free nodes" -- visual-builder/`

---

### Task 3: Image nodes: crop, shapes, filters, tint, fade, blur warning

**Files:**
- Create: `packages/renderer/src/nodes/image.ts`, `crop.ts`
- Test: `packages/renderer/src/nodes/crop.test.ts`, `image.test.ts`

**Interfaces:**
- Produces:

```ts
type Crop = { imgW: number; imgH: number; left: number; top: number; sourcePxAcross: number };
function computeCrop(natural: { w: number; h: number }, frame: { w: number; h: number }, focus: { x: number; y: number }, zoom: number, flip?: boolean): Crop;
function blurWarning(crop: Crop, frameW: number): string | null;   // 'May look blurry: only 720px for a 1080px frame'
function shapeCss(shape: ImageNode['frame']['shape'], frame: { w: number; h: number }, brand: BrandKit): string;
```

- Crop algorithm: `scale = max(fw / w, fh / h) * zoom`; `imgW = w * scale`, `imgH = h * scale`; `fx = flip ? 1 - focus.x : focus.x`; `left = clamp(fw / 2 - fx * imgW, fw - imgW, 0)`; `top = clamp(fh / 2 - focus.y * imgH, fh - imgH, 0)`; `sourcePxAcross = fw / scale`. `natural` is the asset's original size (from `ctx.assets`). Values are rounded to 2 decimals.
- Shapes: `rect` 0, `rounded` `brand.radius.medium`px, `oval` `50%`, `arch` `${fw/2}px ${fw/2}px 0 0`.
- HTML: frame `<div data-vb-id data-name style="position:relative;overflow:hidden;width;height;border-radius;flex:none">` containing `<img src alt="" draggable="false" style="position:absolute;left;top;width;height;max-width:none;filter:brightness(b%) contrast(c%) saturate(s%);transform:scaleX(-1)?">`, then a tint div (`position:absolute;inset:0;background:<color>;opacity:<o>`) and a fade div (`background:linear-gradient(to bottom, transparent <start>%, <to> <end>%)`). The `filter` is omitted when all three are 100.

- [ ] **Step 1: Write the failing tests**

```ts
const nat = { w: 2000, h: 1000 }, frame = { w: 1000, h: 1000 };
expect(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 1)).toEqual({ imgW: 2000, imgH: 1000, left: -500, top: 0, sourcePxAcross: 1000 });
expect(computeCrop(nat, frame, { x: 0, y: 0.5 }, 1).left).toBe(0);
expect(computeCrop(nat, frame, { x: 1, y: 0.5 }, 1).left).toBe(-1000);
expect(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 2)).toEqual({ imgW: 4000, imgH: 2000, left: -1500, top: -500, sourcePxAcross: 500 });
expect(blurWarning(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 2), 1000)).toBe('May look blurry: only 500px for a 1000px frame');
expect(blurWarning(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 1), 1000)).toBeNull();
test('flip mirrors focus', () => expect(computeCrop(nat, frame, { x: 0.25, y: 0.5 }, 1, true).left).toBe(computeCrop(nat, frame, { x: 0.75, y: 0.5 }, 1).left));
test('arch shape css', () => expect(shapeCss('arch', { w: 952, h: 500 }, brand)).toBe('border-radius:476px 476px 0 0'));
test('missing asset renders "Missing image" frame without throwing', ...);
test('filters 100/100/100 emit no filter property', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

- [ ] **Step 5: Commit** — `git commit -m "visual-builder: image node crop, shapes, filters and blur warning" -- visual-builder/` (after `git add visual-builder/packages/renderer`)

---

### Task 4: Block registry and the four stat blocks

**Files:**
- Create: `packages/blocks/src/types.ts`, `registry.ts`, `palettes.ts`, `common.ts`, `blocks/bigStat.ts`, `dotGrid.ts`, `ring.ts`, `compare.ts`, `index.ts`
- Create: `packages/renderer/src/nodes/block.ts` (calls the registry; renders the error box)
- Modify: `apps/server/src/app.ts` (pass `validateBlockData` as `validateBlock`)
- Test: `packages/blocks/src/blocks/stats.test.ts`, `registry.test.ts`

**Interfaces:**
- Consumes: `BlockName`, `BLOCK_NAMES`, `BrandKit`, `Hex` (spec 01).
- Produces:

```ts
type FieldSpec = { path: string; label: string; kind: 'text' | 'number' | 'percent' | 'icon' | 'boolean'; list?: string };
type BlockEnv = { blockId: string; tokens: Record<string, Hex>; brand: BrandKit; icon: (name: string) => string | undefined; palette: string[] };
type BlockDef<T> = {
  name: BlockName; designs: readonly [string, ...string[]]; description: string;   // one paragraph for the agent
  schema: z.ZodType<T>; lists: Record<string, { min: number; max: number; item: z.ZodTypeAny }>;
  editor: FieldSpec[]; sample: T;                                                    // sample used by tests and the canvas "add block" menu
  render(data: T, design: string, env: BlockEnv): string;
};
function getBlock(name: BlockName): BlockDef<unknown>;
function validateBlockData(name: BlockName, data: unknown): string | null;         // first issue as 'path: message'
function blockDescriptionsForPrompt(): string;
const PALETTES: Record<'brand' | 'warm' | 'cool' | 'mono', string[]>;
```

- Palettes: `brand: ['$accent', '$accent2', '$accent-light', '$accent-dark']`, `warm: ['#FF8A3D', '#FFC94A', '#E4572E', '#F2A65A']`, `cool: ['#5B4BDB', '#3FA7D6', '#1F8A70', '#7C6FF0']`, `mono: ['$ink', '$ink-muted']`. Default `brand`.
- Every array item in block data has `id: string`. Block renders lay out at 100% of the container width with flex or grid, never fixed page coordinates, and use `typeScale` sizes from `env.brand`.
- Data and limits:
  - `bigStat` (`iconLeft`, `plain`): `{ value: string ≤ 8, label: string ≤ 80, icon: string | null }`
  - `dotGrid` (`grid100`): `{ percent: int 0–100, label: string ≤ 80 | null }`; renders exactly 100 dots, the first `percent` filled with palette[0]
  - `ring` (`donut`): `{ percent: 0–100, label: string ≤ 60 | null }`; SVG circle r=180, `stroke-dasharray` = `(percent / 100 × 2πr).toFixed(2)` followed by the circumference
  - `compare` (`bars`): `{ items: 2–6 { id, label ≤ 30, value ≥ 0 }, unit: string ≤ 6 }`; bar width = value / max × 100%

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['bigStat','dotGrid','ring','compare'])('%s sample validates and renders every item id', ...);
expect(validateBlockData('bigStat', { value: '123456789', label: 'x', icon: null })).toMatch(/^value: /);
expect(validateBlockData('compare', { items: [one], unit: '%' })).toMatch(/^items: /);
test('dotGrid renders 100 dots with 38 filled', () => { /* count data-dot="1" === 38 */ });
test('ring dasharray for 25%', () => expect(html).toContain('stroke-dasharray="282.74 1130.97"'));
test('compare widths are proportional', () => { /* values 50, 100 -> width:50% and width:100% */ });
test('renderer shows an error box for invalid block data and keeps rendering siblings', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run packages/blocks packages/renderer`

- [ ] **Step 5: Commit** — `git add visual-builder/packages/blocks visual-builder/packages/renderer visual-builder/apps/server && git commit -m "visual-builder: block registry and stat blocks" -- visual-builder/`

---

### Task 5: Blocks: barChart, timeline, numberedList

**Files:**
- Create: `packages/blocks/src/blocks/barChart.ts`, `timeline.ts`, `numberedList.ts`
- Test: `packages/blocks/src/blocks/sequence.test.ts`

**Interfaces:** each exports a `BlockDef` registered in `registry.ts`.
- `barChart` (`vertical`, `horizontal`): `{ items: 2–8 { id, label ≤ 20, value ≥ 0 }, unit: string ≤ 6, caption: string ≤ 120 | null }`; bar length = value / max × 100% of the plot area; value labels show `value + unit`.
- `timeline` (`circles`, `cards`): `{ items: 2–6 { id, title ≤ 24, text ≤ 60, icon: string } }`. `circles`: a vertical line with numbered circles holding icons, items alternate left and right. `cards`: stacked cards with an icon at the left.
- `numberedList` (`cards`): `{ items: 2–5 { id, title ≤ 40, text ≤ 100 } }`; numbers `01`, `02` …

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['barChart','timeline','numberedList'])('%s sample validates and renders each item once with data-vb-item', ...);
test('timeline rejects a 7th item: "items: at most 6"', ...);
test('timeline title over 24 chars fails with path items.0.title', ...);
test('timeline circles alternate sides', () => { /* item 0 has data-side="left", item 1 "right" */ });
test('barChart vertical heights proportional', ...);
test('numberedList numbers are zero-padded', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: bar chart, timeline and numbered list blocks"`.

---

### Task 6: Blocks: beforeAfter, tree, twoColumnBrief

**Files:**
- Create: `packages/blocks/src/blocks/beforeAfter.ts`, `tree.ts`, `twoColumnBrief.ts`
- Test: `packages/blocks/src/blocks/structure.test.ts`

**Interfaces:**
- `beforeAfter` (`twoPanels`): `{ before: { title ≤ 30, points: 1–3 { id, text ≤ 60 } }, after: { same } }`; lists `before.points`, `after.points`.
- `tree` (`orgChart`): `{ root: TreeItem }`, `TreeItem = { id, label ≤ 24, dashed: boolean, children: TreeItem[] }`; at most 3 levels and 5 leaves (refine with messages `tree: at most 3 levels`, `tree: at most 5 leaves`). Connectors drawn with SVG lines computed from the item count per level (equal columns); dashed connectors for `dashed` children.
- `twoColumnBrief` (`panelRight`): `{ points: exactly 3 { id, icon, title, text }, panel: { title, items: 1–4 { id, text } }, takeaway: { icon, title, text } }`; every text field at most 12 words (refine `<path>: at most 12 words`).

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['beforeAfter','tree','twoColumnBrief'])('%s sample validates and renders all ids', ...);
test('tree with 4 levels fails "tree: at most 3 levels"', ...);
test('tree with 6 leaves fails "tree: at most 5 leaves"', ...);
test('twoColumnBrief point title with 13 words fails', ...);
test('beforeAfter 4 points fails on before.points', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: before/after, tree and two-column brief blocks"`.

---

### Task 7: Background layers and page text tone

**Files:**
- Create: `packages/renderer/src/background.ts`, `tone.ts`
- Test: `packages/renderer/src/background.test.ts`, `tone.test.ts`

**Interfaces:**
- Produces: `renderBackground(layers: BackgroundLayer[], env: NodeEnv): string`; `estimateBrightness(layers, assets, tokens): number` (0–1); `pageTextTone(page: Page, assets, tokens): 'light' | 'dark' | null`; `toneVars(tone, brand): string` (sets `--ink` and `--ink-muted` from `textTones(brand)`; empty string for `null`).
- Layers are absolutely positioned `inset:0` divs in order:
  - `solid`: `background:<color>`
  - `gradient`: `background:linear-gradient(<angle>deg, <from>, <to>)`
  - `dots`: `background-image:radial-gradient(circle, <color> 0 3px, transparent 3.5px);background-size:<gap>px <gap>px;opacity:<opacity>`
  - `image`: `background:url(<assetUrl>) center/cover no-repeat;background-position:<x*100>% <y*100>%`
  - `overlay`: `background:<color>;opacity:<opacity>`
- Brightness: walk layers bottom to top; `solid` → luminance of its colour; `gradient` → mean of the two; `dots` ignored; `image` → `asset.brightness`; `overlay` → `b = b × (1 − o) + lum(color) × o`. Token colours resolve through `tokens`.
- `pageTextTone`: `page.textTone` `light` or `dark` wins; `auto` returns `null` when there is no image layer (theme contrast is already validated), else `'light'` when brightness < 0.5, otherwise `'dark'`. Here `light` means light text.

- [ ] **Step 1: Write the failing tests**

```ts
test('image 0.8 + black overlay 0.55 -> light text', () => { /* brightness 0.36 */ });
test('image 0.8 without overlay -> dark text', ...);
test('no image layer -> null', ...);
test('explicit page.textTone dark wins over auto', ...);
test('dots layer css', () => expect(renderBackground([dots], env)).toContain('background-size:54px 54px'));
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: background layers and readable text tone"`.

---

### Task 8: Icons and asset sync

**Files:**
- Create: `packages/assets/src/icons.ts`, `index.ts`; `scripts/sync-assets.ts` (root script `sync-assets`)
- Create: `packages/renderer/src/nodes/icon.ts`
- Create: `apps/server/src/routes/icons.ts`
- Test: `packages/assets/src/icons.test.ts` (fixture dir `packages/assets/fixtures/icons/` with 6 SVGs and `keywords.json`), `packages/renderer/src/nodes/icon.test.ts`

**Interfaces:**
- Produces:

```ts
type IconHit = { name: `tabler:${string}`; score: number };
interface IconIndex { search(query: string, limit?: number): IconHit[]; get(name: string): string | undefined; has(name: string): boolean }
function createIconIndex(dir: string): Promise<IconIndex>;   // reads <dir>/*.svg and <dir>/keywords.json ({ [iconName]: string[] })
```

- Search: lowercase, split on non-letters, drop stopwords. Per token: exact icon name 100, name contains the token 30, exact keyword 20, keyword prefix 10. Sum, sort by score then name, return top `limit` (default 12). An empty query returns `[]`.
- SVGs are loaded once; `width`, `height` and `class` attributes are stripped; `stroke="currentColor"` is kept.
- `sync-assets` copies Tabler outline SVGs into `workspace/icons/tabler/` and writes `keywords.json` from the package's tag metadata (check which metadata file the installed `@tabler/icons` version ships), and copies `outfit` weights 400/500/600/700 and `jetbrains-mono` 400/700 latin woff2 files from fontsource into `workspace/fonts/<slug>/`. It is idempotent.
- Icon node HTML: `<span data-vb-id data-name style="display:inline-flex;width:<size>px;height:<size>px;color:<resolved>;flex:none">` + the SVG with `width="100%" height="100%"`. Missing icon → `<span data-vb-id data-vb-missing-icon="<name>" style="…;border:2px dashed currentColor;border-radius:8px">`.
- Server: `GET /api/icons/search?q=&limit=` → `IconHit[]`; `GET /api/icons/svg?names=tabler:a,tabler:b` → `Record<string, string>` (unknown names omitted). The server creates the index once at start from `workspace/icons/tabler`.

- [ ] **Step 1: Write the failing tests**

```ts
test('search "growth" ranks trending-up first (keyword match)', ...);
test('search "key" ranks icon named key above keyword-only matches', ...);
test('empty query returns []', ...);
test('get strips width and height', ...);
test('icon node renders inline svg with size and colour var', ...);
test('missing icon renders dashed placeholder', ...);
```

- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS). Then run `npm run sync-assets` and check `workspace/icons/tabler/keywords.json` exists and has more than 1000 entries.

- [ ] **Step 5: Commit** — `git add visual-builder/packages/assets visual-builder/packages/renderer visual-builder/apps/server visual-builder/scripts && git commit -m "visual-builder: icon index, icon nodes and asset sync" -- visual-builder/` (synced files stay git-ignored)

---

### Task 9: `renderPage` assembly

**Files:**
- Create: `packages/renderer/src/renderPage.ts`; export from `index.ts`
- Test: `packages/renderer/src/renderPage.test.ts`

**Interfaces:**
- Produces: `renderPage(design: Design, pageId: string, ctx: RenderCtx): string` (throws `RenderError('unknown page p9')`), `renderAllPages(design, ctx): { pageId: string; html: string }[]`, `collectIconNames(design): string[]` (icons used by nodes and blocks, for the browser to prefetch), `collectAssetIds(design): string[]`.

- [ ] **Step 1: Write the failing tests**

```ts
test('sample design page p1 contains page wrapper, tokens, font faces and every node id', ...);
test('deterministic: two calls give identical strings', ...);
test('unknown page throws', ...);
test('page with image background and auto tone overrides --ink', ...);
test('collectIconNames includes block item icons', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: renderPage assembly"`.

---

### Task 10: Canvas view, page strip display, undo and redo

**Files:**
- Create: `apps/web/src/canvas/CanvasView.tsx`, `useRenderCtx.ts`, `PageStrip.tsx`, `Toolbar.tsx`, `frame.ts`
- Modify: `apps/web/src/layout/CanvasPanel.tsx`
- Test: `apps/web/e2e/canvas.spec.ts`, fixture `apps/web/e2e/fixtures/sample-design.json` (copy of the schema fixture)

**Interfaces:**
- Consumes: `renderPage`, `collectIconNames` (Task 9), `useProject` (spec 01 Task 7), `/api/icons/svg`.
- Produces:
  - `useRenderCtx(): RenderCtx | null` builds the browser context: brand from the store, icons from a cache filled by `/api/icons/svg` for `collectIconNames(design)`, `assetUrl = id => '/files/projects/<projectId>/assets/' + assets[id].preview`, `filesBaseUrl '/files'`, `mode 'canvas'`.
  - `<CanvasView pageId>` renders `<iframe sandbox="allow-same-origin" srcDoc={html}>` sized 1080×1350 inside a wrapper scaled by `transform: scale(containerWidth / 1080)`. The CSP from the global constraints goes in a `<meta http-equiv="Content-Security-Policy">` that `frame.ts` injects into the shell head.
  - The iframe is hidden (`visibility:hidden`) until `contentDocument.fonts.ready` resolves and all `<img>` have loaded; `CanvasView` exposes `onFrameReady(doc: Document)` for spec 03.
  - `PageStrip` shows a thumbnail per page (`mode 'thumbnail'`, scale 0.12) and switches `currentPageId` on click (editing in spec 03 Task 10).
  - `Toolbar` with Undo and Redo buttons calling the store; disabled when `meta.undo` / `meta.redo` are empty.

- [ ] **Step 1: Write the failing test**

```ts
test('canvas shows the sample design and undo restores a change', async ({ page, request }) => {
  // POST /api/projects with the fixture design; open the app; select project
  // frame locator: text "all your doors" visible
  // POST an op setting n2 runs to "Changed"; reload store; expect "Changed"
  // click Undo; expect "all your doors" again
});
test('page strip switches pages', ...);
```

- [ ] **Step 2–4:** Run `npx playwright test apps/web/e2e/canvas.spec.ts` (FAIL), implement, run (PASS); `npm run typecheck`.

- [ ] **Step 5: Commit** — `git add visual-builder/apps/web && git commit -m "visual-builder: canvas view with page strip, undo and redo" -- visual-builder/`

---

## Done when

The sample design shows on the canvas with fonts, icons, images (seeded asset), every block and every background layer; pages switch; undo and redo work; `npm test`, `npm run typecheck` and the canvas e2e test pass.
