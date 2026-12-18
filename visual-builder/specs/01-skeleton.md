# Spec 01: Skeleton

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A runnable monorepo with every shared schema, the operations engine, file storage with versions and undo, a Hono server that applies operation batches, and the two-panel web shell.

**Architecture:** npm workspaces under `visual-builder/`. `@vb/schema` holds every Zod schema and constant; `@vb/ops` applies id-based operations purely; `@vb/store` writes project folders and owns the single "apply a batch" service; `apps/server` exposes it over HTTP; `apps/web` is a Vite React shell that talks only to the server.

**Tech Stack:** Node 22, TypeScript strict, Zod 3, Hono + `@hono/node-server`, Vite + React 19, Tailwind CSS 4 + shadcn/ui (Base UI, `nova` preset, Lucide icons), sonner for toasts, zustand, Vitest, `@playwright/test`, `tsx`, `concurrently`.

**Spec:** `docs/architecture.md` (sections: Files on disk, Core types, Operations and local server API, Build decisions). Global constraints: `specs/README.md`.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- Design schema additions to the doc's Core types (decided here, used by every later spec): `Design.nextId: number` (next free numeric id suffix, never decreases), `Design.lockedTokens: string[]` (tokens hand-edited by the user), `Page.textTone?: 'auto' | 'light' | 'dark'` (default `auto`).
- Ids: nodes `n<k>`, pages `p<k>`, block items `i<k>`, spacers use node ids. All take `k` from `Design.nextId`.
- The allow-list data (tags, attributes, CSS properties, value rules) lives in `packages/schema/src/allowlist.ts` so Zod can enforce it on node styles; `@vb/converter` imports it from there. This moves the doc's "one allow-list file in packages/converter" into `schema`; there is still exactly one file.
- `@vb/store` may depend on `@vb/ops` (it owns the apply-a-batch service). Update `specs/README.md`'s dependency rule if it says otherwise.

## Review Focus

1. **Stale base version from two tabs.** Expect a 409 with the latest design, never a silent overwrite. Test in Task 6.
2. **Ops on a node deleted earlier in the same batch.** Expect `skipped: missing` for agent batches, a 400 for user batches, and no partial write. Test in Task 3.
3. **A crash mid-write** (process killed between writing a version and updating `project.json`). Expect the next load to read a consistent head. Writes are temp-file-then-rename, `project.json` last. Test in Task 5.
4. **Path traversal through project ids or file paths** (`../../etc`). Expect a 400. Test in Task 5.
5. **Undo, then a new edit, then redo.** Expect redo to be empty and the discarded version to stay listed in history. Test in Task 5.

---

### Task 1: Monorepo scaffold and dependency rule

**Files:**
- Create: `package.json`, `.npmrc`, `.gitignore`, `.env.example`, `tsconfig.base.json`, `tsconfig.json`, `vitest.config.ts`, `README.md`
- Create: `packages/{schema,ops,store,blocks,renderer,converter,measure,checks,assets,library,agent}/package.json` and `src/index.ts` (empty `export {}`)
- Create: `apps/server/package.json`, `apps/web/package.json`
- Test: `scripts/dependency-rule.test.ts`

**Interfaces:**
- Produces: workspace packages resolvable as `@vb/<name>`; root scripts `dev`, `test`, `test:live`, `test:e2e`, `typecheck`, `scenarios`, `import-library`, `sync-assets` (later specs fill in the targets; until then they may print "not yet implemented" and exit 0).

- [ ] **Step 1: Write the failing test**

```ts
// scripts/dependency-rule.test.ts
const ALLOWED: Record<string, string[]> = {
  schema: [], ops: ['schema'], blocks: ['schema'], store: ['schema', 'ops'],
  renderer: ['schema', 'blocks'], converter: ['schema', 'blocks', 'renderer'],
  measure: ['schema'], checks: ['schema', 'renderer', 'blocks', 'measure'],
  assets: ['schema'], library: ['schema'],
  agent: ['schema', 'ops', 'store', 'blocks', 'renderer', 'converter', 'measure', 'checks', 'assets', 'library'],
};
test('packages import only what the dependency rule allows', () => {
  // for each packages/<p>/src/**/*.ts excluding *.test.ts: collect `from '@vb/x'` and `from '@vb/x/...'`
  // expect every x to be in ALLOWED[p]
});
test('measure/dom imports nothing', () => { /* packages/measure/src/dom/** has no import statements */ });
test('apps/web imports only schema, renderer, ops, blocks, measure/dom, checks', () => {});
```

- [ ] **Step 2: Run it**

Run: `npx vitest run scripts/dependency-rule.test.ts`
Expected: FAIL (no packages yet, or no files to scan; make the test fail if a package directory is missing).

- [ ] **Step 3: Create the scaffold**

