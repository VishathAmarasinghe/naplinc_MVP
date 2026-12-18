# Spec 04: Agent foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Server-side measuring and screenshots with Playwright, an OpenAI model client that records every call's tokens, cost and time, and a chat agent that works in a think–act–look loop: it reads the design, edits a working draft, measures it, screenshots it and sees the image, repeats until done, then commits once through `ops` with locks reported.

**Architecture:** `@vb/agent` exposes a `Runtime` (store, brand, icons, measurer, model client, prompts) that the server creates once. A chat message is a run. After a few code shortcuts, `runAgent` loops: one `models.step` call with the agent tools bound, then the tool calls run against an in-memory `Draft` of the design, and their results (text, or a screenshot as an image) go back into the conversation. A reply with no tool call ends the loop, and the draft's ops are committed in one `applyBatch` as `author: 'agent'`. Limits: 8 tool calls, 4 screenshots, the run cost cap.

**Tech Stack:** `playwright` (Chromium), `pixelmatch`, `pngjs`, `@langchain/openai`, `@langchain/core`, Hono `streamSSE`. No LangGraph in this step (the loop is plain code so every call goes through `ModelClient`); spec 05 brings LangGraph for the generation graph.

**Spec:** `docs/superpowers/specs/2026-12-18-chat-agent-loop-design.md` (the approved chat agent design; it wins over `docs/architecture.md` on the chat agent). `docs/architecture.md` (Agent design: prompts and structured outputs, model routing, failure handling; Build decisions 1, 6, 8). Global constraints: `specs/README.md`. Interfaces from specs 01–03.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- OpenAI only, through `@langchain/openai`. Model names and prices are read from `workspace/models.json`; code never hardcodes a model name. When filling `models.json`, check OpenAI's current model list and pricing pages, and record the date in a `"checkedAt"` field.
- All model-output and tool-argument schemas live in `packages/schema/src/llm/` and pass `findOptionalFields(schema) === []` (spec 01 Task 4).
- Prompts live in `prompts/<node>.md` with a first-line header `<!-- version: <n> | date: <YYYY-MM-DD> | change: <text> -->`. The trace records the version. Fixed content (rules, allow-list, brand kit) comes first and per-request content last, so OpenAI's prompt caching applies.
- Tests that call OpenAI are named `*.live.test.ts` and run only with `npm run test:live`. Every other test uses `FakeChatModel` (Task 2).
- The chat agent never writes files or designs directly: designs change only through `applyBatch` (spec 01 Task 5), files only through `store`.
- Agent limits, added to `packages/schema/src/constants.ts`: `AGENT_MAX_STEPS = 8` (tool calls per message), `AGENT_MAX_SCREENSHOTS = 4` (per message), `AGENT_KEEP_IMAGES = 2` (images kept in the conversation). The cost cap per message is `COST_CAP_USD.single`.
- Text taken from the design (outline, part JSON, check messages) reaches the model inside `untrusted()` (Task 2).

## Review Focus

1. **A chat message arrives while another run is active on the same project.** Expect a 409 `{ error: 'busy' }` and nothing queued silently. Test in Task 7.
2. **The browser disconnects mid-run.** Expect the loop to finish and commit; the next page load shows the new version and the chat log entry. Test in Task 7.
3. **The model sends ops for node ids that do not exist** (hallucinated ids). Expect them reported to the agent and in the change card as skipped `missing`, with the valid ops applied. Test in Task 3.
4. **OpenAI returns 429 or times out after the agent has already edited the draft.** Expect 2 retries with backoff (1 s, 3 s), then the chat error "The model did not respond; try again", and nothing committed. Test in Task 6.
5. **The user's selection points at a node that an undo deleted meanwhile.** Expect "Select a part on the canvas first, then ask again." with no model call, rather than editing something else. Test in Task 7.

---

### Task 1: Playwright measurer and the server check endpoint

**Files:**
- Create: `packages/measure/src/node/measurer.ts`, `pixelDiff.ts`, `node/index.ts`
- Create: `packages/agent/src/runtime.ts`, `renderCtx.ts`
- Create: `apps/server/src/routes/check.ts`
- Modify: `apps/server/src/index.ts` (create the runtime once; close the measurer on SIGINT/SIGTERM)
- Test: `packages/measure/src/node/measurer.test.ts`, `pixelDiff.test.ts`, `apps/server/src/routes/check.test.ts`

**Interfaces:**
- Consumes: `measurePage` (spec 03 Task 11), `renderPage` (spec 02 Task 9), `runLayoutChecks` (spec 03 Task 11), `createIconIndex` (spec 02 Task 8), `FileStore`, `loadBrand`.
- Produces:

```ts
// @vb/measure/node
interface Measurer {
  measure(html: string, pageId: string): Promise<PageMeasurement>;
  screenshot(html: string, opts?: { hideText?: boolean }): Promise<Buffer>;      // PNG 1080x1350
  pdf(htmls: string[]): Promise<Buffer>;                                         // one page per html, 1080x1350 px, printBackground
  close(): Promise<void>;
}
function createMeasurer(opts: { filesRoot: string; baseUrl?: string /* default 'http://vb.local/files' */; poolSize?: number /* default 3 */ }): Promise<Measurer>;
function pixelDiff(a: Buffer, b: Buffer): { diffPixels: number; percent: number; diffPng: Buffer };   // pixelmatch threshold 0.1

// @vb/agent
type Runtime = {
  store: Storage; brand: BrandKit; icons: IconIndex; measurer: Measurer;
  models: ModelClient;            // Task 2
  prompts: PromptLoader;          // Task 2
  workspace: string;
};
function createRuntime(opts: { workspace: string; apiKey?: string; chatFactory?: ChatFactory }): Promise<Runtime>;
function serverRenderCtx(rt: Runtime, projectId: string, mode: RenderMode): Promise<RenderCtx>;  // filesBaseUrl 'http://vb.local/files'
function measureDesign(rt: Runtime, projectId: string, design: Design, pageIds?: string[]): Promise<Record<string, { html: string; m: PageMeasurement }>>;
```

