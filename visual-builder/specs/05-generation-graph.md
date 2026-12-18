# Spec 05: Generation graph

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From notes, a link or an idea to three converted, editable concepts. Includes the one question, brief approval, a concept pick with "three more", carousels (three covers, then one full carousel), restyle, and runs that survive a server restart.

**Architecture:** A LangGraph.js `StateGraph` with a SQLite checkpointer (`thread_id = runId`). The fixed chain is `ingest → brief → ask_question? → facts → approve_brief → pick_library → concepts`. It fans out with `Send` to a `branch` node per concept, which runs `design → convert → check` (spec 06 adds `fix` and `fallback`). Then `pick_concept`, then `build_carousel` for carousels, then `finalize`. Interrupts sit at node boundaries. The converter (sanitiser plus HTML-to-JSON) is pure code in `@vb/converter`.

**Tech Stack:** `@langchain/langgraph`, `@langchain/langgraph-checkpoint-sqlite`, `parse5`, `@mozilla/readability`, `linkedom`, `@vb/*`.

**Spec:** `docs/architecture.md` (Agent design; Generation graph; Graph state; HTML rules and allow-list; Reference library; Templates and extensibility "What the prototype builds now"; Build decisions 2, 4, 5, 7, 9, 11, 12). Global constraints: `specs/README.md`. Interfaces from specs 01–04.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- Check the installed LangGraph.js version's API for `Annotation`, `Send`, `interrupt`, `Command`, `config.writer` (custom stream events) and `SqliteSaver` before writing the graph. Pin the versions. Interrupts are called only as the first statement of their own nodes (`ask_question`, `approve_brief`, `pick_concept`), never inside branches.
- Source text reaches models only through `untrusted()` (spec 04 Task 2).
- Designs only contain text from the brief, approved facts and the user's answer. The design prompt says so; the claim check (spec 06) enforces it.
- One failed branch never fails the run. Its status is `failed` with a reason, and the other concepts are delivered.
- Every node writes its outputs to the project folder as the doc's Files on disk lists (`source/`, `concepts/c<n>/`, `runs/<runId>/`).

## Review Focus

1. **A link that returns a login wall, a PDF or a 404.** Expect the chat to say "I couldn't read that page; paste the text instead", with run status `needs_text` and no brief written. Test in Task 1.
2. **Notes in another language or with no numbers at all.** Expect the brief to ask the one question (or to skip it in batch mode), and every fact to still carry an exact quote. Test in Task 3.
3. **Model HTML with nested `data-name` duplicates, empty text elements, or text placed directly inside the page root.** Expect unique names, empty elements dropped, and loose text wrapped in a named paragraph, each listed in `lost`. Test in Task 7.
4. **The server restarts while waiting for "pick a concept".** Expect the concept cards to come back after a reload, with a pick resuming the run (S23 covers brief approval; this case covers the pick). Test in Task 8.
5. **"Three more" pressed twice.** Expect concepts c4–c6, then c7–c9, none repeating an earlier idea, all still pickable. Test in Task 8.

---

### Task 1: `ingest` and link fetching

**Files:**
- Create: `packages/agent/src/nodes/ingest.ts`, `packages/agent/src/sources/fetchSource.ts`, `paragraphs.ts`
- Test: `packages/agent/src/sources/fetchSource.test.ts`, `paragraphs.test.ts`, `nodes/ingest.test.ts`; fixtures `packages/agent/fixtures/article.html`, `paywall.html`

**Interfaces:**
- Consumes: `Source` (spec 01 Task 4), `FETCH_TIMEOUT_MS`, `FETCH_MAX_BYTES`.
- Produces:

```ts
type RunInput = { kind: 'notes' | 'link' | 'idea'; text?: string; url?: string; format: 'single' | 'carousel'; pages?: number;
  extraSources?: { kind: 'notes' | 'link'; text?: string; url?: string; label?: string }[] };
function splitParagraphs(text: string): { id: string; text: string }[];   // ids p1..; blank lines split; each bullet/numbered line is its own paragraph; whitespace collapsed
function fetchSource(url: string, opts?: { fetchImpl?: typeof fetch; allowHosts?: string[] }): Promise<Source>;  // throws FetchError(reason)
function ingest(rt: Runtime, input: RunInput, ids: { projectId: string; runId: string }): Promise<Source[]>;
```

- `fetchSource`:
  - Only `http:` and `https:`. Refuse `localhost`, `127.*`, `10.*`, `192.168.*`, `172.16–31.*`, `169.254.*` and `::1` unless the host is in `allowHosts` (the batch runner allows its fixture server).
  - `AbortController` with a 10 s timeout. Read the body as a stream and abort beyond 2 MB (`too_large`).
  - Content type must be `text/html` or `text/plain` (`unsupported_type`). Non-2xx → `http_<status>`.
  - Parse with `linkedom` and extract with Readability. Under 300 characters of text → `no_content`.
  - `title`, `publisher` (`og:site_name`, else the hostname), `publishedAt` (`article:published_time` or `<time datetime>`), `fetchedAt`. Paragraphs come from the article's `p`, `li` and `h2`/`h3` text.
- `ingest`: the main input plus `extraSources` become `Source[]` with ids `s1`, `s2` …; `role` is `unknown` (the facts node decides original or secondary). It writes `source/notes.md` (notes and ideas), `source/fetched.html` (raw), `source/source.json`. A link failure throws `FetchError`; the graph turns it into the chat message "I couldn't read that page (<reason>); paste the text instead." and status `needs_text`.