- Root `package.json`: `"private": true`, `"type": "module"`, `"workspaces": ["apps/*", "packages/*"]`, `engines.node: ">=22"`.
- `.npmrc`: `save-exact=true`.
- `.gitignore`: `node_modules/`, `.env`, `test-results/`, `playwright-report/`, `.tmp-*/`, and `workspace/*` with exceptions `!workspace/brand.json`, `!workspace/models.json`, `!workspace/cliches.json`, `!workspace/library/`, `!workspace/scenarios/`.
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `target: "ES2022"`, `jsx: "react-jsx"`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `skipLibCheck`.
- `tsconfig.json`: extends base, `noEmit`, includes `apps/*/src`, `packages/*/src`, `scripts`.
- `vitest.config.ts`: `test.include: ['packages/**/*.test.ts', 'apps/**/src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts']`, `exclude: ['**/*.live.test.ts', '**/node_modules/**']`. A second config `vitest.live.config.ts` includes only `**/*.live.test.ts` for `npm run test:live`.
- Each package: `"name": "@vb/<name>"`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }`. `@vb/measure` exports `"./dom": "./src/dom/index.ts"` and `"./node": "./src/node/index.ts"` (no `"."`).
- Dev dependencies at root: `typescript`, `vitest`, `tsx`, `@types/node`, `concurrently`, `@playwright/test`.
- `README.md`: the commands from the global constraints and "see specs/README.md".

- [ ] **Step 4: Run tests and typecheck**

Run: `npm install && npx vitest run scripts/dependency-rule.test.ts && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git checkout -b vb/01-skeleton
git add visual-builder && git commit -m "visual-builder: monorepo scaffold and dependency rule test" -- visual-builder/
```

---

### Task 2: Schema core: constants, colours, allow-list, design, brand kit

**Files:**
- Create: `packages/schema/src/constants.ts`, `color.ts`, `allowlist.ts`, `design.ts`, `brand.ts`, `index.ts`
- Create: `packages/schema/fixtures/sample-design.json` (2-page carousel using every node type, every background layer type and a claim), `workspace/brand.json` (the doc's brand kit verbatim)
- Test: `packages/schema/src/color.test.ts`, `design.test.ts`, `brand.test.ts`, `allowlist.test.ts`

**Interfaces:**
- Produces (all exported from `@vb/schema`):
  - Constants: `CANVAS = { w: 1080, h: 1350 } as const`, `MARGIN = 64`, `MIN_BODY_PX = 22`, `MIN_CONTRAST = 4.5`, `MAX_PAGES = 8`, `MAX_ELEMENTS_PER_PAGE = 400`, `MAX_HTML_BYTES = 61440`, `MAX_NAME = 40`, `UPLOAD_MAX_BYTES = 15 * 1024 * 1024`, `PREVIEW_MAX_PX = 2160`, `ZOOM_RANGE = [1, 4]`, `FILTER_RANGE = [0, 200]`, `MAX_FIX_ROUNDS = 2`, `MODEL_RETRIES = 2`, `MODEL_TIMEOUT_MS = 60000`, `FETCH_TIMEOUT_MS = 10000`, `FETCH_MAX_BYTES = 2 * 1024 * 1024`, `COST_CAP_USD = { single: 1.0, carousel: 2.5 }`, `PIXEL_DIFF_MAX_PERCENT = 0.1`, `REVIEW_MIN_SCORE = 3`, `REVIEW_MIN_AVG = 3.5`, `BLOCK_NAMES` (the ten names from the doc), `NODE_ROLES` (doc's role list).
  - Colour: `type Hex`, `isHex(s)`, `hexToRgb`, `rgbToHex`, `mix(a: Hex, b: Hex, t: number): Hex` (t = share of b, rounded per channel with `Math.round`), `relativeLuminance(hex): number` (WCAG 2.x), `contrastRatio(a: Hex, b: Hex): number`.
  - Zod schemas and inferred types: `HexSchema`, `TokenRefSchema`, `ColorSchema`, `RunSchema`, `ElementNodeSchema`, `ImageNodeSchema`, `IconNodeSchema`, `BlockNodeSchema`, `SpacerNodeSchema`, `NodeSchema`, `BackgroundLayerSchema`, `PageSchema`, `ClaimSchema` (with `factIds`, `kind`, optional `reason`, as in the doc's Build decisions), `DesignSchema`; types `Run`, `ElementNode`, `ImageNode`, `IconNode`, `BlockNode`, `SpacerNode`, `Node`, `BackgroundLayer`, `Page`, `Claim`, `Design`, `BlockName`, `NodeRole`.
  - Allow-list: `ALLOW = { htmlTags, svgTags, svgPresentationAttrs, svgGeometryAttrs, dataAttrs, cssProps: Record<string, 'layout'|'text'|'surface'>, displayValues, positionValues }`, `isAllowedStyle(prop: string, value: string): { ok: true } | { ok: false; reason: string }`, `allowlistForPrompt(): string` (a compact markdown rendering used by the design prompt).
  - Brand: `BrandKitSchema`, `type BrandKit`, `loadBrand(json: unknown): BrandKit` (derives variants, validates contrast, throws `BrandError`), `themeTokens(brand, theme): Record<string, Hex>`, `textTones(brand): { onDark: { ink: Hex; 'ink-muted': Hex }; onLight: { ink: Hex; 'ink-muted': Hex } }`.
  - `newDesign(brand: BrandKit, format: 'single' | 'carousel'): Design` (one page, root `div` named "Page" with `padding: 64px`, `display: flex`, `flex-direction: column`, `gap: 32px`, background `[{type:'solid', color:'$bg'}]`, `version: 1`, `nextId` past the ids used).

- [ ] **Step 1: Write the failing tests**

```ts
// color.test.ts
expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
expect(mix('#FFC94A', '#000000', 0.25)).toBe('#BF9738');
expect(mix('#FFC94A', '#FFFFFF', 0.6)).toBe('#FFE9B7');