- The measurer launches one Chromium and keeps `poolSize` pages (viewport 1080×1350, `deviceScaleFactor: 1`). Each call takes a free page and returns it afterwards.
- `page.route(baseUrl + '/**')` serves files from `filesRoot`, rejecting paths outside it. All other requests are aborted, so no network access happens from rendered designs.
- Each render: `setContent(html, { waitUntil: 'load' })`, then `document.fonts.ready`, then every `<img>` `complete`.
- `measure` calls `page.evaluate(measurePage, pageId)`. `hideText` injects `[data-vb-page] *{color:transparent!important;text-shadow:none!important} svg text{fill:transparent!important}`.
- `POST /api/projects/:id/check` `{ pages?: string[] }` → `{ pages: { pageId: string; items: CheckItem[] }[] }`, layout checks only. Spec 06 replaces this with the full report. It writes `checks/latest.json`.

- [ ] **Step 1: Write the failing tests**

```ts
test('measure returns a node for every data-vb-id in the sample page and fontsReady true', ...);
test('measurePage result from Playwright equals jsdom-free browser result shape (same keys)', ...);
test('screenshot is 1080x1350 PNG', ...);
test('hideText screenshot of black text on white is all white', ...);
test('requests outside baseUrl are aborted (an <img src="https://example.com/x.png"> never loads)', ...);
test('pixelDiff of identical PNGs is 0; one changed 10x10 block is 100 pixels and 0.0069%', ...);
test('pdf of two pages has 2 pages', ...);   // count '/Type /Page' occurrences, excluding '/Pages'
test('check endpoint returns overflow error for a fixture with an oversized title', ...);
```

- [ ] **Step 2–4:** Run `npx playwright install chromium` once; `npx vitest run packages/measure apps/server` (FAIL), implement, run (PASS).

- [ ] **Step 5: Commit**

```bash
git checkout -b vb/04-agent-foundation
git add visual-builder && git commit -m "visual-builder: Playwright measurer, runtime and check endpoint" -- visual-builder/
```

---

### Task 2: Model client with tool-calling steps, models.json, prompts, costs and traces

**Files:**
- Create: `packages/agent/src/models/client.ts`, `retry.ts`, `cost.ts`, `budget.ts`, `fake.ts`, `messages.ts`
- Create: `packages/agent/src/prompts/loader.ts`, `untrusted.ts`
- Create: `packages/agent/src/trace/trace.ts`
- Modify: `workspace/models.json`, `packages/schema/src/models.ts` (add `checkedAt: z.string()` to `ModelsConfigSchema`)
- Create: `apps/server/src/routes/runs.ts` (`GET /api/projects/:id/runs/:runId/trace`)
- Test: `packages/agent/src/models/client.test.ts`, `cost.test.ts`, `prompts/loader.test.ts`, `untrusted.test.ts`, `trace/trace.test.ts`, `models/client.live.test.ts`

**Interfaces:**
- Consumes: `ModelsConfig`, `CostEntry` (spec 01 Task 4), `MODEL_RETRIES`, `MODEL_TIMEOUT_MS`.
- Produces:

```ts
type CallCtx = { runId: string; projectId: string; node: string; branch?: string; budget?: RunBudget; promptVersion: string };
type ImagePart = { png: Buffer; detail: 'low' | 'high'; caption: string };          // caption is used in traces instead of the bytes
type ToolCall = { id: string; name: string; args: unknown };                        // args parsed from JSON, not yet validated
type AgentMessage =
  | { role: 'user'; text: string; images: ImagePart[] }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[] }
  | { role: 'tool'; toolCallId: string; text: string };
type ToolSpec = { name: string; description: string; schema: z.ZodType };

interface ModelClient {
  structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: ImagePart[] }): Promise<{ data: T; cost: CostEntry }>;
  text(ctx: CallCtx, args: { system: string; user: string; onDelta?: (t: string) => void }): Promise<{ text: string; cost: CostEntry }>;
  step(ctx: CallCtx, args: { system: string; messages: AgentMessage[]; tools: ToolSpec[] }): Promise<{ message: { text: string; toolCalls: ToolCall[] }; cost: CostEntry }>;
  embed(ctx: CallCtx, texts: string[]): Promise<{ vectors: number[][]; cost: CostEntry }>;
}
type ChatFactory = (tier: ModelsConfig['tiers'][keyof ModelsConfig['tiers']]) => BaseChatModel;
function createModelClient(opts: { config: ModelsConfig; trace: TraceSink; apiKey?: string; chatFactory?: ChatFactory; embedImpl?: (texts: string[]) => Promise<number[][]> }): ModelClient;
class RunBudget { constructor(capUsd: number); add(c: CostEntry): void; get totalUsd(): number; get exceeded(): boolean }
class BudgetExceededError extends Error {}   class ModelOutputError extends Error {}   class ModelUnavailableError extends Error {}
function costUsd(tier: TierConfig, usage: { input: number; cachedInput: number; output: number }): number;

// fake.ts
class FakeToolTurn { constructor(calls: { name: string; args: unknown }[], text?: string) }   // text defaults to ''
class FakeChatModel /* BaseChatModel */ { constructor(responses: (string | object | Error | FakeToolTurn)[]); readonly calls: BaseMessage[][] }
// returns queued outputs in order; a FakeToolTurn becomes an AIMessage with tool_calls (ids 'call_1', 'call_2', …); records every prompt in `calls`

interface PromptLoader { load(node: string): { version: string; text: string }; fill(text: string, vars: Record<string, string>): string }  // fill throws on a missing {{var}}
function createPromptLoader(dir: string): PromptLoader;
function untrusted(text: string, label: string): string;   // '<untrusted_source id="label">…</untrusted_source>' with inner '</untrusted_source' escaped

interface TraceSink { write(projectId: string, runId: string, entry: TraceEntry): Promise<void> }
type TraceEntry = { at: string; node: string; branch?: string; promptVersion: string; model: string; system: string; user: string; output: unknown;
  inputTokens: number; cachedInputTokens: number; outputTokens: number; usd: number; ms: number; error?: string; attempt: number };
function fileTraceSink(store: Storage): TraceSink;   // appendProjectLine(projectId, `runs/${runId}/trace.jsonl`, entry)
```