- [ ] **Step 1: Write the failing tests**

```ts
test('splitParagraphs: bullets become separate paragraphs with ids p1..p4', ...);
test('article fixture: title, publisher, publishedAt and paragraphs extracted', ...);
test('2.5 MB body -> FetchError too_large', ...);
test('timeout after 10 s (fake timers) -> FetchError timeout', ...);
test('application/pdf -> unsupported_type; 404 -> http_404; paywall fixture -> no_content', ...);
test('http://127.0.0.1 refused unless in allowHosts', ...);
test('ingest writes source.json with s1 and s2 for an extra source', ...);
```

- [ ] **Step 2–4:** `npx vitest run packages/agent` (FAIL), implement, run (PASS).

- [ ] **Step 5: Commit**

```bash
git checkout -b vb/05-generation-graph
git add visual-builder/packages/agent && git commit -m "visual-builder: ingest and link fetching" -- visual-builder/
```

---

### Task 2: Library: load, pick, model payload, import script

**Files:**
- Create: `packages/library/src/load.ts`, `pick.ts`, `payload.ts`, `index.ts`
- Create: `packages/schema/src/llm/libraryDescribe.ts`, `scripts/import-library.ts`, `scripts/screenshot-html.ts`, `prompts/library_import.md`
- Test: `packages/library/src/pick.test.ts`, `load.test.ts`, `payload.test.ts`; fixtures `packages/library/fixtures/<6 items>/item.json`

**Interfaces:**
- Consumes: `LibraryItem`, `LibraryPick` (spec 01 Task 4).
- Produces:

```ts
function loadLibrary(dir: string): Promise<LibraryItem[]>;   // skips invalid items (logs why) and items with rights null or status 'review'
function pickLibrary(items: LibraryItem[], args: { format: 'single' | 'carousel'; topicTags: string[]; pinned?: { itemId: string; closeness: 'loose' | 'close' }; count?: number; enabled?: boolean; seed: number }): LibraryPick;
function libraryPayload(pick: LibraryPick, read: (itemId: string, file: string) => Promise<Buffer | null>):
  Promise<{ text: string; images: { png: Buffer; detail: 'low' }[] }>;
```

- `pickLibrary`:
  - `enabled: false` → `{ items: [], enabled: false }`.
  - Keep items with `format === '1080x1350'` and, for single posts, a category other than `carousel-cover`. Score = number of `goodFor` tags that overlap `topicTags`.
  - Then choose greedily: the highest score first, then each next item maximising (score + 2 × Jaccard distance of `style` tags to the already chosen items). Ties are broken by a seeded shuffle.
  - `count` defaults to 4 (doc: 3–5). A pinned item is always included with its closeness; the others are `loose`.
- `libraryPayload` respects rights: `own` → preview image + layout + ideas + `design.html` (structure only, marked as untrusted); `licensed` → preview + layout + ideas; `idea-only` → layout + ideas only. Images use `detail: 'low'`.
- `import-library`: for each `png`/`jpg` in `workspace/library/inbox/` (with an optional same-name `.html`), call the vision model (node `library_import`) with `LibraryDescribeLlm = { category, goodFor: string[], style: string[], ideas: string[], layout: { zones: { role: string; area: [number, number, number, number] }[]; density: 'low' | 'medium' | 'high'; colourRoles: string[] } }`. Write `library/<category>-<nn>/item.json` with `rights: null`, `status: 'review'`, plus `preview.png` (resized to 1080 wide) and `design.html` if given. Move the inbox file to `inbox/done/`. A person then sets `rights` and `status: 'ready'`.
- `screenshot-html`: renders a local HTML file at 1080×1350 with the measurer into the inbox (for designs the user owns).
- **Seeding (human step):** ask the user which existing designs are their own (for example the `card_template*.html` files in the naplinc root and the demo designs). Screenshot those, import them, and have the user set rights. Aim for the doc's ~30 items; S21 needs at least 8 ready items. Never set `rights` on the user's behalf.

- [ ] **Step 1: Write the failing tests**

```ts
test('disabled pick is empty', ...);
test('pick prefers tag overlap then style diversity; deterministic for a seed', ...);
test('pinned item always included with its closeness', ...);
test('items with rights null are not loaded', ...);
test('idea-only items send no image and no html; own items send both', ...);
test('LibraryDescribeLlm has no optional fields', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: library loading, picking, payload and import script"`.

---

### Task 3: `brief` and `facts` nodes

**Files:**
- Create: `packages/schema/src/llm/brief.ts`, `llm/facts.ts`
- Create: `packages/checks/src/numbers.ts`
- Create: `packages/agent/src/nodes/brief.ts`, `facts.ts`, `verifyFacts.ts`; `prompts/brief.md`, `prompts/facts.md`
- Test: `packages/checks/src/numbers.test.ts`, `packages/agent/src/nodes/verifyFacts.test.ts`, `brief.test.ts`, `facts.test.ts`, `facts.live.test.ts`

**Interfaces:**
- Produces:

```ts
// @vb/checks
type ParsedNumber = { raw: string; value: number; unit?: '%' | '$' | '€' | '£' | 'x' | 'ms' | 's' | 'min' | 'h' | 'd' | 'KB' | 'MB' | 'GB' | 'TB' };
function parseNumbers(text: string): ParsedNumber[];
function sameNumber(a: ParsedNumber, b: ParsedNumber): boolean;
// @vb/agent
type BriefLlm = Brief with `missing: { question: string; reason: string } | null` and `pages: number | null`;
type FactsLlm = { facts: { claim: string; quote: string; sourceId: string; paragraphId: string }[];
                  conflicts: { factIndexes: number[]; note: string; preferredIndex: number }[];
                  sourceRoles: { sourceId: string; role: 'original' | 'secondary' | 'unknown' }[] };
function verifyFacts(llm: FactsLlm, sources: Source[]): { facts: Fact[]; dropped: { claim: string; reason: string }[]; conflicts: { factIds: string[]; note: string; preferredFactId: string }[] };
function briefNode(rt: Runtime, s: GraphState): Promise<Partial<GraphState>>;
function factsNode(rt: Runtime, s: GraphState): Promise<Partial<GraphState>>;
```

- `parseNumbers`:
  - Currency prefix, digits with `,` thousands separators and `.` decimals, then an optional suffix: `%`; `x`/`×`; `k` (×1e3); `M`/`million` (×1e6); `bn`/`billion` (×1e9); a time unit (`ms`, `s`/`sec`/`seconds`, `min`/`minutes`, `h`/`hours`, `d`/`days`); a data unit.
  - Time values normalise to ms for comparison; data units normalise to bytes.
  - Years (1900–2100 with no unit) are parsed with no unit.
  - `sameNumber`: same normalised unit (or both none) and either `|a − b| ≤ 0.005 × |b|` or `round(b, decimals(a)) === a`, where `decimals(a)` is the number of decimals written in `a.raw`.
- `verifyFacts`: a quote must be an exact substring of its paragraph after normalising whitespace and curly quotes, else it is dropped as "quote not found in the source". Every number in `claim` must `sameNumber` some number in `quote`, else it is dropped as "number not in the quote" (S5). Fact ids are `f1`… in order; `numbers` = `parseNumbers(quote)`.
- Conflicts: model conflicts are mapped to fact ids. In addition, code flags two facts from different sources whose numbers share a unit but differ, and whose claims share at least 2 non-stopword words. The non-preferred fact gets `approved: false` and `conflictsWith`. The preferred fact is the one from the source with `role: 'original'` (from `sourceRoles`), else the model's choice.
- `brief` sets `missing` when the input has no personal angle and no number (prompt rule). It writes `source/brief.json`; `facts` writes `source/facts.json` including `dropped` and `conflicts`.

- [ ] **Step 1: Write the failing tests**

```ts
expect(parseNumbers('Tickets down 38% to $4.2M in 2.4 s')).toEqual([
  { raw: '38%', value: 38, unit: '%' }, { raw: '$4.2M', value: 4200000, unit: '$' }, { raw: '2.4 s', value: 2.4, unit: 's' }]);
expect(parseNumbers('1,200 users in 2026')).toEqual([{ raw: '1,200', value: 1200 }, { raw: '2026', value: 2026 }]);
expect(sameNumber(p('38%'), p('38.2%'))).toBe(true);
expect(sameNumber(p('2.4 s'), p('2400 ms'))).toBe(true);
expect(sameNumber(p('40%'), p('38%'))).toBe(false);
test('fact whose quote is not in the paragraph is dropped', ...);
test('fact with a number missing from its quote is dropped (S5)', ...);
test('conflicting numbers across sources flagged; original source preferred; secondary approved false (S4)', ...);
test('BriefLlm and FactsLlm have no optional fields', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: brief and facts nodes with quote and number verification"`.

---

### Task 4: `concepts` node

**Files:**
- Create: `packages/schema/src/llm/concepts.ts`, `packages/agent/src/nodes/concepts.ts`, `conceptsDiffer.ts`, `prompts/concepts.md`, `workspace/cliches.json`
- Test: `packages/agent/src/nodes/conceptsDiffer.test.ts`, `concepts.test.ts`

**Interfaces:**
- Produces: `ConceptsLlm = { concepts: { strategy; idea; visual; approach: 'free' | 'block'; block: BlockName | null; borrows: { itemId: string; what: string }[]; newIdea: string; pages: { role; message }[] | null }[] }` (exactly 3), `conceptsDiffer(concepts: Concept[], embed: (t: string[]) => Promise<number[][]>): Promise<{ ok: boolean; reason: string | null }>`, `conceptsNode(rt, s)`.
- `workspace/cliches.json`: `{ "general": [...], "security": [...], "productivity": [...], "ai": [...], "data": [...], "career": [...] }`, about 10 visual clichés each (security: "padlock", "hooded hacker", "binary rain", "shield with a check mark" …). The prompt receives `general` plus the lists matching `brief.topicTags`.
- Rules: three different `strategy` values; for each pair, the cosine similarity of the embeddings of `idea + ' ' + visual` stays below 0.88. A failure regenerates once with `reason` in the prompt, then the result is accepted (the failure is logged in the trace). `borrows` naming items not in the pick are removed. `excludeIdeas` (for "three more") is in the prompt. Concept ids continue from the existing ones (`c1`… then `c4`…). For a carousel, `pages` must have 3–8 entries starting with `cover`; for a single post it is null.
- Writes `concepts/c<n>/concept.json`.

- [ ] **Step 1: Write the failing tests**

```ts
test('duplicate strategies -> not ok with reason "strategies must differ"', ...);
test('two near-identical ideas (cosine 0.95) -> not ok naming the pair', ...);
test('node regenerates once on failure, then accepts', ...);
test('unknown borrow item ids are removed', ...);
test('three more continues ids at c4 and passes excludeIdeas', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: concepts node with difference check and cliché lists"`.