// design.test.ts
test('sample design parses', () => expect(DesignSchema.parse(sample)).toBeTruthy());
test('element with both runs and children is rejected', ...);
test('colour must be 6-digit hex or $token', () => { /* '#FFF' fails, 'red' fails, '$accent' ok */ });
test('carousel allows 1–8 pages, single exactly 1', ...);
test('style with a disallowed property fails', () => { /* { filter: 'blur(2px)' } -> issue mentions "filter" */ });
test('style value with url( or vw or javascript: fails', ...);
test('name longer than 40 chars fails', ...);
test('duplicate node ids fail with the id in the message', ...);
test('motion must be null', ...);

// brand.test.ts
test('doc brand kit loads and keeps explicit variants', () => { expect(themeTokens(b, 'night')['accent-light']).toBe('#FFE3A1'); });
test('missing -dark/-light variants are derived', () => { /* delete accent2-dark -> derived = mix(accent2, #000, 0.25) */ });
test('contrast failure names theme and pair', () => {
  // set light.ink-muted to '#BBBBBB' -> throws BrandError /light: ink-muted on bg is 1\.\d+:1, needs 4\.5:1/
});
test('textTones picks night ink for onDark and light ink for onLight', () => {
  expect(textTones(b).onDark.ink).toBe('#FFFFFF'); expect(textTones(b).onLight.ink).toBe('#17182B');
});

// allowlist.test.ts
test.each([['display','flex',true],['display','contents',false],['position','fixed',false],
  ['width','50vw',false],['color','var(--accent)',true],['color','$accent',true],['color','#FFF',false],
  ['color','transparent',true],['background-image','url(x.png)',false],['background-image','linear-gradient(90deg, $bg, #000000)',true],
  ['clip-path','circle(50%)',true],['clip-path','url(#c)',false],['filter','blur(1px)',false]])('%s: %s -> %s', ...);
