# Spec 04: Agent foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Server-side measuring with Playwright, an OpenAI model client that records every call's tokens, cost and time, a chat endpoint that streams events, and a chat agent that routes each message to `edit_selection`, `edit_design`, `explain` or `undo`, applying edits through `ops` with locks reported.

**Architecture:** `@vb/agent` exposes a `Runtime` (store, brand, icons, measurer, model client, prompts) that the server creates once. A chat message is a run: the router (one cheap structured-output call, with code shortcuts) picks a tool from a registry. Edit tools ask the cheap model for operations, dry-run them in memory, render and measure the affected pages, retry once if they introduced new layout errors, then commit through `applyBatch` as `author: 'agent'`.

**Tech Stack:** `playwright` (Chromium), `pixelmatch`, `pngjs`, `@langchain/openai`, `@langchain/core`, Hono `streamSSE`.

**Spec:** `docs/architecture.md` (Agent design: chat agent tools, prompts and structured outputs, model routing, failure handling; Build decisions 1, 6, 8). Global constraints: `specs/README.md`. Interfaces from specs 01–03.

## Global Constraints

All of `specs/README.md` § Global constraints, plus:
- OpenAI only, through `@langchain/openai`. Model names and prices are read from `workspace/models.json`; code never hardcodes a model name. When filling `models.json`, check OpenAI's current model list and pricing pages, and record the date in a `"checkedAt"` field.
- All model-output schemas live in `packages/schema/src/llm/` and pass `findOptionalFields(schema) === []` (spec 01 Task 4).
- Prompts live in `prompts/<node>.md` with a first-line header `<!-- version: <n> | date: <YYYY-MM-DD> | change: <text> -->`. The trace records the version. Fixed content (rules, allow-list, brand kit) comes first and per-request content last, so OpenAI's prompt caching applies.
- Tests that call OpenAI are named `*.live.test.ts` and run only with `npm run test:live`. Every other test uses `FakeChatModel` (Task 2).
- The chat agent never writes files or designs directly: designs change only through `applyBatch` (spec 01 Task 5).

## Review Focus

1. **A chat message arrives while another run is active on the same project.** Expect a 409 `{ error: 'busy' }` and nothing queued silently. Test in Task 3.
2. **The browser disconnects mid-stream.** Expect the run to finish and save its result; the next page load shows the new version and the chat log entry. Test in Task 3.
3. **The model returns ops for node ids that do not exist** (hallucinated ids). Expect them reported as skipped `missing` in the change card, with the valid ops applied. Test in Task 6.
4. **OpenAI returns 429 or times out.** Expect 2 retries with backoff (1 s, 3 s), then a chat error message "The model did not respond; try again", and no partial edit. Test in Task 2.
5. **The user's selection points at a node that was deleted by an undo meanwhile.** Expect the edit to fall back to asking "Select a part first" rather than editing something else. Test in Task 7.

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

### Task 2: Model client, models.json, prompts, costs and traces

**Files:**
- Create: `packages/agent/src/models/client.ts`, `retry.ts`, `cost.ts`, `budget.ts`, `fake.ts`
- Create: `packages/agent/src/prompts/loader.ts`, `untrusted.ts`
- Create: `packages/agent/src/trace/trace.ts`
- Create: `workspace/models.json`
- Create: `apps/server/src/routes/runs.ts` (`GET /api/runs/:runId/trace`)
- Test: `packages/agent/src/models/client.test.ts`, `cost.test.ts`, `prompts/loader.test.ts`, `untrusted.test.ts`, `trace/trace.test.ts`, `models/client.live.test.ts`

**Interfaces:**
- Consumes: `ModelsConfig`, `CostEntry` (spec 01 Task 4), `MODEL_RETRIES`, `MODEL_TIMEOUT_MS`.
- Produces:

```ts
type CallCtx = { runId: string; projectId: string; node: string; branch?: string; budget?: RunBudget; promptVersion: string };
interface ModelClient {
  structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: { png: Buffer; detail: 'low' | 'high' }[] }): Promise<{ data: T; cost: CostEntry }>;
  text(ctx: CallCtx, args: { system: string; user: string; onDelta?: (t: string) => void }): Promise<{ text: string; cost: CostEntry }>;
  embed(ctx: CallCtx, texts: string[]): Promise<{ vectors: number[][]; cost: CostEntry }>;
}
type ChatFactory = (tier: ModelsConfig['tiers'][keyof ModelsConfig['tiers']]) => BaseChatModel;
function createModelClient(opts: { config: ModelsConfig; trace: TraceSink; apiKey?: string; chatFactory?: ChatFactory; embedImpl?: (texts: string[]) => Promise<number[][]> }): ModelClient;
class RunBudget { constructor(capUsd: number); add(c: CostEntry): void; get totalUsd(): number; get exceeded(): boolean }
class BudgetExceededError extends Error {}   class ModelOutputError extends Error {}   class ModelUnavailableError extends Error {}
function costUsd(tier: TierConfig, usage: { input: number; cachedInput: number; output: number }): number;
class FakeChatModel /* BaseChatModel */ { constructor(responses: (string | object | Error)[]) }   // returns queued outputs in order; records prompts

interface PromptLoader { load(node: string): { version: string; text: string }; fill(text: string, vars: Record<string, string>): string }  // fill throws on a missing {{var}}
function createPromptLoader(dir: string): PromptLoader;
function untrusted(text: string, label: string): string;   // '<untrusted_source id="label">…</untrusted_source>' with inner '</untrusted_source' escaped

interface TraceSink { write(projectId: string, runId: string, entry: TraceEntry): Promise<void> }
type TraceEntry = { at: string; node: string; branch?: string; promptVersion: string; model: string; system: string; user: string; output: unknown;
  inputTokens: number; cachedInputTokens: number; outputTokens: number; usd: number; ms: number; error?: string; attempt: number };
function fileTraceSink(store: Storage): TraceSink;   // appends to projects/<id>/runs/<runId>/trace.jsonl
```

- `workspace/models.json`: tiers `strong`, `cheap`, `vision`, plus `embedding` with model names and per-million-token prices from OpenAI's pricing page, and `checkedAt`. `nodes` maps:
  - `brief`, `facts`, `concepts`, `design`, `design_page`, `fix`, `fallback`, `restyle`, `split` → `strong`
  - `route`, `edit_selection`, `edit_design`, `explain`, `claim_check` → `cheap`
  - `visual_review`, `library_import` → `vision`
- `structured`:
  1. Look up the tier from `config.nodes[ctx.node]`; an unknown node throws.
  2. If the budget is exceeded, throw `BudgetExceededError` before calling.
  3. Use `ChatOpenAI({ model, timeout: 60000, maxRetries: 0 })` and `withStructuredOutput(schema, { name: schemaName, method: 'jsonSchema', strict: true, includeRaw: true })`. Images go in as `image_url` content parts with base64 PNG data URLs.
  4. Retry on 429, 5xx and timeouts: 2 retries, waiting 1000 ms and then 3000 ms. After that, throw `ModelUnavailableError`.
  5. On a parse or validation failure: one repair call with the validation error appended to the user message. Then throw `ModelOutputError`.
  6. Usage comes from `raw.usage_metadata` (`input_tokens`, `output_tokens`, `input_token_details.cache_read`).
  7. Every attempt writes a trace entry; the final cost is added to the budget.
- `costUsd = ((input − cached) × inputPerMTok + cached × cachedInputPerMTok + output × outputPerMTok) / 1e6`, rounded to 6 decimals.

- [ ] **Step 1: Write the failing tests**