---

### Task 5: `design` node

**Files:**
- Create: `packages/schema/src/llm/design.ts`, `packages/agent/src/nodes/design.ts`, `prompts/design.md`
- Test: `packages/agent/src/nodes/design.test.ts`, `design.live.test.ts`

**Interfaces:**
- Consumes: `allowlistForPrompt()` (spec 01 Task 2), `blockDescriptionsForPrompt()` (spec 02 Task 4), `libraryPayload` (Task 2), `untrusted`.
- Produces: `DesignLlm = { pages: { role: 'cover' | 'content' | 'closing'; html: string | null; blockJson: string | null; background: BackgroundLayerLlm[] }[]; usedFactIds: string[] }` and `designNode(rt, branchState): Promise<{ draft: DesignDraft }>`.
- Prompt order (fixed first, so it caches):
  1. Rules: the doc's creative rules. The document defaults and margin reset from spec 02. Write the inside of one page as a single root `<div data-name="Page">`. `data-name` on every meaningful group. `data-fact="f3"` on every text element that states a fact. Colours only as `var(--token)` or 6-digit hex. Placeholders for images, icons and blocks. Leave the bottom 80px free for the footer. Use typeScale steps. Max 400 elements and 60 KB.
  2. The allow-list.
  3. Block descriptions.
  4. The brand kit (tokens, fonts, typeScale, voice).
  5. Per run: brief, approved facts (id, claim, quote), the user's answer, library payload, concept.
- `blockJson` (when `approach: 'block'` or for a block page) is parsed and validated with `validateBlockData`; failure → one repair call through the model client's repair path.
- For a carousel at this stage, `pages` holds only the cover, and `pagePlan` comes from the concept.
- Writes `concepts/c<n>/design.html` (pages joined with `<!-- page -->` separators).

- [ ] **Step 1: Write the failing tests**

```ts
test('prompt puts the fixed rules before the per-run brief', ...);
test('carousel design asks for the cover only and stores pagePlan', ...);
test('invalid blockJson triggers repair with the block validation message', ...);
test('DesignLlm has no optional fields', ...);
// live: S1 input produces 3 drafts each under 60 KB with data-name on the root
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: design node"`.

---

### Task 6: Sanitiser

**Files:**
- Create: `packages/converter/src/parse.ts`, `sanitise.ts`, `styleParse.ts`, `index.ts`
- Test: `packages/converter/src/sanitise.test.ts`

**Interfaces:**
- Consumes: `ALLOW`, `isAllowedStyle`, `MAX_ELEMENTS_PER_PAGE`, `MAX_HTML_BYTES`, `MAX_NAME`, `LostItem`.
- Produces: `sanitise(html: string): { html: string; lost: LostItem[]; overLimit: boolean }`, `parseStyle(s: string): [string, string][]` (respects parentheses and quotes).
- Walk a `parse5` fragment, namespace-aware (HTML vs SVG lists):
  - **Forbidden tags** (`style`, `link`, `script`, `img`, `iframe`, `object`, `foreignObject`, `use`, `tspan`) are removed with their content. **Other unknown tags** are unwrapped (children kept). Both are recorded as `kind: 'tag'`.
  - **Attributes:** only the allow-lists; `id` only inside `defs`; `on*`, `class` and the rest are removed (`attr`).
  - **Styles:** each declaration is checked with `isAllowedStyle`; failures are removed (`style` or `value`).
  - **`url()`:** allowed only as `url(#id)` in SVG `fill`, `stroke` and `clip-path` attributes.
  - **`data-name`:** over 40 characters is truncated; a duplicate on the page gets the suffix ` 2`, ` 3` (`value`).
  - **Limits:** more than 400 elements or 60 KB → `overLimit: true` with a `limit` item (the check node makes it an error).