```

- [ ] **Step 2: Run them**

Run: `npx vitest run packages/schema`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement**

- `ElementNodeSchema` uses `z.lazy` for `children`; `.superRefine` rejects runs together with children and checks each `style` entry with `isAllowedStyle`.
- `DesignSchema.superRefine` checks: id uniqueness across all pages (nodes, pages, block items found under `data`), page count by format, `claims[].nodeId` exist, `nextId` greater than every numeric id suffix in use.
- Values in `style` may hold tokens as `$name`; `var(--name)` is also accepted on input, and the converter normalises it to `$name` (spec 05).
- Colour values: `$token`, `#RRGGBB`, `transparent`, `currentColor`. Lengths: `px`, `%`, `em`, unitless line-height; `0` allowed.
- `loadBrand`: for each theme and each base token without a suffix, add `-dark` = `mix(v, '#000000', 0.25)` and `-light` = `mix(v, '#FFFFFF', 0.6)` when missing. Contrast pairs: `ink/bg`, `ink-muted/bg`, `on-accent/accent`, `ink/panel`, each ≥ `MIN_CONTRAST`. Token names must be identical across themes (else `BrandError` naming the missing token).
- `textTones`: the theme whose `bg` has luminance < 0.5 supplies `onDark`; the other supplies `onLight`. If both are on the same side, fall back to `onDark = { ink: '#FFFFFF', 'ink-muted': '#E6E6EE' }`, `onLight = { ink: '#111111', 'ink-muted': '#444444' }`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run packages/schema && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add visual-builder/packages/schema visual-builder/workspace/brand.json
git commit -m "visual-builder: schema core, allow-list and brand kit" -- visual-builder/
```

---

### Task 3: Operations engine

**Files:**
- Create: `packages/schema/src/ops.ts` (operation schemas), `packages/ops/src/apply.ts`, `tree.ts`, `paths.ts`, `locks.ts`, `inverse.ts`, `ids.ts`, `index.ts`
- Test: `packages/ops/src/apply.test.ts`, `locks.test.ts`, `inverse.test.ts`, `pages.test.ts`

**Interfaces:**
- Consumes: `DesignSchema`, `Node`, `Page`, `Run`, `BackgroundLayer`, `Claim`, `MAX_PAGES` from Task 2.
- Produces in `@vb/schema`: `OperationSchema` (discriminated union on `op`), `OpBatchSchema = { baseVersion: number; author: 'user' | 'agent'; ops: Operation[]; label?: string }`, `SkippedOp = { op: Operation; reason: 'locked' | 'missing' | 'invalid' | 'conflict'; message: string }`, `OpResult = { version: number; applied: Operation[]; skipped: SkippedOp[]; entryId: string | null }`, `OpsLogEntry = { id: string; version: number; baseVersion: number; author: 'user' | 'agent'; at: string; label?: string; ops: Operation[]; applied: Operation[]; skipped: SkippedOp[]; inverse: Operation[] }`.
- Operations (fields beyond the doc's table are marked *new*):
  - `set { id, path, value, expect? }`; `setRuns { id, runs, expect? }`; `insert { parentId, index? , afterId?: string | null, node }`; `delete { id }`; `move { id, parentId, afterId: string | null }`
  - `free { id, position: { x, y, w, h?, z }, spacer: { w, h } (new), inherited: Record<string,string> (new) }`; `attach { id }`; `replace { id, node }`
  - `setToken { name, value, expect?, deriveVariants?: boolean (new, default true) }`; `setTheme { theme, tokens }` (new); `lock { id, fields }`; `unlock { id, fields }`
  - `addPage { afterId: string | null, page }`; `duplicatePage { pageId }`; `deletePage { pageId }`; `movePage { pageId, afterId: string | null }`; `setBackground { pageId, layers }` (new); `setPage { pageId, role?, textTone? }` (new); `setFormat { kind: 'single' | 'carousel' }` (new)
  - `blockItem { id, path (default 'items'), action: 'add' | 'remove' | 'move', itemId?, item?, afterId?: string | null }`; `setClaims { claims }` (new; agent only)
- Produces in `@vb/ops`:
  - `apply(design: Design, ops: Operation[], opts: ApplyOptions): ApplyOutcome`
  - `type ApplyOptions = { author: 'user' | 'agent'; validateBlock?: (block: BlockName, data: unknown) => string | null }` (returns an error message or null)
  - `type ApplyOutcome = { design: Design; applied: Operation[]; skipped: SkippedOp[]; inverse: Operation[] }` (`design.version` is **not** changed; the store sets it)
  - `findNode(design, id): { node: Node; page: Page; parent: ElementNode | null; index: number } | null`, `walk(design, fn)`, `allocId(design, prefix: 'n' | 'p' | 'i'): string` (mutates `nextId` on a draft)
  - `touchedField(op): string | null` and `isLocked(node, field): boolean` (exported for the agent's prompt notes)

- [ ] **Step 1: Write the failing tests** (on `sample-design.json`)

```ts
// apply.test.ts
test('set style changes only that property', () => {
  const r = apply(d, [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }], { author: 'user' });
  expect(find(r.design, 'n2').style['font-size']).toBe('96px'); expect(r.skipped).toEqual([]);
});
test('set on a path not allowed for the node type is invalid', () => { /* path 'zoom' on an element -> skipped invalid */ });
test('user set auto-locks the path; user setRuns locks runs', ...);
test('setRuns resets that node\'s claim to unchecked', ...);
test('insert with afterId null puts the node first; duplicate id is invalid', ...);
test('insert raises nextId past inserted ids', ...);
test('delete removes subtree, its claims and spacers pointing into it', ...);
test('move into own subtree is invalid', ...);
test('op on a node deleted earlier in the same batch is skipped missing', ...);
test('free replaces node with spacer of the given size and moves it to the page root with home', () => {
  // after free: spacer {type:'spacer', forId:'n5', w, h} sits where n5 was; n5 is last child of root with position.home = { parentId, afterId }
  // inherited styles are added only where n5.style has no value
});
test('attach puts the node back at its spacer and removes the spacer and position', ...);
test('attach without a spacer uses home; without home is missing', ...);
test('setToken accent also updates accent-dark and accent-light unless deriveVariants false', () => {
  // value '#00AA88' -> accent-dark = mix('#00AA88','#000000',0.25), accent-light = mix('#00AA88','#FFFFFF',0.6)
});
test('setToken with an unknown token name is invalid', ...);
test('user setToken adds the name to lockedTokens', ...);
test('blockItem add beyond the block limit is invalid with the validator message', () => {
  // validateBlock returns 'items: at most 6' -> skipped invalid, message 'items: at most 6'
});
test('expect guard: set with expect not equal to current value is skipped conflict', ...);
test('result is validated with DesignSchema; a schema failure skips the op as invalid', ...);