```ts
test('structured returns parsed data and a CostEntry with tokens from usage_metadata', ...);   // FakeChatModel
test('invalid output triggers exactly one repair call carrying the validation error, then succeeds', ...);
test('two invalid outputs -> ModelOutputError', ...);
test('429 twice then success: 3 attempts, waits 1000 and 3000 ms (fake timers)', ...);
test('three 429s -> ModelUnavailableError', ...);
test('exceeded budget throws BudgetExceededError without calling the model', ...);
test('unknown node name throws', ...);
expect(costUsd({ inputPerMTok: 2, cachedInputPerMTok: 0.5, outputPerMTok: 8 } as any, { input: 1_000_000, cachedInput: 500_000, output: 100_000 })).toBe(2.05);
test('prompt loader parses version header and fill throws on missing var', ...);
test('untrusted escapes a closing tag inside the text', ...);
test('trace entries append one JSON object per line', ...);
// live
test('live: cheap tier returns a structured { ok: boolean } and cost > 0', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: OpenAI model client with retries, costs, budget, prompts and traces"`.

---

### Task 3: Chat endpoint, event stream and chat log

**Files:**
- Create: `packages/agent/src/chat/handleMessage.ts`, `events.ts`, `tools.ts` (registry), `chatLog.ts`, `runRegistry.ts`
- Create: `apps/server/src/routes/chat.ts`
- Test: `packages/agent/src/chat/handleMessage.test.ts`, `apps/server/src/routes/chat.test.ts`

**Interfaces:**
- Consumes: `Runtime`, `RunEvent` (spec 01 Task 4).
- Produces:

```ts
interface EventSink { emit(e: RunEvent): void }
type ChatInput = { projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null; format: 'single' | 'carousel'; runId: string };
type ToolContext = { rt: Runtime; input: ChatInput; sink: EventSink; budget: RunBudget; design: Design; instruction: string };
type ChatTool = { name: ToolName; run(ctx: ToolContext): Promise<{ reply: string }> };
type ToolName = 'generate' | 'edit_selection' | 'edit_design' | 'restyle' | 'explain' | 'export' | 'undo' | 'clarify';
function registerTool(tool: ChatTool): void; function getTool(name: ToolName): ChatTool | undefined;
function handleChatMessage(rt: Runtime, input: ChatInput, sink: EventSink): Promise<void>;
interface RunRegistry { begin(projectId: string, runId: string, kind: 'chat' | 'generate'): boolean; end(projectId: string, runId: string): void; active(projectId: string): string | null }
```

- `POST /api/chat` `{ projectId, message, selection, format }`: if `runRegistry.active(projectId)` → 409 `{ error: 'busy', runId }`. Otherwise it creates `runId = 'r' + Date.now().toString(36) + '-' + 4 random chars` and streams with `streamSSE`, one SSE `data:` line of JSON per `RunEvent`.
- The run continues if the client disconnects. Events are also appended to `runs/<runId>/events.jsonl` so the Debug panel can replay them.
- `handleChatMessage`:
  1. Append the user message to `chat.jsonl` (`{ role, text, at, runId }`).
  2. Emit `step_started { node: 'route' }`; route (Task 4); emit `step_done`.
  3. Run the tool.
  4. Emit `message_delta` chunks with the reply and append the assistant message.
  5. Emit `cost_update` and `done`.
- Errors become `error` events with a friendly message (`ModelUnavailableError` → "The model did not respond; try again"; `BudgetExceededError` → "Cost cap reached for this request").
- Unregistered tools reply "That isn't available yet in this prototype."

- [ ] **Step 1: Write the failing tests**

```ts
test('stream emits step_started route, step_done, message_delta, cost_update, done in order', ...);
test('second message while a run is active -> 409 busy', ...);
test('client abort mid-stream: run completes and chat.jsonl has the assistant reply', ...);
test('unregistered tool replies "That isn\'t available yet in this prototype."', ...);
test('ModelUnavailableError becomes an error event with the friendly message', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: chat endpoint with event stream, run registry and chat log"`.

---

### Task 4: Router

**Files:**
- Create: `packages/schema/src/llm/route.ts`, `packages/agent/src/chat/router.ts`, `prompts/route.md`
- Test: `packages/agent/src/chat/router.test.ts`, `router.live.test.ts`