- `workspace/models.json`: tiers `strong`, `cheap`, `vision`, plus `embedding`, with model names and per-million-token prices from OpenAI's pricing page, and `checkedAt`. The `cheap` model must accept image input (the agent sees screenshots). `nodes` maps:
  - `brief`, `facts`, `concepts`, `design`, `design_page`, `fix`, `fallback`, `restyle`, `split` → `strong`
  - `chat_agent`, `claim_check` → `cheap`
  - `visual_review`, `library_import` → `vision`
  - Remove the old `router`, `edit_selection` and `edit_design` entries.
- All three call kinds share:
  1. Look up the tier from `config.nodes[ctx.node]`; an unknown node throws.
  2. If the budget is exceeded, throw `BudgetExceededError` before calling.
  3. `ChatOpenAI({ model, timeout: 60000, maxRetries: 0, useResponsesApi: true })`, plus `reasoning: { effort }` when the tier sets it. (Current models reject function tools with a reasoning effort on Chat Completions.) Images go in as `image_url` content parts with base64 PNG data URLs and the part's `detail`.
  4. Retry on 429, 5xx and timeouts: 2 retries, waiting 1000 ms and then 3000 ms. After that, throw `ModelUnavailableError`.
  5. Usage comes from `usage_metadata` (`input_tokens`, `output_tokens`, `input_token_details.cache_read`).
  6. Every attempt writes a trace entry. Images appear in `user` as `[image: <caption>, <detail>]`, never as bytes. The final cost is added to the budget.
- `structured`: `withStructuredOutput(schema, { name: schemaName, method: 'jsonSchema', strict: true, includeRaw: true })`. On a parse or validation failure, one repair call with the validation error appended to the user message, then `ModelOutputError`.
- `step`:
  - `messages.ts` maps `AgentMessage` to LangChain messages (`HumanMessage` with text and image parts, `AIMessage` with `tool_calls`, `ToolMessage`).
  - When `tools` is not empty, bind them with `bindTools(tools as structured tools from their Zod schemas, { strict: true, parallel_tool_calls: false })`. With an empty `tools` list, call the model without tools.
  - Return the text content and the tool calls with their `args` as parsed JSON. The client does not validate tool args; the loop does (Task 6).
  - Check the installed `@langchain/openai` version's types for the `bindTools` option names.
- `costUsd = ((input − cached) × inputPerMTok + cached × cachedInputPerMTok + output × outputPerMTok) / 1e6`, rounded to 6 decimals.
- `GET /api/projects/:id/runs/:runId/trace` returns the parsed `trace.jsonl` lines as an array (`[]` when missing).

- [ ] **Step 1: Write the failing tests**

```ts
test('structured returns parsed data and a CostEntry with tokens from usage_metadata', ...);   // FakeChatModel
test('invalid output triggers exactly one repair call carrying the validation error, then succeeds', ...);
test('two invalid outputs -> ModelOutputError', ...);
test('429 twice then success: 3 attempts, waits 1000 and 3000 ms (fake timers)', ...);
test('three 429s -> ModelUnavailableError', ...);
test('exceeded budget throws BudgetExceededError without calling the model', ...);
test('unknown node name throws', ...);
test('step returns tool calls from a FakeToolTurn with ids and parsed args', ...);
test('step with an image sends an image_url part with the detail, and the trace shows "[image: p1, low]" not bytes', ...);
test('step with an empty tools list makes a call without tools bound', ...);
test('step maps assistant tool calls and tool results back into the next call in order', ...);
expect(costUsd({ inputPerMTok: 2, cachedInputPerMTok: 0.5, outputPerMTok: 8 } as any, { input: 1_000_000, cachedInput: 500_000, output: 100_000 })).toBe(2.05);
test('models.json parses with ModelsConfigSchema and maps chat_agent to cheap', ...);
test('prompt loader parses version header and fill throws on missing var', ...);
test('untrusted escapes a closing tag inside the text', ...);
test('trace entries append one JSON object per line', ...);
// live
test('live: cheap tier returns a structured { ok: boolean } and cost > 0', ...);
test('live: cheap tier step with one tool returns a tool call for "call the ping tool"', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/models packages/agent/src/prompts packages/agent/src/trace` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npm run test:live -- client` — Expected: PASS.
- [ ] **Step 5: Commit** `git add visual-builder && git commit -m "visual-builder: OpenAI model client with tool steps, retries, costs, budget, prompts and traces" -- visual-builder/`

---

### Task 3: Working draft and `apply_edit`

**Files:**
- Create: `packages/schema/src/llm/edit.ts` (`LlmOp`, `ApplyEditArgs`)
- Create: `packages/agent/src/edit/toOperations.ts`, `draft.ts`, `commit.ts`
- Create: `packages/agent/src/tools/applyEdit.ts`, `packages/agent/src/tools/types.ts`
- Create: `packages/ops/src/describe.ts` (in `@vb/ops` so the web app can use it too)
- Test: `packages/agent/src/edit/toOperations.test.ts`, `draft.test.ts`, `commit.test.ts`, `packages/agent/src/tools/applyEdit.test.ts`, `packages/ops/src/describe.test.ts`

**Interfaces:**
- Consumes: `apply`, `ApplyOutcome` (`@vb/ops`), `applyBatch` (`@vb/store`), `validateBlockData`, `measureDesign` (Task 1), `runLayoutChecks`, `Operation`, `SkippedOp`, `OpResult`, `CheckItem`.
- Produces:

```ts
// @vb/schema llm/edit.ts (strict)
type LlmOp =
  | { op: 'set'; id: string; path: string; valueJson: string }
  | { op: 'setRuns'; id: string; runs: { text: string; mark: 'primary' | 'accent' | null; bold: boolean | null; italic: boolean | null }[] }
  | { op: 'delete'; id: string }
  | { op: 'move'; id: string; parentId: string; afterId: string | null }
  | { op: 'setToken'; name: string; value: string }
  | { op: 'blockItem'; id: string; path: string; action: 'add' | 'remove' | 'move'; itemId: string | null; itemJson: string | null; afterId: string | null };