// locks.test.ts
test('agent op on a locked field is skipped locked', ...);
test('lock "style" blocks agent set "style.color"; lock "style.color" blocks agent set "style"', ...);
test('agent replace or delete of a subtree containing any lock is skipped locked', ...);
test('agent setToken on a token in lockedTokens is skipped locked', ...);
test('user ops ignore locks', ...);

// inverse.test.ts
test.each(ALL_OP_KINDS)('apply(apply(d, [op]).inverse) restores the design for %s', ...);
// compare ignoring nextId and locked/lockedTokens (auto-locks are not undone)
test('inverse of set carries expect equal to the new value', ...);

// pages.test.ts
test('addPage beyond 8 pages is invalid; on a single design is invalid', ...);
test('deletePage of the last page is invalid', ...);
test('duplicatePage gives fresh ids to every node and item', ...);
test('setFormat single with 2 pages is invalid; carousel always valid', ...);
```

- [ ] **Step 2: Run them**

Run: `npx vitest run packages/ops`
Expected: FAIL.

- [ ] **Step 3: Implement**

- Work on a `structuredClone` draft; apply ops in order; each op is validated by `OperationSchema`, then by its own rules, then the whole draft is checked with `DesignSchema.safeParse`. On failure the draft rolls back to the state before that op and the op goes to `skipped`.
- Allowed `set` paths per node type (regex list in `paths.ts`): element `^(style|attrs)\.[a-z-]+$`, `^(name|role|move)$`, `^move\.(x|y)$`, `^position\.(x|y|w|h|z)$`; image adds `^(frame(\.(w|h|shape))?|focus(\.(x|y))?|zoom|flip|filters(\.(brightness|contrast|saturation))?|tint|fade)$`; icon adds `^(icon|size|color)$`; block adds `^(design|palette)$`, `^data(\.[A-Za-z0-9_]+)*$`. Setting `value: undefined` removes the key.
- Field touched (for locks): `set` → its path; `setRuns` → `runs`; `move`, `free`, `attach` → `position`; `blockItem` → `data.<path>`; `replace`, `delete` → any lock anywhere in the subtree; `setToken` → token name checked against `lockedTokens`.
- Lock match: field `F`, lock `L`: `F === L || F.startsWith(L + '.') || L.startsWith(F + '.')`.
- Inverses are built per applied op from the pre-op draft and returned in reverse order.

- [ ] **Step 4: Run tests**

Run: `npx vitest run packages/ops packages/schema && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add visual-builder/packages/ops visual-builder/packages/schema
git commit -m "visual-builder: id-based operations engine with locks and inverses" -- visual-builder/
```

---

### Task 4: Schema for agent, run, library, scenario and measurement data

**Files:**
- Create: `packages/schema/src/agent.ts`, `run.ts`, `library.ts`, `scenario.ts`, `measurement.ts`, `models.ts`, `llm/README.md`, `llm/strict.ts`
- Test: `packages/schema/src/agent.test.ts`, `llm/strict.test.ts`

**Interfaces:**
- Produces in `@vb/schema` (Zod schemas plus inferred types, with the doc's field limits):
  - `Source` (doc) plus `role: 'original' | 'secondary' | 'unknown'` and `label?: string`.
  - `Brief` (doc) plus `topicTags: string[]` (1–6 lowercase tags).
  - `Fact`, `Concept` (strategy pool `'metaphor' | 'example' | 'data' | 'contrast' | 'story'`), `DesignDraft` (doc), plus `pagePlan?: { role: 'cover' | 'content' | 'closing'; message: string }[]`.
  - `LostItem = { kind: 'tag' | 'attr' | 'style' | 'value' | 'limit' | 'wrapped' | 'placeholder'; what: string; where: string; reason: string }`.
  - `CheckItem` (doc) with `check` extended by `'consistency'` and `'schema'`, plus `estimated?: boolean`; `VisualReview`, `CheckReport` (doc).
  - `CostEntry`, `RunError`, `RunEvent` (doc union) plus `{ type: 'proposal'; kind: 'split'; data: unknown }` and `{ type: 'run_status'; runId: string; status: RunStatus }`; `RunStatus = 'running' | 'interrupted' | 'done' | 'failed' | 'needs_text' | 'cancelled'`.
  - `Asset` (doc; `brightness` is 0–1 mean luminance of the preview), `ProjectMeta = { id; name; createdAt; head: number; latest: number; undo: number[]; redo: number[] }`.
  - `LibraryItem` (doc's library item format; `rights: 'own' | 'licensed' | 'idea-only' | null`, `status: 'review' | 'ready'`), `LibraryPick = { items: { item: LibraryItem; closeness: 'loose' | 'close' }[]; enabled: boolean }`.
  - `Scenario` (doc) plus `extraSources?: { kind: 'notes' | 'link'; text?: string; url?: string; label?: string }[]`, `checks?: AutoCriterion[]` (union defined in spec 05 Task 12; declare here as `z.array(z.record(z.unknown()))` and tighten there), `references?: 'on' | 'off'`.
  - `MeasuredNode = { id: string; itemId?: string; name?: string; role?: string; kind: 'text' | 'element' | 'image' | 'icon' | 'block' | 'blockItem' | 'spacer'; box: { x: number; y: number; w: number; h: number }; clipped: { x: number; y: number }; fontSizePx?: number; minFontSizePx?: number; color?: Hex; bgColor?: Hex | null; textLength?: number; free: boolean; parentId?: string; decoration: boolean }`, `PageMeasurement = { pageId: string; w: number; h: number; nodes: MeasuredNode[]; fontsReady: boolean }`.
  - `ModelsConfig = { tiers: Record<'strong' | 'cheap' | 'vision', { provider: 'openai'; model: string; inputPerMTok: number; cachedInputPerMTok: number; outputPerMTok: number; reasoningEffort?: 'low' | 'medium' | 'high' }>; embedding: { provider: 'openai'; model: string; inputPerMTok: number }; nodes: Record<string, 'strong' | 'cheap' | 'vision'> }`.
  - `findOptionalFields(schema: z.ZodTypeAny): string[]` in `llm/strict.ts`: paths of every `.optional()` or `.default()` inside a schema. Every model-output schema (`llm/*.ts`, written in specs 04–06) gets a test asserting `findOptionalFields(s)` is `[]`.

- [ ] **Step 1: Write the failing tests**

```ts
test('fact quote over 300 chars fails', ...); test('concept idea over 120 chars fails', ...);
test('brief coreMessage over 140 chars fails', ...);
test('findOptionalFields lists nested optional paths', () => {
  const s = z.object({ a: z.string(), b: z.object({ c: z.number().optional() }), d: z.array(z.object({ e: z.string().default('x') })) });
  expect(findOptionalFields(s)).toEqual(['b.c', 'd[].e']);
});
test('findOptionalFields accepts nullable', () => expect(findOptionalFields(z.object({ a: z.string().nullable() }))).toEqual([]));
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run packages/schema && npm run typecheck`

`llm/README.md` states the rule in two lines: model-output schemas use `.nullable()`, never `.optional()` or `.default()`; free-form values are JSON strings (`valueJson`) parsed by code.

- [ ] **Step 5: Commit**

```bash
git add visual-builder/packages/schema && git commit -m "visual-builder: agent, run, library and measurement schemas" -- visual-builder/
```

---

### Task 5: File store and the apply-batch service

**Files:**
- Create: `packages/store/src/storage.ts` (interface), `fileStore.ts`, `atomic.ts`, `mutex.ts`, `paths.ts`, `opsService.ts`, `index.ts`
- Test: `packages/store/src/fileStore.test.ts`, `opsService.test.ts`

**Interfaces:**
- Consumes: `Design`, `ProjectMeta`, `OpsLogEntry`, `Asset`, `OpBatch`, `OpResult` (Tasks 2–4); `apply`, `ApplyOptions` (Task 3).
- Produces:

```ts
interface Storage {
  root: string;                                                     // workspace path
  listProjects(): Promise<ProjectMeta[]>;
  createProject(input: { name: string; design: Design }): Promise<ProjectMeta>;  // id = slug(name) + '-' + 6 random [a-z0-9]
  getProject(id: string): Promise<ProjectMeta>;
  loadDesign(id: string): Promise<Design>;                          // head version
  saveVersion(id: string, design: Design, opts: { author: 'user' | 'agent'; label?: string }): Promise<ProjectMeta>;
  undo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  redo(id: string): Promise<{ meta: ProjectMeta; design: Design } | null>;
  listVersions(id: string): Promise<{ version: number; at: string; author: 'user' | 'agent'; label?: string }[]>;
  loadVersion(id: string, n: number): Promise<Design>;
  restoreVersion(id: string, n: number): Promise<{ meta: ProjectMeta; design: Design }>;
  appendOps(id: string, entry: OpsLogEntry): Promise<void>;
  readOpsLog(id: string): Promise<OpsLogEntry[]>;
  saveAsset(id: string, files: { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp' }, meta: Pick<Asset, 'mime' | 'width' | 'height' | 'brightness'>): Promise<Asset>;
  listAssets(id: string): Promise<Record<string, Asset>>;
  writeProjectFile(id: string, rel: string, data: string | Buffer): Promise<void>;
  readProjectFile(id: string, rel: string): Promise<Buffer | null>;
  appendProjectLine(id: string, rel: string, value: unknown): Promise<void>;   // JSONL
  readWorkspaceFile(rel: string): Promise<Buffer | null>;
  resolveFile(rel: string): string;                                 // absolute path inside root; throws PathError outside
}
class FileStore implements Storage { constructor(root: string) }
function applyBatch(store: Storage, projectId: string, batch: OpBatch, opts: { validateBlock?: ApplyOptions['validateBlock'] }):
  Promise<{ status: 200; result: OpResult; design: Design } | { status: 409; latest: Design } | { status: 400; skipped: SkippedOp[] }>;
```

- Project folder layout as in the doc's Files on disk, plus `project.json` (the `ProjectMeta`) and `checks/latest.json` (written by later specs).
- `saveVersion`: sets `design.version = meta.latest + 1`, writes `versions/<NNNN>.json` (4-digit zero pad), then `design.json`, then `project.json` (`head = latest = new`, push old head onto `undo`, clear `redo`). Version files are never deleted.
- `undo`: pop `undo` → new head, push old head onto `redo`; rewrite `design.json` from that version. `redo` mirrors it. `restoreVersion(n)`: copy of version `n` saved as a new version (author user, label `Restored version n`).
- `applyBatch`: per-project mutex; `batch.baseVersion !== meta.head` → 409; `apply(...)`; user batch with any skipped op → 400, nothing written; nothing applied → 200 with `version = head`, `entryId = null`, no new version; otherwise `saveVersion` then `appendOps` (entry id `e<n>` = log length + 1).
- Atomic writes: write `<file>.tmp-<pid>-<rand>`, `fsync`, `rename`. On load, if `project.json.head` names a missing version file, fall back to the highest existing version and log a warning.
- Project ids match `^[a-z0-9-]{1,64}$`; relative paths are normalised and must stay inside the project folder (`PathError` otherwise).

- [ ] **Step 1: Write the failing tests** (each test uses a fresh `mkdtemp` workspace)

```ts
test('create, load, save twice: versions 1..3 exist, head 3', ...);
test('undo then redo returns to the same design', ...);
test('undo, new edit, redo is null and the undone version is still in listVersions', ...);
test('restoreVersion(1) creates version latest+1 equal to v1 except version', ...);
test('head pointing at a missing version falls back to highest existing', ...);
test('project id with ../ is rejected; writeProjectFile("../x") throws PathError', ...);
test('concurrent applyBatch calls on one project are serialised: two batches with base 1 -> one 200, one 409', ...);
test('applyBatch user batch with a missing id -> 400 and no new version file', ...);
test('applyBatch agent batch with a locked op -> 200, skipped locked, entry logged with inverse', ...);
test('applyBatch with all ops skipped -> no new version, entryId null', ...);
test('saveAsset assigns a1, a2 and writes a1.<ext> and a1.preview.<ext> plus assets/meta.json', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run packages/store && npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git add visual-builder/packages/store && git commit -m "visual-builder: file store with versions, undo and apply-batch service" -- visual-builder/
```

---

### Task 6: Hono server: projects, operations, history

**Files:**
- Create: `apps/server/src/index.ts` (listen on `127.0.0.1:8787`), `app.ts`, `env.ts`, `workspace.ts`, `routes/projects.ts`, `routes/brand.ts`, `routes/files.ts`
- Test: `apps/server/src/routes/projects.test.ts`

**Interfaces:**
- Consumes: `FileStore`, `applyBatch` (Task 5); `loadBrand`, `newDesign` (Task 2). `validateBlock` is a no-op until spec 02 Task 4 wires `@vb/blocks`.
- Produces: `createApp(deps: { store: Storage; brand: BrandKit; validateBlock?: ApplyOptions['validateBlock'] }): Hono` (tests call `app.request(...)`), `ensureWorkspace(root): Promise<void>` (creates `projects/`, `library/inbox/`, `scenarios/`, `reports/`, `icons/`, `fonts/`; fails with a clear message if `brand.json` is missing or invalid).
- Endpoints (JSON):
  - `GET /api/projects` → `ProjectMeta[]`; `POST /api/projects` `{ name, format, design? }` → `ProjectMeta` (`design` lets tests and the batch runner seed a fixture; it is validated).
  - `GET /api/projects/:id` → `{ meta, design, assets: Record<string, Asset> }`
  - `POST /api/projects/:id/ops` `OpBatch` → 200 `OpResult & { design }` | 409 `{ error: 'stale', latest: Design }` | 400 `{ error: 'invalid', skipped }`
  - `POST /api/projects/:id/undo`, `/redo` → `{ meta, design }` or 409 `{ error: 'nothing_to_undo' }`
  - `GET /api/projects/:id/versions`; `POST /api/projects/:id/versions/:n/restore` → `{ meta, design }`
  - `GET /api/projects/:id/ops` → `OpsLogEntry[]`; `POST /api/projects/:id/ops/:entryId/revert` → applies that entry's `inverse` as a user batch, except that `conflict` skips do not cause a 400: `{ ...OpResult, design }`
  - `GET /api/brand` → `BrandKit`
  - `GET /files/*` → static files from the workspace, limited to `fonts/`, `icons/` and `projects/*/{assets,exports,concepts}/` (403 elsewhere)
- Errors: unknown project 404; invalid body 400 with Zod issues; any thrown `PathError` 400.

- [ ] **Step 1: Write the failing tests**

```ts
test('POST then GET project returns design version 1', ...);
test('ops with stale baseVersion -> 409 with latest design', ...);
test('ops ok -> version 2, ops log has e1 with inverse', ...);
test('revert e1 -> version 3 equals version 1 content', ...);
test('revert after a later user edit to the same field -> that op skipped conflict, others applied', ...);
test('undo with empty stack -> 409 nothing_to_undo', ...);
test('GET /files/brand.json -> 403; GET /files/../.env -> 400', ...);
test('POST /api/projects with an invalid seeded design -> 400 listing issues', ...);
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run apps/server && npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git add visual-builder/apps/server && git commit -m "visual-builder: Hono server with projects, ops and history endpoints" -- visual-builder/
```

---

### Task 7: Web shell

**Files:**
- Create: `apps/web/index.html`, `vite.config.ts` (proxy `/api` and `/files` to `http://127.0.0.1:8787`), `src/main.tsx`, `src/App.tsx`, `src/api.ts`, `src/state/projectStore.ts`, `src/layout/TopBar.tsx`, `src/layout/CanvasPanel.tsx`, `src/layout/ChatPanel.tsx`, `src/layout/NewProjectDialog.tsx`, `src/index.css` (Tailwind + shadcn theme), `components.json`, `src/components/ui/*` (shadcn: button, select, dialog, input, label, radio-group, sonner, separator, badge), `src/lib/utils.ts`
- Create: root `dev` script: `concurrently -n server,web "tsx watch apps/server/src/index.ts" "vite --config apps/web/vite.config.ts"`
- Create: `playwright.config.ts` (webServer runs `npm run dev` with `VB_WORKSPACE=.tmp-e2e-workspace`, a fresh copy of `workspace/brand.json` and `models.json`)
- Test: `apps/web/src/state/projectStore.test.ts`, `apps/web/e2e/shell.spec.ts`