**Interfaces:**
- Produces: `RouteLlm = { tool: ToolName; instruction: string; reply: string | null }` (strict; `reply` used only by `clarify`), and `route(rt, ctx: { message: string; selectionSummary: string | null; recentChat: { role: string; text: string }[]; hasContent: boolean; lastCheckSummary: string | null; runId: string; projectId: string }): Promise<RouteLlm>`.
- Code shortcuts before the model:
  - `/^\s*(undo|undo that|undo it)\s*[.!]?\s*$/i` → `undo`.
  - An empty design (only an empty root on every page) with a message longer than 3 words → `generate`.
- Prompt rules (written in `prompts/route.md`):
  - a change to "this/it/the selected" with a selection → `edit_selection`
  - a change to many parts ("all titles", "every page") → `edit_design`
  - style mood words ("calmer", "more playful") → `restyle`
  - questions about the design or checks → `explain`
  - new ideas, notes or links → `generate`
  - export requests → `export`
  - otherwise `clarify` with one short question
- The last 6 chat messages are included.

- [ ] **Step 1: Write the failing tests** (FakeChatModel for the model path)

```ts
test('"undo that" routes to undo without a model call', ...);
test('empty design and a long message routes to generate without a model call', ...);
test('model output is returned as-is for other messages', ...);
test('RouteLlm has no optional fields', () => expect(findOptionalFields(RouteLlm)).toEqual([]));
// live: table of 12 messages with expected tools, at least 11/12 correct
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: chat router"`.

---

### Task 5: `explain` and `undo` tools

**Files:**
- Create: `packages/agent/src/tools/explain.ts`, `undo.ts`, `outline.ts`, `prompts/explain.md`
- Test: `packages/agent/src/tools/explain.test.ts`, `undo.test.ts`, `outline.test.ts`

**Interfaces:**
- `outlineDesign(design: Design): string` is created here (rules in Task 8, which reuses it).
- `explain` reads `checks/latest.json`, a compact design outline (`outlineDesign`) and the last trace's node, cost and time summary. It calls `models.text` on node `explain`, streaming `onDelta` into `message_delta` events. Answers cite part names and pixel numbers from the check report.
- `undo` calls `store.undo`; with nothing to undo it replies "Nothing to undo." Otherwise it emits `ops_applied { result: { version, applied: [], skipped: [], entryId: null }, author: 'agent' }` so the canvas reloads, and replies "Restored version N."

- [ ] **Step 1: Write the failing tests**

```ts
test('explain passes the failing check message into the prompt and streams the reply', ...);
test('undo with history emits ops_applied and replies "Restored version 1."', ...);
test('undo without history replies "Nothing to undo."', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: explain and undo chat tools"`.

---

### Task 6: Agent edit core: model ops, dry run, retry, commit

**Files:**
- Create: `packages/schema/src/llm/edit.ts`, `packages/agent/src/edit/toOperations.ts`, `dryRun.ts`, `applyAgentEdit.ts`
- Create: `packages/ops/src/describe.ts` (in `@vb/ops` so the web app can use it too)
- Test: `packages/agent/src/edit/toOperations.test.ts`, `applyAgentEdit.test.ts`, `packages/ops/src/describe.test.ts`

**Interfaces:**
- Consumes: `apply`, `applyBatch`, `validateBlockData`, `measureDesign`, `runLayoutChecks`.
- Produces:

```ts
// strict model schema
type LlmOp =
  | { op: 'set'; id: string; path: string; valueJson: string }
  | { op: 'setRuns'; id: string; runs: { text: string; mark: 'primary' | 'accent' | null; bold: boolean | null; italic: boolean | null }[] }
  | { op: 'delete'; id: string }
  | { op: 'move'; id: string; parentId: string; afterId: string | null }
  | { op: 'setToken'; name: string; value: string }
  | { op: 'blockItem'; id: string; path: string; action: 'add' | 'remove' | 'move'; itemId: string | null; itemJson: string | null; afterId: string | null };
type LlmEditOutput = { summary: string; ops: LlmOp[] };

function toOperations(ops: LlmOp[]): { ops: Operation[]; invalid: { op: LlmOp; reason: string }[] };
function dryRun(rt: Runtime, projectId: string, design: Design, ops: Operation[]):
  Promise<{ outcome: ApplyOutcome; newErrors: CheckItem[]; pages: string[] }>;   // errors present after but not before, on pages touched
function applyAgentEdit(rt: Runtime, args: { projectId: string; design: Design; attempt: (feedback: string | null) => Promise<LlmEditOutput>; label: string; runId: string; sink: EventSink }):
  Promise<{ result: OpResult; remainingErrors: CheckItem[]; summary: string }>;
// in @vb/ops
function describeOp(op: Operation, design: Design): string;   // 'Set Headline font-size to 96px'
function describeSkipped(s: SkippedOp, design: Design): string;   // 'Skipped: Headline text is hand-edited (locked)'
```