type ApplyEditArgs = { summary: string; ops: LlmOp[] };

// @vb/agent
function toOperations(ops: LlmOp[]): { ops: Operation[]; invalid: { op: LlmOp; reason: string }[] };
class Draft {
  constructor(rt: Runtime, projectId: string, base: Design);
  readonly projectId: string;
  get base(): Design; get design(): Design; get ops(): Operation[]; get changed(): boolean;
  apply(ops: Operation[]): ApplyOutcome;                 // apply(this.design, ops, { author: 'agent', validateBlock: validateBlockData }); keeps only applied ops
  newErrors(pageIds: string[]): Promise<CheckItem[]>;    // layout errors on these pages in `design` that are not in `base` (base results cached per page)
  rebase(design: Design): void;                          // after undo_last_version; only allowed while !changed
}
function touchedPages(design: Design, ops: Operation[]): string[];   // pages holding any target node; every page for setToken
function commitDraft(rt: Runtime, draft: Draft, args: { label: string }): Promise<OpResult | null>;   // null when no ops

// tools/types.ts: shared by every agent tool (Tasks 4–7 and specs 05–06)
interface EventSink { emit(e: RunEvent): void }
type AgentToolName = 'read_design' | 'read_part' | 'check_layout' | 'screenshot' | 'apply_edit' | 'undo_last_version' | 'generate' | 'restyle' | 'export';
type LoopState = { rt: Runtime; projectId: string; runId: string; message: string; format: 'single' | 'carousel'; draft: Draft; sink: EventSink; budget: RunBudget; screenshots: number; skipped: SkippedOp[] };
type ToolOutput = { text: string; image: ImagePart | null; endTurn: boolean };
type AgentTool<A> = { name: AgentToolName; description: string; schema: z.ZodType<A>; label(args: A, s: LoopState): string; run(args: A, s: LoopState): Promise<ToolOutput> };

// tools/applyEdit.ts
const applyEditTool: AgentTool<ApplyEditArgs>;   // label: 'Applying 1 change' / 'Applying {n} changes'