**Interfaces:**
- Consumes: the Task 6 endpoints.
- Produces:
  - `api` object in `src/api.ts` with one typed function per endpoint (`listProjects`, `createProject`, `getProject`, `applyOps`, `undo`, `redo`, `listVersions`, `restoreVersion`, `revertEntry`, `getBrand`), each throwing `ApiError { status, body }` on non-2xx.
  - zustand store `useProject` with `{ meta, design, assets, brand, selection: { nodeId: string; itemId?: string } | null, currentPageId, lastResult, load(id), applyOps(ops: Operation[], label?: string): Promise<OpResult | null>, undo(), redo(), select(sel), setPage(id) }`. `applyOps` sends `baseVersion = design.version` and `author: 'user'`. On 409 it replaces the design with `latest` and shows the toast "The design changed elsewhere; reloaded the latest version". On 400 it shows the first skipped op's message.
- Layout: top bar (project picker as a shadcn `Select`, "New project" button opening a dialog with name and single/carousel, a disabled "Scenario" picker until spec 07); canvas panel 60% wide, chat panel 40%. No browser dialogs (`alert`, `confirm`, `prompt`) anywhere in the app.

- [ ] **Step 1: Write the failing tests**

```ts
// projectStore.test.ts (fetch mocked)
test('applyOps on 409 swaps in latest design and sets toast', ...);
test('applyOps on 200 sets design and lastResult', ...);
// e2e/shell.spec.ts
test('create a carousel project, reload, it is selected and listed', async ({ page }) => { ... });
```

- [ ] **Step 2–4: Run (FAIL), implement, run (PASS)**

Run: `npx vitest run apps/web && npx playwright test apps/web/e2e/shell.spec.ts && npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git add visual-builder && git commit -m "visual-builder: two-panel web shell with project picker" -- visual-builder/
```

---

## Done when

`npm run dev` opens the two-panel page; you can create and switch projects; `npm test` and `npm run typecheck` pass; the e2e shell test passes.