- `applyAgentEdit`:
  1. `attempt(null)`, `toOperations`, `dryRun`.
  2. If there are `newErrors`, call `attempt(feedback)` once, where `feedback` lists the error messages and the invalid ops, and dry-run again. The second attempt is used even if it still has errors (they go into `remainingErrors`).
  3. Commit with `applyBatch(..., { baseVersion: design.version, author: 'agent', label })`. On a 409, reload the design and re-apply the same ops once.
  4. Emit `ops_applied` with the result.
- Pages touched: pages containing any op's target node, or every page for `setToken`.

- [ ] **Step 1: Write the failing tests**

```ts
test('toOperations parses valueJson and reports bad JSON as invalid', ...);
test('ops on unknown ids come back skipped missing; valid ops still commit', ...);
test('locked field op is skipped and described as hand-edited', ...);
test('first attempt adds an overflow -> second attempt called with the overflow message in feedback', ...);
test('409 on commit reloads and re-applies once', ...);
test('describeOp covers every op kind with the node name', ...);
test('LlmEditOutput has no optional fields', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: agent edit core with dry run, retry and lock reporting"`.

---

### Task 7: `edit_selection` tool

**Files:**
- Create: `packages/agent/src/tools/editSelection.ts`, `prompts/edit_selection.md`
- Test: `packages/agent/src/tools/editSelection.test.ts`, `editSelection.live.test.ts`

**Interfaces:**
- Consumes: `applyAgentEdit` (Task 6).
- Input to the model, in this order:
  1. Fixed rules: allowed `set` paths, tokens only as `$name`, typeScale steps, brand voice.
  2. The design token names.
  3. The selected node subtree as JSON, with `locked` shown and each node capped at 8 KB.
  4. The instruction.
- No selection, or a selection id not found in the current design → reply "Select a part on the canvas first, then ask again." with no model call.
- Selection with `itemId` → the subtree is the block node, and the prompt names the item.

- [ ] **Step 1: Write the failing tests**

```ts
test('no selection replies with the select-first message and makes no model call', ...);
test('deleted selection id behaves like no selection', ...);
test('prompt contains the subtree JSON and lists locked fields', ...);
// live: "make this bolder" on a selected headline sets font-weight >= 700 within 8 s and under $0.02
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: edit_selection tool"`.

---

### Task 8: `edit_design` tool and design outline

**Files:**
- Create: `packages/agent/src/tools/editDesign.ts`, `prompts/edit_design.md`
- Modify: `packages/agent/src/tools/outline.ts` (Task 5) if the rules below need more than Task 5 built
- Test: `packages/agent/src/tools/outline.test.ts` (extend), `editDesign.test.ts`

**Interfaces:**
- Produces: `outlineDesign(design: Design): string`. Per page, it lists one line per text-bearing or named node: `n2 [title] "Headline" h1 72px $ink — "One key opens all your doors" (locked: runs)`, with text truncated to 120 characters. Block nodes show `block timeline/circles 4 items`. It never includes styles beyond size and colour.
- `edit_design` sends the outline plus the instruction (node `edit_design`) and uses `applyAgentEdit`.

- [ ] **Step 1: Write the failing tests**

```ts
test('outline lists every named and text node with id, role, size, colour and text', ...);
test('outline marks locked fields', ...);
test('edit_design passes the outline, applies ops and reports skipped locked nodes', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: edit_design tool and design outline"`.