// @vb/ops
function describeOp(op: Operation, design: Design): string;        // 'Set Headline font-size to 96px'
function describeSkipped(s: SkippedOp, design: Design): string;    // 'Skipped: Headline text is hand-edited (locked)'
```

- `apply_edit` run:
  1. `toOperations(args.ops)`, then `draft.apply(ops)`.
  2. `newErrors(touchedPages(...))`.
  3. Push skipped ops onto `state.skipped`.
  4. Return text with four sections, each omitted when empty: `Applied:` (`describeOp` lines), `Skipped:` (`describeSkipped` lines), `Invalid:` (op JSON and reason), `New layout errors:` (check messages wrapped in `untrusted(…, 'checks')`).
  5. `image: null`, `endTurn: false`.
- `commitDraft`: `applyBatch(store, projectId, { baseVersion: draft.base.version, author: 'agent', ops: draft.ops, label }, { validateBlock })`. On 409, `new Draft(rt, projectId, latest)`, re-apply the same ops once and commit against the latest version. A second 409 throws. Afterwards the draft is based on the saved design with no pending ops, so a later `commitDraft` in the same message commits only newer edits (spec 06's `export` tool commits before exporting). Emits nothing (the caller emits `ops_applied`).

- [ ] **Step 1: Write the failing tests**

```ts
test('toOperations parses valueJson and reports bad JSON as invalid', ...);
test('LlmOp and ApplyEditArgs have no optional fields', ...);
test('draft.apply keeps applied ops only; base design is unchanged', ...);
test('apply_edit with ops on unknown ids reports them under Skipped as missing; valid ops are applied', ...);
test('apply_edit on a locked field reports "hand-edited (locked)" and records it in state.skipped', ...);
test('apply_edit that makes a title overflow lists it under New layout errors; an overflow present before is not listed', ...);
test('commitDraft with no ops returns null and writes no version', ...);
test('commitDraft commits all ops of the message as one version with author agent and the label', ...);
test('commitDraft on 409 reloads and re-applies once; a user lock added meanwhile makes that op skipped', ...);
test('describeOp covers every op kind with the node name', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/edit packages/agent/src/tools packages/ops/src/describe.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: working draft, apply_edit tool and single commit"`

---

### Task 4: Read tools, `check_layout`, `undo_last_version` and the tool registry

**Files:**
- Create: `packages/schema/src/llm/agentTools.ts` (argument schemas for every tool in this spec; `ApplyEditArgs` is re-exported from `edit.ts`)
- Create: `packages/agent/src/tools/outline.ts`, `readDesign.ts`, `readPart.ts`, `checkLayout.ts`, `undoLastVersion.ts`, `registry.ts`
- Test: `packages/agent/src/tools/outline.test.ts`, `readPart.test.ts`, `checkLayout.test.ts`, `undoLastVersion.test.ts`, `registry.test.ts`

**Interfaces:**
- Consumes: `AgentTool`, `LoopState`, `ToolOutput`, `Draft` (Task 3), `measureDesign` (Task 1), `runLayoutChecks`, `untrusted` (Task 2), `store.undo`.
- Produces:

```ts
// @vb/schema llm/agentTools.ts (strict, no optional fields)
type ReadDesignArgs = {};
type ReadPartArgs = { id: string };
type CheckLayoutArgs = { pages: string[] };                                        // [] = every page
type ScreenshotArgs = { pageId: string; detail: 'low' | 'high'; hideText: boolean };   // used by Task 5
type UndoLastVersionArgs = {};

function outlineDesign(design: Design): string;
const readDesignTool: AgentTool<ReadDesignArgs>;             // label 'Reading the design'
const readPartTool: AgentTool<ReadPartArgs>;                 // label 'Looking at {node name}'
const checkLayoutTool: AgentTool<CheckLayoutArgs>;           // label 'Checking layout'
const undoLastVersionTool: AgentTool<UndoLastVersionArgs>;   // label 'Restoring the previous version'
function registerAgentTool(tool: AgentTool<any>): void;      // specs 05–06 register generate, restyle, export
function agentTools(): AgentTool<any>[];                     // registration order
function toolSpecs(tools: AgentTool<any>[]): ToolSpec[];
```

- `outlineDesign`: per page a header line `page p1 (1 of 3)`, then one line per text-bearing or named node, e.g. `n2 [title] "Headline" h1 72px $ink — "One key opens all your doors" (locked: runs)`.
  - Text is truncated to 120 characters.
  - Block nodes show `block timeline/circles 4 items`.
  - No styles beyond size and colour.
- `read_design` returns `untrusted(outlineDesign(draft.design), 'design')`.
- `read_part`:
  - Returns the node subtree from the draft as JSON with each node's `locked` fields shown, inside `untrusted(…, 'part')`.
  - A node whose own JSON (children excluded) is over 8 KB has strings longer than 200 characters cut to 200 plus `…`.
  - An unknown id returns `Part <id> not found. Use read_design to see the ids.`
- `check_layout`: `measureDesign` on the draft for the pages, then `runLayoutChecks`. Returns one line per item, `p1 error overflow n2 "Headline": <message>`, inside `untrusted(…, 'checks')`, or `No layout problems.` It does not write `checks/latest.json`, because that file describes the saved design.
- `undo_last_version`:
  - With `draft.changed`: returns `Refused: this message already changed the design; finish or ask the user to undo.`
  - Otherwise: `store.undo`, then `draft.rebase(restored)`, and emit `ops_applied { result: { version, applied: [], skipped: [], entryId: null }, author: 'agent' }`. Returns `Restored version N.`
  - With nothing to undo: `Nothing to undo.`
- The registry starts with, in order: `read_design`, `read_part`, `check_layout`, `apply_edit`, `undo_last_version`. Task 5 inserts `screenshot` after `check_layout`. Each tool's `description` is one sentence saying when to use it.

- [ ] **Step 1: Write the failing tests**

```ts
test('outline lists every named and text node with id, role, size, colour and text', ...);
test('outline marks locked fields and summarises blocks', ...);
test('read_part returns the subtree with locked fields; unknown id returns the not-found text', ...);
test('read_design and read_part wrap design text in untrusted_source', ...);
test('check_layout on the draft reports an overflow the draft introduced; with no problems says "No layout problems."', ...);
test('undo_last_version restores, rebases the draft and emits ops_applied; refuses once the draft changed', ...);
test('every tool argument schema has no optional fields', ...);
test('agentTools() returns the five tools in registration order and toolSpecs keeps names and descriptions', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/tools` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: agent read tools, layout check, undo and tool registry"`

---

### Task 5: `screenshot` tool and image handling

**Files:**
- Create: `packages/agent/src/tools/screenshot.ts`, `packages/agent/src/agent/images.ts`
- Modify: `packages/agent/src/tools/registry.ts` (register `screenshot` fourth)
- Test: `packages/agent/src/tools/screenshot.test.ts`, `packages/agent/src/agent/images.test.ts`

**Interfaces:**
- Consumes: `Measurer.screenshot` (Task 1), `serverRenderCtx` (Task 1), `renderPage` (spec 02 Task 9), `ScreenshotArgs` (Task 4), `ImagePart`, `AgentMessage` (Task 2), `AGENT_MAX_SCREENSHOTS`, `AGENT_KEEP_IMAGES`.
- Produces:

```ts
const screenshotTool: AgentTool<ScreenshotArgs>;   // label 'Looking at page {n}' (n = 1-based page position)
function trimImages(messages: AgentMessage[], keep: number): AgentMessage[];
```

- `screenshot` run:
  1. If `state.screenshots >= AGENT_MAX_SCREENSHOTS`, return `Screenshot limit reached for this message.` with `image: null`.
  2. An unknown `pageId` returns `Page <id> not found.`
  3. Otherwise render the draft page with `serverRenderCtx(rt, projectId, 'export')`, then call `measurer.screenshot(html, { hideText })`.
  4. Save the PNG with `store.writeProjectFile(projectId, \`runs/${runId}/shots/${n}-${pageId}.png\`, png)`, where `n` is the 1-based screenshot count, and increment `state.screenshots`.
  5. Return text `Screenshot of <pageId> attached below.` and `image: { png, detail, caption: pageId }`.
- The loop (Task 6) delivers each image as a **user** message right after the tool results, because user messages are the one place every OpenAI API and LangChain version accept images (the client uses the Responses API, Task 2). That message's text is `Screenshot of <pageId>:`.
- `trimImages`: keeps the last `keep` images across all messages. Each older image is removed from its message and the message text gets ` [earlier screenshot of <caption> removed]`. It returns new arrays and never mutates the input.

- [ ] **Step 1: Write the failing tests**

```ts
test('screenshot renders the draft (not the saved design): a draft colour change shows in the PNG pixels', ...);
test('screenshot saves runs/<runId>/shots/1-p1.png and returns the image with the requested detail', ...);
test('fifth screenshot in one message returns the limit text and no image', ...);
test('unknown pageId returns "Page x not found." and no image', ...);
test('trimImages keeps the latest 2 images and replaces older ones with the removed note', ...);
test('agentTools() has screenshot fourth, after check_layout', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/tools/screenshot.test.ts packages/agent/src/agent/images.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: screenshot tool with image limits"`

---

### Task 6: The agent loop

**Files:**
- Create: `packages/agent/src/agent/runAgent.ts`, `context.ts`, `prompts/chat_agent.md`
- Modify: `packages/schema/src/run.ts` (step events gain `label: z.string().optional()`; new event `{ type: 'agent_note', text: string }`), `packages/schema/src/constants.ts` (`AGENT_MAX_STEPS`, `AGENT_MAX_SCREENSHOTS`, `AGENT_KEEP_IMAGES`)
- Test: `packages/agent/src/agent/runAgent.test.ts`, `context.test.ts`, `runAgent.live.test.ts`

**Interfaces:**
- Consumes: `ModelClient.step`, `RunBudget`, `BudgetExceededError` (Task 2), `Draft`, `commitDraft`, `LoopState`, `AgentTool` (Task 3), `agentTools`, `toolSpecs` (Task 4), `trimImages` (Task 5), `describeOp`, `describeSkipped`.
- Produces:

```ts
type AgentInput = {
  projectId: string; runId: string; message: string; format: 'single' | 'carousel';
  selection: { nodeId: string; itemId?: string } | null;    // already checked to exist (Task 7)
  recentChat: { role: string; text: string }[];             // last 6
  lastCheckSummary: string | null;
  design: Design; sink: EventSink; budget: RunBudget;
};
type AgentResult = { reply: string; result: OpResult | null; stopped: 'done' | 'steps' | 'cost' | 'tool' };
function runAgent(rt: Runtime, input: AgentInput): Promise<AgentResult>;
function buildRequestMessage(input: AgentInput): string;    // context.ts
```

- `buildRequestMessage`, in this order:
  - design token names
  - the selection as `n2 [title] "Headline"` (with `item <itemId>` when set) or `none`
  - the last check summary or `none`
  - the recent chat
  - the message, last

  Design text inside it (part names, chat) goes through `untrusted()`.
- `prompts/chat_agent.md` (version 1), fixed content only:
  - role: an editor for one 1080×1350 design, working through tools
  - tool-use rules: read before editing; one `apply_edit` may hold many ops; after a visual or layout change, take a `screenshot` (low detail unless checking fine detail) and fix what looks wrong before answering; for questions, answer without editing
  - allowed `set` paths, tokens only as `$name`, typeScale steps, brand voice
  - lock rule: "Locked fields are skipped. Tell the user which parts you left alone instead of retrying."
  - "this/it" means the selection; with no selection and a request about "this", ask the user to select a part
  - final answer: 1–3 sentences on what changed and anything left open; a question back to the user is a final answer
- `runAgent` loop:
  1. Create the `Draft` and `LoopState`. The messages start as `[{ role: 'user', text: buildRequestMessage(input), images: [] }]`. `steps = 0`.
  2. Call `models.step({ node: 'chat_agent', promptVersion, budget, … }, { system, messages: trimImages(messages, AGENT_KEEP_IMAGES), tools: toolSpecs(agentTools()) })`.
  3. Append the assistant message. If it has text and tool calls, emit `agent_note { text }`.
  4. No tool calls: the text is the reply; go to step 7 with `stopped: 'done'`.
  5. For each tool call in order:
     - emit `step_started { node: name, label }`
     - validate `args` with the tool's schema; invalid args → tool result `Invalid arguments: <first issue>`; an unknown name → `Unknown tool <name>.`
     - otherwise `run`, then append the tool result
     - emit `step_done { node, ms, usd }`
     - `steps += 1`
     - after the calls, append one user message per image returned (`Screenshot of <caption>:`)
     - a tool output with `endTurn` → reply = its text, go to step 7 with `stopped: 'tool'`
  6. If `steps >= AGENT_MAX_STEPS`: append the user text `Step limit reached. Reply to the user now: what you changed and what is still open.`, make one `step` call with `tools: []`, and use its text as the reply with `stopped: 'steps'`. Otherwise go to step 2.
  7. `commitDraft(rt, draft, { label: first apply_edit summary or 'Chat edit' })`. When the result is not null, emit `ops_applied { result, author: 'agent' }`. Return.
- A `BudgetExceededError` from any `step` call stops the loop with `stopped: 'cost'`. The draft is committed and code writes the reply: `I stopped because this request reached its cost cap.`, then `Done:` with `describeOp` lines for the committed ops, then `Still open:` with the draft's remaining new layout errors. Sections with no lines are left out.
- Any other error (`ModelUnavailableError`, `ModelOutputError`, a throwing tool) propagates. Nothing is committed.

- [ ] **Step 1: Write the failing tests** (FakeChatModel with `FakeToolTurn`)

```ts
test('read_design -> apply_edit -> screenshot -> text: one commit, events step_started/step_done per tool in order, ops_applied once', ...);
test('the screenshot image arrives as a user message in the next model call', ...);
test('text alongside tool calls is emitted as agent_note', ...);
test('a model that calls tools forever stops after 8, gets one call with no tools, commits, stopped "steps"', ...);
test('invalid tool args come back as "Invalid arguments: …" and the loop continues', ...);
test('ops on a locked field: the reply comes from the model and the commit result lists the skipped op', ...);
test('429 three times after an apply_edit: ModelUnavailableError propagates and no version is written', ...);
test('budget exceeded mid-loop: draft committed, code-written reply starts "I stopped because this request reached its cost cap."', ...);
test('a tool returning endTurn ends the loop with its text as the reply', ...);   // registered test tool
test('a question with no edits commits nothing and returns result null', ...);
test('buildRequestMessage puts the message last and the selection as n2 [title] "Headline"', ...);
// live
test('live: "make this bolder" with the headline selected sets font-weight >= 700 within 8 s and under $0.02', ...);
test('live: "make the title stand out more" finishes within 8 tool calls and commits a change', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/agent` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npm run test:live -- runAgent` — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: chat agent loop with tools, screenshots and limits"`

---

### Task 7: Chat endpoint, shortcuts, event stream and chat log

**Files:**
- Create: `packages/agent/src/chat/handleMessage.ts`, `shortcuts.ts`, `events.ts`, `chatLog.ts`, `runRegistry.ts`
- Create: `apps/server/src/routes/chat.ts`
- Modify: `apps/server/src/routes/runs.ts` (add `GET /api/projects/:id/runs/:runId/shots/:name`, PNG, name must match `^\d+-[\w-]+\.png$`)
- Test: `packages/agent/src/chat/handleMessage.test.ts`, `shortcuts.test.ts`, `apps/server/src/routes/chat.test.ts`

**Interfaces:**
- Consumes: `Runtime`, `RunEvent` (spec 01 Task 4, extended in Task 6), `EventSink` (Task 3), `runAgent`, `AgentInput` (Task 6), `agentTools` (Task 4), `store.undo`.
- Produces:

```ts
type ChatInput = { projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null; format: 'single' | 'carousel'; runId: string };
type Shortcut = { kind: 'undo' } | { kind: 'stale_selection' } | { kind: 'generate' } | null;
function shortcut(input: ChatInput, design: Design): Shortcut;
function handleChatMessage(rt: Runtime, input: ChatInput, sink: EventSink): Promise<void>;
interface RunRegistry { begin(projectId: string, runId: string, kind: 'chat' | 'generate'): boolean; end(projectId: string, runId: string): void; active(projectId: string): string | null }
```

- `shortcut`, checked in this order:
  1. `/^\s*(undo|undo that|undo it)\s*[.!]?\s*$/i` → `undo`.
  2. A selection whose `nodeId` is not in the design → `stale_selection`.
  3. An empty design (only an empty root on every page) with a message longer than 3 words → `generate`.
  4. Otherwise `null`.
- `POST /api/chat` `{ projectId, message, selection, format }`:
  - If `runRegistry.active(projectId)` → 409 `{ error: 'busy', runId }`.
  - Otherwise create `runId = 'r' + Date.now().toString(36) + '-' + 4 random chars` and stream with `streamSSE`, one SSE `data:` line of JSON per `RunEvent`.
  - The run continues if the client disconnects. Events are also appended to `runs/<runId>/events.jsonl` so the Debug panel can replay them.
- `handleChatMessage`:
  1. Append the user message to `chat.jsonl` (`{ role, text, at, runId }`).
  2. Run the shortcut, if any, with no model call:
     - `undo` calls `store.undo` and emits `ops_applied` as `undo_last_version` does. The reply is `Restored version N.` or `Nothing to undo.`
     - `stale_selection` replies `Select a part on the canvas first, then ask again.`
     - `generate` runs the registered `generate` tool with a `LoopState` built from the input (its text is the reply), or replies `That isn't available yet in this prototype.` when none is registered.
  3. Otherwise call `runAgent` with a `RunBudget(COST_CAP_USD[input.format === 'carousel' ? 'carousel' : 'single'])`, the last 6 chat messages, and the summary of `checks/latest.json` (or `null`).
  4. Emit `message_delta` chunks with the reply and append the assistant message to `chat.jsonl`.
  5. Emit `cost_update` and `done`.
- Errors become `error` events with a friendly message, and the run still ends with `done`:
  - `ModelUnavailableError` → "The model did not respond; try again"
  - anything else → "Something went wrong; nothing was changed"
- The registry entry ends in a `finally`.

- [ ] **Step 1: Write the failing tests**

```ts
test('"undo that" restores the previous version with no model call', ...);
test('a selection id missing from the design replies with the select-first message and makes no model call', ...);
test('empty design and a long message without a generate tool replies "That isn\'t available yet in this prototype."', ...);
test('stream emits agent step events, message_delta, cost_update, done in order', ...);
test('second message while a run is active -> 409 busy', ...);
test('client abort mid-stream: run completes, the version is saved and chat.jsonl has the assistant reply', ...);
test('ModelUnavailableError becomes an error event with the friendly message, then done', ...);
test('shots route serves a saved PNG and rejects "../x.png"', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/chat apps/server/src/routes` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: chat endpoint with shortcuts, event stream, run registry and chat log"`

---

### Task 8: Chat panel, change cards and Debug run view

**Files:**
- Create: `apps/web/src/chat/ChatPanel.tsx`, `sse.ts`, `MessageList.tsx`, `StepList.tsx`, `ChangeCard.tsx`, `stepLabels.ts`
- Create: `apps/web/src/debug/RunTab.tsx`
- Modify: `apps/web/src/layout/ChatPanel.tsx`, `apps/web/src/debug/DebugPanel.tsx`
- Test: `apps/web/src/chat/sse.test.ts`, `apps/web/e2e/chat.spec.ts`. For the e2e test, the server starts with `VB_FAKE_MODEL=fixtures/fake-edit.json`, which makes `createRuntime` use `FakeChatModel`. Each JSON entry is either `{ "toolCalls": [...], "text": "..." }` (a `FakeToolTurn`) or a string (a final reply).

**UI:** build the panel from shadcn AI Elements patterns (`npx shadcn@latest add -c apps/web …`):
- Chat for the scrolling message list, Message for each turn
- Prompt Input for the composer (with Attachment for uploaded images)
- Reasoning/Task/Plan for the step list
- Tool for applied ops
- Suggestion for quick replies
- Confirmation for interrupts

The patterns are fed our own `RunEvent`s from `postChat`, not the AI SDK's `useChat`. The canvas itself stays the renderer's sandboxed iframe: no Tailwind inside it.

**Interfaces:**
- Produces: `postChat(body, onEvent: (e: RunEvent) => void, signal?: AbortSignal): Promise<void>` (fetch + `ReadableStream`, parsing `data:` lines; `EventSource` cannot POST).
- Step list:
  - An agent step shows its event `label` ("Reading the design", "Looking at page 2", "Applying 3 changes").
  - `agent_note` text shows muted under the current step.
  - `stepLabels` is the fallback for events without a label (generation nodes in spec 05): `brief` → "Writing the brief", `facts` → "Checking the facts", `concepts` → "Thinking of three concepts", `design` → "Concept {branch} of 3", `check` → "Checking concept {branch}", `fix` → "Fixing concept {branch}", `convert` → "Making concept {branch} editable", `export` → "Exporting".
- `ChangeCard` for `ops_applied` with author `agent` and a non-null `entryId`:
  - a list of `describeOp` lines (from `@vb/ops`)
  - skipped lines from `describeSkipped`, in muted text
  - an Undo button → `api.revertEntry(projectId, entryId)`, which reverts the whole message's change
- The selection is sent with every message. On `ops_applied`, the store reloads the design.
- `RunTab` in the Debug panel shows, for the last run:
  - the events
  - the trace table (node, model, tokens, cost, ms, prompt version) from `/api/projects/:id/runs/:runId/trace`
  - screenshot thumbnails from the `shots` route, in order
  - the total cost and time

- [ ] **Step 1: Write the failing tests**

```ts
test('sse parser handles events split across chunks', ...);
test('chat e2e with fake model: select headline, "make this bolder", steps show "Reading the design" and "Applying 1 change", change card lists the op; Undo reverts', ...);
test('Debug run tab shows one trace row per chat_agent step with cost, and the screenshot thumbnail', ...);
```

- [ ] **Step 2: Run** `npx vitest run apps/web/src/chat && npm run test:e2e -- chat` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same commands — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: chat panel with live agent steps, change cards and run debug view"`

---

### Task 9: Scenario checks and the architecture doc

**Files:**
- Create: `apps/server/test/scenarios/s11.test.ts` (fake model), `s11.live.test.ts`, `s15-chat.test.ts`
- Modify: `docs/architecture.md`. The current lines say the chat agent picks one tool per message:
  - Agent design: the "chat agent on top" bullet
  - the Chat agent tools table
  - the Framework decision row for the chat agent
  - the Model routing line
  - build step 4

  Rewrite them to the loop, its tools, `chat_agent` on the cheap tier, and a plain loop for chat, with LangGraph for generation. Link the design doc.
- Test: those scenario files

- [ ] **Step 1: Write the tests**

```ts
test('S11: hand-edited title is unchanged after "make all text punchier"; the card lists it as skipped', async () => {
  // user setRuns on n2 (auto-locks runs); fake model: read_design, then apply_edit with setRuns for n2 and n7, then a reply
  // n2 skipped locked, n7 applied, one version
});
test('S11 live: same flow with the real cheap model', ...);
test('S15 (chat part): runs containing "<script>alert(1)</script>" render escaped; Debug JSON with a <script> tag node is rejected (tag not allowed)', ...);
```

- [ ] **Step 2: Run** `npx vitest run apps/server/test/scenarios && npm run test:live -- s11` — Expected: PASS.
- [ ] **Step 3: Update** `docs/architecture.md` as listed above.
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** — `git add visual-builder && git commit -m "visual-builder: step 4 scenario tests and chat agent loop in the architecture doc" -- visual-builder/`

---

## Done when

In the app:
- Selecting a part and typing "make this bolder" applies a change card with Undo in under 8 seconds.
- "Make the title stand out more" shows the agent reading, editing and looking at a screenshot before it answers.
- Hand-edited fields are skipped and reported.
- Every model call and screenshot appears in the Debug run view with tokens, cost and time.
- `npm test`, `npm run typecheck` and the S11 tests pass.