- `where` = the nearest ancestor `data-name` path joined with ` > ` (for example `Page > Headline`), or the tag path.
- Idempotent: sanitising the output again gives no new `lost` items.

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<iframe src=//x>', '<style>p{}</style>', '<svg><foreignObject>x</foreignObject></svg>'])('removes %s and lists it', ...);
test('<a href> is unwrapped keeping its text', ...);
test('class, id outside defs and onclick removed; id inside defs kept', ...);
test('style position:fixed, width:50vw and background:url(x) removed; color:var(--accent) kept', ...);
test('fill="url(#g1)" kept; fill="url(http://x)" removed', ...);
test('duplicate data-name gets " 2"; 45-char name truncated to 40', ...);
test('401 elements -> overLimit with a limit item', ...);
test('idempotent', ...);
test('S15: notes-style HTML with a script: script removed and listed', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: allow-list sanitiser on parse5"`.

---

### Task 7: Converter, round trip and the `convert` node

**Files:**
- Create: `packages/converter/src/toDesign.ts`, `placeholders.ts`, `defsIds.ts`, `footer.ts`, `baseline.ts`, `roundTrip.ts`, `draftToDesign.ts`
- Create: `packages/agent/src/nodes/convert.ts`
- Create: `packages/converter/fixtures/free-doors.html`, `free-timeline.html`, `free-news.html` (hand-written designs in the doc's HTML rules, like the converter demo's)
- Test: `packages/converter/src/toDesign.test.ts`, `defsIds.test.ts`, `footer.test.ts`, `roundTrip.test.ts` (uses `@vb/measure/node` as a dev dependency)

**Interfaces:**
- Consumes: `sanitise` (Task 6), `renderNode`, `renderShell`, `renderBackground`, `renderPage` (spec 02), `validateBlockData`, `IconIndex.search`, `Measurer`, `pixelDiff`.
- Produces:

```ts
type IdGen = { next(prefix: 'n' | 'p' | 'i'): string; peek(): number };
function toDesignPage(html: string, opts: { ids: IdGen; iconSearch: (q: string) => string | null; assetIds: Set<string>; pageId: string }):
  { root: ElementNode; claims: Claim[]; lost: LostItem[] };
function placeholderToNode(el: Parse5Element, opts): ImageNode | IconNode | BlockNode | null;   // shared by toDesignPage and hydrateBaseline
function hydrateBaseline(sanitisedHtml: string, args: { ctx: RenderCtx; tokens: Record<string, Hex>; background: BackgroundLayer[]; pageId: string; iconSearch; assetIds }): string;  // baseline A document
function ensureFooter(root: ElementNode, args: { brand: BrandKit; sourceLabel: string | null; ids: IdGen }): ElementNode;
function sourceLabel(sources: Source[], usedFactIds: string[], facts: Fact[]): string | null;  // 'Source: <publisher or title>, <Mon YYYY>'
function draftToDesign(draft: DesignDraft, args: { ctx: RenderCtx; brand: BrandKit; format: 'single' | 'carousel'; theme: string; screenshot: (html: string) => Promise<Buffer>;
  iconSearch; assetIds: Set<string>; sources: Source[]; facts: Fact[] }):
  Promise<{ design: Design; lost: LostItem[]; roundTrip: { pageId: string; percent: number; diffPixels: number }[]; overLimit: boolean }>;
function convertNode(rt: Runtime, branchState): Promise<Partial<BranchState>>;
```

- Mapping (doc's converter mapping, plus):
  - The single top-level element becomes the page root. Several top-level elements are wrapped in a root `div` named `Page` (`wrapped`).
  - An element whose children are only text and inline marks (`span[data-mark]`, `b`, `strong`, `em`, `i`, `br`) becomes `runs`. Mixed content (text beside block elements) wraps each loose text run in a `span` node (`wrapped`). Whitespace-only text between blocks is dropped; elements with no text and no children, no size and no background are dropped (`wrapped`).
  - `style` uses `$x` for `var(--x)`. `data-name` → `name`; `data-role` → `role`. SVG presentation and geometry attributes → `attrs`.
  - Placeholders:
    - `data-image="<id>"` → an image node, frame from `width`/`height`, shape from `border-radius` (≥ 50% → `oval`, else > 0 → `rounded`, else `rect`), focus from `data-focus`. An unknown asset becomes a `div` with background `$panel` and `placeholder` lost.
    - `data-icon="<meaning>"` → an icon node via `iconSearch` (top hit), `size` from `font-size`, colour from `color`; no hit → `tabler:circle` with `placeholder` lost.
    - `data-block='<json>'` → a block node; invalid data stays as a block node so the check reports it.
  - `data-fact="f3,f5"` on a text element → `Claim { nodeId, factIds, sentence: text, kind: 'factual', status: 'unchecked' }`. Untagged text with numbers (excluding `role: source`) → `kind: 'factual'`, `factIds: []`. Other untagged text gets no claim (spec 06 classifies it).
  - SVG `defs` ids are prefixed `<nodeId>-` and every `url(#…)` reference rewritten (`defsIds.ts`).
  - Fresh ids from `IdGen`; HTML ids are never trusted.
- `draftToDesign` per page:
  1. `sanitise`.
  2. `hydrateBaseline` → screenshot A.
  3. `toDesignPage` → `renderPage` → screenshot B.
  4. `pixelDiff(A, B)` → `roundTrip`.
  5. Only after that, `ensureFooter` (brand name if `footer.showBrand`; source label node `role: 'source'` if `showSource` and the page has claims).
  Then assemble the `Design` (`newDesign` tokens from `themeTokens(brand, theme)`, `nextId` from `IdGen`).
- `convertNode` writes `concepts/c<n>/design.json` and `lost.json`.
- **Later reuse (spec 05b, agent HTML editing; see `docs/superpowers/specs/2026-12-18-agent-html-editing-design.md`):** the chat agent will edit existing pages as HTML through this converter. Two choices here make that cheap, so build them now:
  - `toDesignPage` takes an option `keepIds: Set<string>`: an element whose `data-vb-id` is in the set keeps that id (first occurrence only), and every other element gets a fresh id.
  - Placeholder parsing (`placeholderToNode`) is a separate function, so a `data-block-ref="<id>"` tag can map back to an existing node later.
  Nothing else from 05b is built in this spec.
- **Regenerate a part** (doc: Decorative SVG): add `{ op: 'replaceHtml'; id: string; html: string }` to `LlmOp` (spec 04 Task 3). `toOperations` turns it into `replace { id, node }`, where `node` is the result of `sanitise` and then `toDesignPage` on the HTML (same names kept where present; fresh ids). The `chat_agent` prompt offers it only for selected SVG or decorative groups.

- [ ] **Step 1: Write the failing tests**

```ts
test('accent span becomes an accent run; <b> becomes bold run', ...);
test('var(--accent) stored as $accent; data-name -> name; ids are n1.. regardless of HTML ids', ...);
test('three top-level elements are wrapped in a Page root with a wrapped lost item', ...);
test('loose text beside a div is wrapped in a span node', ...);
test('data-icon="growth" resolves through iconSearch; unknown meaning -> tabler:circle + placeholder lost', ...);
test('data-fact="f3,f5" creates a factual claim with both ids', ...);
test('defs gradient id g1 under node n4 becomes n4-g1 and fill="url(#n4-g1)"', ...);
test('ensureFooter adds Brand and Source nodes once; idempotent', ...);
test('sourceLabel "Source: Sonar survey, Jan 2026"', ...);
test('round trip: each fixture page differs by under 0.1% (S9 on fixtures)', async () => { ... });
test('replaceHtml LlmOp becomes a replace op with a sanitised, converted subtree', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: HTML to design converter with round-trip check"`.

---

### Task 8: Graph assembly, interrupts, checkpointer, resume, `generate`

**Files:**
- Create: `packages/agent/src/graph/state.ts`, `graph.ts`, `branch.ts`, `interrupts.ts`, `finalize.ts`, `stream.ts`, `runs.ts`
- Create: `packages/agent/src/nodes/check.ts` (v1), `pickLibraryNode.ts`
- Create: `packages/agent/src/tools/generate.ts`
- Create: `apps/server/src/routes/runs.ts` additions, `apps/server/src/routes/concepts.ts`
- Test: `packages/agent/src/graph/graph.test.ts` (FakeChatModel + fake measurer), `apps/server/src/routes/resume.test.ts`

**Interfaces:**
- Consumes: Tasks 1–7; `Runtime`; `RunBudget` with `COST_CAP_USD[format]`.
- Produces:

```ts
type BranchState = { conceptId: string; concept: Concept; draft?: DesignDraft; design?: Design; lost: LostItem[]; reports: CheckReport[];
  rounds: number; status: 'running' | 'passed' | 'needs_fix' | 'fallback' | 'failed'; reason?: string; roundTrip: { pageId: string; percent: number }[] };
type GraphState = { runId; projectId; mode: 'interactive' | 'batch'; input: RunInput; scenarioAnswer?: string | null; references: 'on' | 'off';
  sources: Source[]; brief?: Brief; answer?: string | null; facts: Fact[]; conflicts: { factIds: string[]; note: string; preferredFactId: string }[];
  library?: LibraryPick; concepts: Concept[]; excludeIdeas: string[]; branches: Record<string, BranchState>;   // reducer: merge by key
  chosenConceptId?: string; costs: CostEntry[] /* reducer: append */; errors: RunError[] /* reducer: append */ };
function buildGenerationGraph(rt: Runtime): CompiledStateGraph;   // checkpointer SqliteSaver at <workspace>/checkpoints.sqlite
function startRun(rt: Runtime, args: { projectId: string; input: RunInput; mode: 'interactive' | 'batch'; references?: 'on' | 'off'; scenarioAnswer?: string | null; sink: EventSink }): Promise<{ runId: string; status: RunStatus }>;
function resumeRun(rt: Runtime, runId: string, value: ResumeValue, sink: EventSink): Promise<{ status: RunStatus }>;
type ResumeValue =
  | { kind: 'question'; answer: string | null }
  | { kind: 'approve_brief'; brief: Pick<Brief, 'audience' | 'coreMessage'>; facts: { id: string; approved: boolean; claim: string }[] }
  | { kind: 'pick_concept'; action: 'pick'; conceptId: string } | { kind: 'pick_concept'; action: 'more' };
function checkNodeV1(rt: Runtime, b: BranchState, s: GraphState): Promise<CheckReport>;
```

- Edges:
  - `START → ingest → brief → (brief.missing && no answer ? ask_question : facts)`; `ask_question → facts`; `facts → approve_brief → pick_library → concepts`.
  - `concepts →` one `Send('branch', { conceptId })` per new concept → `pick_concept`.
  - `pick_concept → (action more ? concepts : carousel ? build_carousel : finalize)`; `build_carousel → finalize → END`.
- `branch`: runs `design → convert → check` as one node that invokes a compiled branch subgraph and returns `{ branches: { [id]: result } }`. Exceptions become `status: 'failed'` with `reason`. After `check`:
  - It screenshots the cover to `concepts/c<n>/render.png`.
  - It emits `concept_ready { conceptId, idea, thumbnail: '/files/projects/<id>/concepts/c<n>/render.png' }` through `config.writer`.
  - It writes `checks.json`.
- `check` v1 items:
  - `overLimit` → `error 'sanitise'`; other `lost` → `warning 'sanitise'`.
  - Block validation failures → `error 'schema'`.
  - Layout checks per page via `measureDesign`.
  - Round trip over 0.1% → `warning 'roundTrip'`.
  - `passed` = no errors. Status `passed` or `needs_fix` (spec 06 adds fix and fallback).
- Interrupt payloads: `question { question, reason }`; `approve_brief { brief, facts, conflicts, sources: { id, label, publisher, url }[], dropped }`; `pick_concept { concepts: { id, idea, strategy, status, thumbnail, reason? }[] }`.
- Batch mode:
  - `ask_question` uses `scenarioAnswer` (null = skip); `approve_brief` keeps the facts as they are.
  - `pick_concept` sets every passed or `needs_fix` concept as chosen for scoring, and `finalize` saves the first.
  - For carousels, `build_carousel` runs for all three (Task 9).
- Resume validation: an edited fact claim whose numbers are not in its quote → 400 `{ error: 'claim_number_not_in_quote', factId }`.
- `finalize`: `store.saveVersion(projectId, design, { author: 'agent', label: 'Concept c<n>: <idea>' })`, then emits `ops_applied` and `run_status done`.
- Run records: `runs/<runId>/run.json` `{ runId, projectId, status, interrupt?: { kind, data }, startedAt, updatedAt, mode }`, updated on every status change.
  - `GET /api/projects/:id/runs/active` returns the latest run with status `running` or `interrupted` (so the UI restores cards after a reload or restart).
  - `POST /api/runs/:runId/resume` `ResumeValue` streams events like `/api/chat`.
  - `POST /api/runs/:runId/cancel` sets `cancelled` (add `'cancelled'` to `RunStatus` in spec 01 Task 4).
- A chat message while a run is interrupted on `question` becomes the answer. Interrupted on another kind, it gets the reply "Approve the brief or pick a concept first, or cancel the run."
- `GET /api/projects/:id/concepts/:cid` → `{ concept, design, checks }` for previews.
- `generate` tool: an `AgentTool<{}>` (spec 04 Task 3) registered with `registerAgentTool`. It builds `RunInput` from `state.message` (a URL anywhere in the message → `link`; more than 40 words → `notes`; else `idea`; format from `state.format`, set by the composer's single/carousel toggle), calls `startRun`, and returns `endTurn: true`, so the chat agent's turn ends and the graph's cards take over. It is also what the empty-design shortcut runs (spec 04 Task 7).

- [ ] **Step 1: Write the failing tests**

```ts
test('happy path with fakes: interrupts at approve_brief, resume -> 3 concept_ready events -> interrupt pick_concept', ...);
test('brief.missing interrupts at ask_question first; null answer skips', ...);
test('one branch throwing leaves 2 concepts and a failed status with reason', ...);
test('"three more" twice produces c4-c6 then c7-c9 with excludeIdeas growing', ...);
test('state survives a new graph instance on the same sqlite file (restart) and resumes at pick_concept', ...);
test('batch mode runs to the end without interrupts', ...);
test('resume with an edited claim adding a number -> 400 claim_number_not_in_quote', ...);
test('active run endpoint returns the interrupt payload after restart', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: generation graph with interrupts, checkpointer and resume"`.

---

### Task 9: Carousels: three covers, one full carousel

**Files:**
- Create: `packages/agent/src/nodes/buildCarousel.ts`, `designPage.ts`, `prompts/design_page.md`
- Create: `packages/checks/src/consistency.ts`
- Test: `packages/checks/src/consistency.test.ts`, `packages/agent/src/nodes/buildCarousel.test.ts`

**Interfaces:**
- Produces: `checkTypeScaleConsistency(design: Design, ms: Record<string, PageMeasurement>): CheckItem[]` (for each `role`, the set of `fontSizePx` values across pages must be identical; a difference → `error 'consistency'` with message `"title is 72px on p1 but 56px on p3"`), `buildCarouselNode(rt, s): Promise<Partial<GraphState>>`.
- `build_carousel` for the chosen concept (all concepts in batch mode):
  1. Page 2 from `design_page` with the cover's sanitised HTML as the style reference.
  2. Pages 3..n in parallel (`Promise.all`, max 4 at a time), each with the cover and page 2 as examples plus its `pagePlan` message.
  3. Each page goes through `convert` and `check`. Pages are assembled in plan order into one `Design` (`format: carousel`), and `checkTypeScaleConsistency` runs over all pages.
- Pages that fail generation are retried once. A page that fails again is left out, and the concept's `reason` lists it.

- [ ] **Step 1: Write the failing tests**

```ts
test('consistency error names role, sizes and pages', ...);
test('build_carousel produces pages in plan order with cover first and closing last', ...);
test('page 3+ prompts include cover and page 2 html', ...);
test('a page failing twice is left out and reported', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: carousel building with type-scale consistency check"`.

---

### Task 10: `restyle` tool

**Files:**
- Create: `packages/agent/src/tools/restyle.ts`, `textInventory.ts`, `prompts/restyle.md`
- Test: `packages/agent/src/tools/textInventory.test.ts`, `restyle.test.ts`

**Interfaces:**
- Produces: `textInventory(design: Design): string[]` (every run text joined per node, whitespace-normalised, sorted; footer nodes excluded), `restyleTool: AgentTool<{ instruction: string }>` (spec 04 Task 3; argument schema added to `packages/schema/src/llm/agentTools.ts`; registered with `registerAgentTool`). Like `undo_last_version`, it refuses while `state.draft.changed`, and it returns `endTurn: true` after saving.
- Flow:
  1. Load the current design, plus `source/brief.json` and `facts.json` if present.
  2. Call `design` with the restyle instruction and "use exactly these texts" (the inventory with node names).
  3. `convert`, then `check`.
  4. If the inventory differs, retry once with the diff; if it still differs, report "Restyle changed some text; not saved" and save nothing.
  5. Otherwise save as a new version labelled `Restyle: <instruction>` (the previous version stays restorable through undo and history).
- Locked runs: the restyled design keeps the same texts, so locks carry over by matching node names. A locked node whose name is missing in the new design is reported.

- [ ] **Step 1: Write the failing tests**

```ts
test('textInventory ignores footer and is order-independent', ...);
test('restyle saves a new version with identical inventory (S20)', ...);
test('text changed twice -> nothing saved and the message says so', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: restyle tool"`.

---

### Task 11: Web: question card, brief review, concept picker

**Files:**
- Create: `apps/web/src/chat/QuestionCard.tsx`, `BriefReview.tsx`, `ConceptPicker.tsx`, `ConceptPreviewBanner.tsx`, `FormatToggle.tsx`
- Modify: `ChatPanel.tsx` (handle `interrupt`, `concept_ready`, `run_status`; restore from `/runs/active` on load), `CanvasView.tsx` (read-only preview of a concept)
- Test: `apps/web/e2e/generate.spec.ts` (fake model run)

**Interfaces:**
- `QuestionCard`: the question, the reason in small text, an input, Send and Skip (`answer: null`).
- `BriefReview`:
  - Audience and core message are editable (140-character counter).
  - The facts list shows the claim (editable), the quote in quotation marks, the source label (publisher or "Your notes"), a conflict badge with the note, and a Remove toggle.
  - The dropped facts list is collapsible, with reasons. Continue resumes the run.
- `ConceptPicker`: three slots that fill as `concept_ready` arrives (the idea line plus the thumbnail). A failed concept shows its reason. Clicking a slot previews the concept on the canvas (read-only, with the banner "Previewing concept 2 · Use this · Back"). "Three more" resumes with `more`.
- `FormatToggle` (Single / Carousel) sits beside the chat input and is sent with the message.

- [ ] **Step 1: Write the failing test**

```ts
test('generate with fake model: brief review, remove a fact, continue, 3 thumbnails appear, preview one, use it -> canvas shows it as version 2', ...);
test('reload while waiting for pick restores the picker', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: question, brief review and concept picker UI"`.

---

### Task 12: Scenario files and step-5 scenario runs

**Files:**
- Create: `packages/schema/src/criteria.ts` (`AutoCriterion` union; tightens `Scenario.checks`)
- Create: `workspace/scenarios/S1.json`, `S6.json`, `S8.json`, `S9.json`, `S20.json`, `S21.json`, `S23.json`
- Create: `scripts/run-scenario.ts` (`npx tsx scripts/run-scenario.ts S1 [--live]`)
- Test: `packages/schema/src/criteria.test.ts`, `scripts/run-scenario.test.ts` (fake model)

**Interfaces:**
- Produces: `AutoCriterion` =
  `{ kind: 'conceptCount'; min: number }` | `{ kind: 'distinctStrategies' }` | `{ kind: 'numbersSubsetOf'; values: string[] }` | `{ kind: 'blockUsed'; block: BlockName }` | `{ kind: 'sourceLabelIncludes'; text: string }` | `{ kind: 'conflictFlagged' }` | `{ kind: 'numberAbsent'; raw: string }` | `{ kind: 'pageCount'; n: number }` | `{ kind: 'noCheckErrors' }` | `{ kind: 'minFontSize'; px: number }` | `{ kind: 'splitProposed' }` | `{ kind: 'roundTripMax'; percent: number }` | `{ kind: 'costMax'; usd: number }` | `{ kind: 'timeMax'; ms: number; of: 'firstConcept' | 'allConcepts' }` | `{ kind: 'lostIncludes'; what: string }` | `{ kind: 'textAbsent'; text: string }` | `{ kind: 'inventoryUnchanged' }` | `{ kind: 'resumedAfterRestart' }` | `{ kind: 'similarityOk' }`,
  plus `evaluateCriterion(c: AutoCriterion, r: ScenarioResult): { pass: boolean; detail: string }`, where `ScenarioResult` = `{ state: GraphState; designs: Record<string, Design>; reports: Record<string, CheckReport>; trace: TraceEntry[]; proposals: RunEvent[] }`.
- Scenario contents (doc's table; write the inputs):
  - **S1** idea "Don't reuse passwords", single: `conceptCount 3`, `distinctStrategies`.
  - **S6** notes for a 6-step guide, carousel, pages 6: `pageCount 6`, `noCheckErrors`.
  - **S8** a 3-word idea: `noCheckErrors`; visual review in spec 06.
  - **S9** runs S1 plus 9 other generation inputs and checks `roundTripMax 0.1` across 10 free designs.
  - **S20** after S1, the message "make it calmer": `inventoryUnchanged`.
  - **S21** 10 inputs with references on and 10 off (the runner flag): `similarityOk`.
  - **S23** an interactive run killed at approve_brief: `resumedAfterRestart` (the runner restarts the server; automated in spec 07 Task 3).
- `run-scenario` runs one scenario in-process (batch mode, a fresh project) and prints each criterion's pass or fail with detail, plus cost and time.

- [ ] **Step 1: Write the failing tests**

```ts
test('every scenario file parses with Scenario and AutoCriterion', ...);
test('evaluateCriterion distinctStrategies fails on two "metaphor" concepts', ...);
test('run-scenario S1 with fake model prints 2/2 criteria passed', ...);
```

- [ ] **Step 2:** Run (FAIL), implement, run (PASS).
- [ ] **Step 3: Live runs:** `npx tsx scripts/run-scenario.ts S1 --live`, then S6, S8, S9 and S20. Record the cost and time of each in the commit message body. If the carousel cost passes the provisional US$2.50 cap, report it to the user before changing the cap.
- [ ] **Step 4: Commit** — `git add visual-builder && git commit -m "visual-builder: scenario criteria and step 5 scenario files" -- visual-builder/`

---

## Done when

Typing an idea, notes or a link produces three concepts in the chat with thumbnails. The brief can be edited and approved. A concept loads into the editable canvas. "Three more" works. Carousels build after the pick. Restyle keeps the text. A server restart at any interrupt resumes. S1, S6, S8, S9, S20 and S23 pass; S21's similarity part waits for spec 06.