---

### Task 9: Chat panel, change cards and Debug run view

**Files:**
- Create: `apps/web/src/chat/ChatPanel.tsx`, `sse.ts`, `MessageList.tsx`, `StepList.tsx`, `ChangeCard.tsx`, `stepLabels.ts`
- Create: `apps/web/src/debug/RunTab.tsx`
- Modify: `apps/web/src/layout/ChatPanel.tsx`, `apps/web/src/debug/DebugPanel.tsx`
- Test: `apps/web/src/chat/sse.test.ts`, `apps/web/e2e/chat.spec.ts` (server started with a fake model: `VB_FAKE_MODEL=fixtures/fake-edit.json` makes `createRuntime` use `FakeChatModel` with those responses)

**UI:** build the panel from shadcn AI Elements patterns (`npx shadcn@latest add -c apps/web …`): Chat for the scrolling message list, Message for each turn, Prompt Input for the composer (with Attachment for uploaded images), Reasoning/Task/Plan for the step list, Tool for applied ops, Suggestion for quick replies, Confirmation for interrupts. The patterns are fed our own `RunEvent`s from `postChat`, not the AI SDK's `useChat`. The canvas itself stays the renderer's sandboxed iframe: no Tailwind inside it.

**Interfaces:**
- Produces: `postChat(body, onEvent: (e: RunEvent) => void, signal?: AbortSignal): Promise<void>` (fetch + `ReadableStream`, parsing `data:` lines; `EventSource` cannot POST).
- `stepLabels`: `route` → "Reading your message", `brief` → "Writing the brief", `facts` → "Checking the facts", `concepts` → "Thinking of three concepts", `design` → "Concept {branch} of 3", `check` → "Checking concept {branch}", `fix` → "Fixing concept {branch}", `convert` → "Making concept {branch} editable", `export` → "Exporting".
- `ChangeCard` for `ops_applied` with author `agent`: a list of `describeOp` lines (from `@vb/ops`), skipped lines from `describeSkipped` in muted text, and an Undo button → `api.revertEntry(entryId)`.
- The selection is sent with every message. On `ops_applied`, the store reloads the design.
- `RunTab` in the Debug panel shows, for the last run: the events, the trace table (node, model, tokens, cost, ms, prompt version) from `/api/runs/:runId/trace`, and the total cost and time.

- [ ] **Step 1: Write the failing tests**

```ts
test('sse parser handles events split across chunks', ...);
test('chat e2e with fake model: select headline, "make this bolder", change card lists the op; Undo reverts', ...);
test('Debug run tab shows the trace row for edit_selection with cost', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), commit `"visual-builder: chat panel with streaming steps, change cards and run debug view"`.

---

### Task 10: Scenario checks for this step

**Files:**
- Create: `apps/server/test/scenarios/s11.test.ts` (fake model), `s11.live.test.ts`, `s15-chat.test.ts`
- Test: those files

- [ ] **Step 1: Write the tests**

```ts
test('S11: hand-edited title is unchanged after "make all text punchier"; the card lists it as skipped', async () => {
  // user setRuns on n2 (auto-locks runs); fake model returns setRuns for n2 and n7; n2 skipped locked, n7 applied
});
test('S11 live: same flow with the real cheap model', ...);
test('S15 (chat part): runs containing "<script>alert(1)</script>" render escaped; Debug JSON with a <script> tag node is rejected (tag not allowed)', ...);
```

- [ ] **Step 2: Run**

Run: `npx vitest run apps/server/test/scenarios && npm run test:live -- s11`
Expected: PASS.

- [ ] **Step 3: Commit** — `git add visual-builder && git commit -m "visual-builder: step 4 scenario tests" -- visual-builder/`

---

## Done when

In the app, selecting a part and typing "make this bolder" applies a change card with Undo in under 8 seconds; hand-edited fields are skipped and reported; every model call appears in the Debug run view with tokens, cost and time; `npm test`, `npm run typecheck` and the S11 tests pass.
