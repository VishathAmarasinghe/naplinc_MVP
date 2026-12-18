# Agentic visual builder: R&D prototype architecture

Dec 18, 2026 · @Vishath Amarasinghe

## Purpose and scope

This is an R&D prototype, not a product: one screen, files on disk, no accounts and no database. Its only job is to prove, across many scenarios, that the approach works and that every gap found earlier is actually fixed.

**Questions it must answer:**

1. Can an agent turn an idea or rough notes into designs worth posting, without a human fixing each one?
2. Do those designs stay fully editable, by hand and by chat, without breaking?
3. Does every fix in the gap tracker hold up when tested on purpose?
4. What does one request cost, and how long does it take?

**Go decision for the next phase:** every gap in the tracker passes its scenario, and at least 14 of 20 inputs in the scenario set produce one design that could be posted unchanged.

**Targets.** These are the R&D hypotheses the batch runner measures; missing one is a finding to explain, not an automatic failure, except where marked hard.

| Measure | Target | Measured by |
| --- | --- | --- |
| Inputs with at least one concept postable unchanged | 14 of 20 or more (hard) | Blind human scoring in the batch report |
| Unsupported claims that reach export | 0 (hard) | Claim check vs human review of S2–S5 |
| Converter round-trip difference | Under 0.1% of pixels per page (hard) | S9, `pixelmatch` |
| Export vs canvas difference | Under 0.1% of pixels per page (hard) | S16 |
| First concept visible in chat | Under 75 seconds | `trace.jsonl` timestamps |
| All three concepts ready | Under 3 minutes | `trace.jsonl` |
| Chat edit applied (selection) | Under 8 seconds | `trace.jsonl` |
| Canvas edit to redraw with layout checks | Under 300 ms per page | Browser performance marks |
| PNG export per page | Under 5 seconds | Server timing |
| Model cost per single-post generation (3 concepts, fixes included) | Under US$0.60; hard cap US$1.00 per run | `CostEntry` totals |
| Model cost per carousel generation (3 covers, then 1 full carousel) | Provisional: under US$1.50; hard cap US$2.50 per run; revised after the first measured runs in build step 5 | `CostEntry` totals |
| Model cost per chat edit | Under US$0.02 | `CostEntry` totals |
| Fix rounds needed | Average under 1 per concept | `CheckReport` history |

**In scope:** single post and carousel (up to 8 pages) at 1080×1350, three concepts per request, smart blocks, images, icons and backgrounds, a reference library, canvas editing, chat editing, versions as files, PNG and PDF export, a batch runner that repeats scenarios without the UI.

**Not in scope:** accounts, database, hosting, LinkedIn posting, scheduling, payments, teams, mobile, polish beyond what testing needs. LinkedIn features come from a separate app connected after R&D.

## Build decisions (Dec 18, 2026)

These decisions settle questions left open in the first draft. Where an older line below disagrees, this section wins.

1. **Model provider: OpenAI for now** through `@langchain/openai`, with strong, cheap and vision tiers in `models.json`. Model-output schemas live apart from storage schemas (`packages/schema/src/llm/`) because OpenAI strict structured outputs need every field present: optional fields are `.nullable()`. Prompts put fixed content (rules, allow-list, brand kit) first and per-run content last, so OpenAI's automatic prompt caching applies.
2. **Convert first, then check.** Each concept branch runs `design → convert → check → fix → convert → check …`. Checks run on `render(design)`, exactly what the user sees; check messages name node ids and `data-name`s; claims link to node ids; the round trip runs every round. `fix` rewrites only the HTML of failing pages.
3. **Two rule sets.** The allow-list governs model HTML only (prompt, sanitiser, converter) and the `style` of nodes arriving through ops. Renderer output is trusted code: it may use `<img>`, `<style>`, `filter` and `object-position`. The canvas iframe is `sandbox="allow-same-origin"` without `allow-scripts`, with a CSP allowing only local images and fonts; the parent page reads and edits the iframe DOM directly.
4. **Round-trip baseline.** A = sanitised model HTML with icon, image and block placeholders drawn by the same renderer functions; B = `render(toDesign(html))`. The difference measures only what the converter loses.
5. **Claims.** The model tags text with `data-fact="f3,f5"`; the converter turns tags into `claims[]` by node id. Each sentence gets a code check (every number must match an approved fact's number) and a cheap-model check against the fact's quote. `Claim.kind` is `factual` or `opinion`; opinions and calls to action never block export. Changing a node's runs resets its claim to `unchecked`; export is blocked while any factual claim is `unsupported` or `unchecked`.
6. **One measuring script.** `measurePage(document) → PageMeasurement` is written once, self-contained, and run by the browser on the iframe and by Playwright through `page.evaluate`. Check functions are pure: `(design, page, measurement, brand) → CheckItem[]`. Contrast over photos needs real pixels and runs on the server only; the live badge shows an estimate and labels it.
7. **Carousels: three covers, one carousel.** For a carousel, each concept produces its cover and page plan; the user picks a cover; only the chosen concept is built in full: page 2 against the cover, then the remaining pages in parallel with cover and page 2 as style examples. Batch mode builds all three.
8. **Undo has three meanings.** Toolbar undo/redo moves a pointer through `versions/` (a new edit after undo clears redo). A change card's Undo applies that batch's inverse ops as a new version; an inverse op whose field changed since is skipped as `conflict`. Restoring a version writes a copy as a new version. History is never deleted.
9. **Naming.** The node is `pick_library` everywhere, with `closeness` (default `loose`). Concept strategies are a pool of five; each run uses three different ones, checked by code.
10. **Similarity** uses a local CLIP model through `@huggingface/transformers` (OpenAI embeddings are text-only) plus a layout-overlap score from measured boxes; thresholds come from S21.
11. **SVG text** is for short decorative labels only (one run, no marks, max 4 words); numbers and facts are always HTML text. `tspan` is dropped. The converter prefixes ids inside `defs` with the owning node id and rewrites every `url(#…)` that points to them.
12. **Sanitiser.** A custom allow-list walker on `parse5` replaces DOMPurify: DOMPurify cannot filter CSS properties or report each removal, and both are needed. The sandboxed, script-free iframe is the second layer.
13. **Images.** The stored preview is at most 2160px on its longest side (not 1080px), so zoom up to 2× stays sharp; canvas and export use the same preview file, so export fidelity compares identical pixels. The original is kept for the blur warning and reprocessing.
14. **Marks.** `accent` draws the words in the accent colour; `primary` draws them in a highlight box (accent background, `on-accent` text).
15. **Location.** The prototype lives in `visual-builder/` inside the naplinc repository (no separate repo). Build specs are in `visual-builder/specs/`.
16. **Chat edits move to HTML later (decided Dec 18, 2026, deferred).** After spec 05's converter exists, the chat agent reads a page as HTML/CSS and edits it with find-and-replace (`read_html`, `edit_html`). Code sanitises the result, converts it back to JSON keeping node ids, and turns the difference into ordinary ops, so locks, Undo, change cards and the design review stay as they are. `apply_edit` stays for theme colours, images, smart block contents, pages and format. Until then chat edits use `apply_edit` only. Design: `docs/superpowers/specs/2026-12-18-agent-html-editing-design.md`; plan: spec 05b.

## The screen

Everything happens on one page: the canvas on the left shows and edits the design, and the chat on the right is where the agent works and reports what it did.

**Canvas (left, about 60% of the width)**

- The current page of the design, drawn as real HTML in a sandboxed iframe, scaled to fit.
- Page strip under it for carousels; click to switch, drag to reorder.
- A slim toolbar: undo, redo, select parent, free move, delete, colour, text size, export.
- Live check badge: green when all layout checks pass, red with the problem when one fails.

**Chat (right, about 40%)**

- The user types ideas, notes, links and edit requests.
- The agent streams its steps as it works: “Writing the brief”, “Concept 2 of 3”, “Fixing overflow on page 3”.
- Concepts appear as three thumbnails; clicking one loads it on the canvas.
- The current canvas selection is sent with each message, so “make this bolder” acts on the selected part.
- Each agent change shows as a small card listing the operations it applied, with an Undo button.
- A collapsible **Debug** panel shows the brief, facts, check reports, cost and time for the last run. This is the main R&D view.

**Top bar:** project picker (a folder on disk), new project, and a scenario picker that loads a saved test input.

## Feature list

The prototype must have all 49 features below; each id is referenced by specs, tests and the gap tracker. Features marked Later are kept out of the build but reserved in the schema.

| Id | Feature | Must do | Test |
| --- | --- | --- | --- |
| F01 | Input | Accept pasted notes, a link or a short idea; choose single post or carousel | S1–S3 |
| F02 | Link fetching | Fetch with size and time limits; if it fails, ask the user to paste the text | S3 |
| F03 | One question | Ask at most one question when the input lacks a personal angle or a number; can be skipped | S1 |
| F04 | Brief review | Show audience, core message and facts with quotes and sources; user can edit or remove facts before design | S2, S3 |
| F05 | Source conflicts | Detect facts that disagree; prefer the original source; flag the conflict | S4 |
| F06 | Three concepts | Three ideas with different strategies, one line each, avoiding listed clichés | S1 |
| F07 | More concepts | “Three more” makes new concepts from the same brief | S1 |
| F08 | Concept delivery | Thumbnails stream into chat as each finishes; clicking loads it on the canvas | S1 |
| F09 | Free design | HTML/SVG with named parts, theme tokens, inline styles only, fixed 1080×1350 canvas | S9 |
| F10 | Smart-block design | Charts, timelines and diagrams written as block JSON, laid out by code | S2, S19 |
| F11 | Carousels | Up to 8 pages: cover, content pages, closing page; shared type scale and colours | S6 |
| F12 | Highlighted words | Headline and text split into runs; marks `primary` and `accent` | S1, S11 |
| F13 | Reference-guided design | Pick 3–5 references, write a borrow plan with a new idea, check similarity | S21 |
| F14 | Brand kit | Colours, fonts, type scale, brand name and source label applied to every design | S6, S13 |
| F15 | Sanitising | Allow-list validation; unsafe or unsupported parts removed and listed | S15 |
| F16 | Layout checks | Overflow, 64px margins, overlap, 22px minimum body text, 4.5:1 contrast; messages give exact pixels and part names | S7, S10 |
| F17 | Claim check | Every sentence checked against quoted source; export blocked while a claim is unsupported; source shown beside the claim | S2–S5 |
| F18 | Visual review and fix | Vision model reviews the render; up to 2 fix rounds; then fall back to a smart block | S1, S8 |
| F19 | Auto-fit | Shrink the longest text first, never below the minimum; otherwise propose splitting the page | S7, S10 |
| F20 | Round-trip check | HTML → JSON → HTML pixel comparison for every converted design | S9 |
| F21 | Selection | Click selects the named group; double-click goes inside; Select parent; selection box overlay | S12 |
| F22 | Text editing | Inline typing with runs; toggle highlight on selected words; Enter saves, Escape cancels | S11 |
| F23 | Text style | Size steps; colour by theme token or custom; fonts from the brand kit only | S13 |
| F24 | Reorder | Drag within a layout with a drop indicator; arrow keys move one step | S12 |
| F25 | Free move | Detach to a fixed position with snapping to margins and centre lines; spacer left behind; width handle; Back to layout | S12 |
| F26 | History | Delete, undo, redo, list of versions | S12 |
| F27 | Theme | Edit a token or switch theme; all linked parts change, including dark and light variants | S13 |
| F28 | Smart-block editing | Add, remove and reorder items; switch design; edit chart numbers; change icons | S19 |
| F29 | Pages | Page strip: add, duplicate, delete and reorder carousel pages | S6 |
| F30 | Live checks | Badge shows the first failing check; Auto-fit button when overflow is the problem | S10 |
| F31 | Debug JSON | View selected node, page JSON, generated HTML and last operation; edit JSON and apply with validation | S22 |
| F32 | Chat edit | Instruction applies to the current selection; agent returns operations; change card with Undo | S11 |
| F33 | Locks | Hand-edited fields are protected; the agent reports any change it skipped | S11 |
| F34 | Restyle request | “Make it more playful” redesigns from the same content as a new version; the old one is kept | S20 |
| F35 | Image upload | Fix rotation, remove location data, make a preview copy, store in `assets/` | S14 |
| F36 | Crop and frame | Drag to reposition, zoom, frame ratio, shapes (rectangle, rounded, oval, arch), flip | S14 |
| F37 | Image filters | Brightness, contrast, saturation and colour tint | S14 |
| F38 | Blur warning | Warn when the crop uses fewer source pixels than the frame width | S14 |
| F39 | Background layers | Solid, gradient, dot pattern, image and darkening overlay; photo fading into a colour | S17 |
| F40 | Readable text on images | Pick light or dark text from background brightness; contrast check includes images | S17 |
| F41 | Icons | Search one icon set by meaning; replace an icon by clicking it | S18 |
| F42 | Image sources | User uploads now; stock photos (following provider rules), AI images and background removal Later | — |
| F43 | Export | PNG per page; one PDF for a carousel; export compared with the canvas render | S16 |
| F44 | Projects | Open, save and reload project folders; reload renders identically | S12 |
| F45 | Scenario picker | Load a saved test input into the chat | All |
| F46 | Batch runner | Run scenarios headless; HTML report with human scoring saved beside it | Batch |
| F47 | Traces | Every tool call logged with prompt, output, model, tokens, cost and time; shown in the Debug panel | Batch |
| F48 | Model routing | Model per node set in one config file; swappable for comparison | Batch |
| F49 | Motion | `motion` field reserved in the schema; animation and GIF export Later | — |

## Architecture

The prototype is one browser page and one local Node server. Every change, from the canvas or from the agent, goes through the server’s operations layer, which validates it, respects locks and writes the next version to disk.

*Diagram: Canvas and chat change the design only through the local server (R&D prototype architecture · 2 panels, 1 local server)*

The batch runner is a command-line entry into the same agent loop and tools, without the browser, so scenario results match what the UI does.

## Agent design

The agent is a **tool-calling chat agent on top of a fixed workflow graph**. The chat agent is a plain think–act–look loop in code; the generation graph is built with LangGraph.js. The chat agent decides what each message needs; the generation work runs as a plan-and-execute workflow whose plan is fixed in code, combining a sequential chain, a parallel fan-out over three concepts, an evaluator-optimizer loop per concept, and human checkpoints.

### Why this pattern

- **Not a free agent for generation.** The steps are always the same, so a model-written plan adds cost and variance without adding value. A fixed graph is predictable and testable, which is what R&D needs.
- **Parallel branches** give three different concepts in the time of one.
- **Evaluator-optimizer loop:** a design is generated, checked by code and a vision model, then fixed, at most twice. This is the step our tests showed is essential, because first renders are rarely right.
- **Human checkpoints** (interrupts) pause the graph to ask the one question, approve the facts and pick a concept, then resume where it stopped.
- **A chat agent on top** handles open-ended requests (“make this bolder”, “try a calmer style”, “why is page 3 red?”) in a loop: it reads the design, edits a working draft, measures it, takes a screenshot of the page and looks at the image, and repeats until the request is done (at most 8 tool calls and 4 screenshots per message, within the cost cap). The whole message is then saved as one version, with locked parts reported as skipped. One of its tools, `generate`, starts the graph and ends the chat turn. Design: [`docs/superpowers/specs/2026-12-18-chat-agent-loop-design.md`](superpowers/specs/2026-12-18-chat-agent-loop-design.md).

### Framework decision

| Option | What it gives | Verdict |
| --- | --- | --- |
| LangGraph.js | `StateGraph`, `Send` for parallel fan-out, `interrupt` with a checkpointer, streaming of steps and tokens, per-node retries | **Use** for the generation graph |
| Deep Agents (`deepagents`) | Planning to-do tool, virtual filesystem, subagents, long-term memory on top of LangGraph | **Not now.** Built for open-ended, long-running tasks; adds hidden planning and context we would have to test around. Reconsider if open research is added later |
| LangChain agent helpers alone | A quick tool-calling agent | Good for the chat agent only; no durable workflow or interrupts on their own |
| Hand-written loop | Full control, no dependency | Would rebuild interrupts, checkpoints, parallel branches and streaming by hand for generation. **Use** for the chat agent: its loop needs none of those, and plain code keeps every model call going through `ModelClient` (tokens, cost, trace, limits) |

Check the current LangGraph.js API names when building, pin package versions, and keep interrupts at node boundaries with tests around them, because interrupt and checkpoint bugs have been reported in recent versions.

### The generation graph

| Node | Does | Model | Output (Zod schema) |
| --- | --- | --- | --- |
| `ingest` | Clean notes or fetch link; number paragraphs | None | `Source` |
| `brief` | Audience, core message, strategy hints, missing info | Strong | `Brief` |
| `ask_question` | Interrupt with one question when `brief.missing` is set | None | `Answer` |
| `facts` | Claims with exact quotes and paragraph ids; drops any without a quote; flags conflicts | Strong | `Fact[]` |
| `approve_brief` | Interrupt: user edits or removes facts | None | `Brief`, `Fact[]` |
| `pick_library` | 3–5 library items by format, topic and style tags, with closeness | None | `LibraryPick` |
| `concepts` | Three ideas with three different strategies from the pool, avoiding listed clichés; code checks they differ, regenerates once | Strong | `Concept[3]` |
| `design` (×3) | Free HTML or smart-block JSON for one concept, using only brief text and facts; for a carousel, the cover and the page plan only | Strong | `DesignDraft` |
| `convert` (×3) | Sanitise, HTML to design JSON, list anything left out, round-trip pixel check | None | `Design` |
| `check` (×3) | Render the converted design; layout checks, claim check, similarity, visual review | Code, cheap, vision | `CheckReport` |
| `fix` (×3) | Rewrite the HTML of failing pages from the report; up to 2 rounds, each followed by `convert` and `check` | Strong | `DesignDraft` |
| `fallback` (×3) | After 2 failed fixes, rebuild the concept as a smart block | Strong | `DesignDraft` |
| `pick_concept` | Interrupt: user chooses one concept or asks for three more | None | `conceptId` |
| `build_carousel` | Carousel only, after the pick: page 2 against the cover, then the other pages in parallel; each page through `convert`, `check` and `fix` | Strong | `Design` |

### Graph state

```ts
type RunState = {
  runId: string; projectId: string; mode: 'interactive' | 'batch';
  input: { kind: 'notes' | 'link' | 'idea'; text?: string; url?: string; format: 'single' | 'carousel'; pages?: number };
  source?: Source; brief?: Brief; answer?: string; facts: Fact[];
  library: LibraryPick; concepts: Concept[];
  branches: Record<string, { draft?: DesignDraft; reports: CheckReport[]; rounds: number; status: 'running' | 'passed' | 'fallback' | 'failed'; design?: Design }>;
  chosenConceptId?: string; costs: CostEntry[]; errors: RunError[];
};
```

### Chat agent tools

The chat agent calls these in a loop (`models.step` with the tools bound, one call at a time). Edits go to an in-memory draft; the draft is committed once at the end of the message.

| Tool | When the agent uses it | What it does |
| --- | --- | --- |
| `read_design` | To see the design | An outline of every page: one line per named or text part with id, role, size, colour, text and locked fields, and each block item with its path and text |
| `read_part` | Exact styles or JSON of one part | The part's JSON (8 KB cap) |
| `apply_edit` | Any change | Applies operations to the draft; reports what applied, what was skipped (locked, missing, invalid) and new layout errors |
| `check_layout` | Measured problems | Measures the draft in Chromium and returns the layout check items |
| `screenshot` | To look at a page after a risky change | Renders the draft page in Chromium and returns the PNG as an image the model sees (`low` or `high` detail; can hide text) |
| `undo_last_version` | “Undo that” when nothing was edited yet | Restores the previous version |
| `load_skill` | Before work an on-demand skill covers (carousels) | Returns the full text of a skill the prompt only lists |
| `generate` (step 5) | New idea, notes or link | Starts the generation graph; ends the chat turn |
| `restyle` (step 5) | “More playful”, “calmer” | `design` + `check` + `fix` + `convert` for the current content; result saved as a new version |
| `export` (step 6) | Export request | Commits the draft, runs all checks, then exports if claims pass |

“Undo that”, a selection that no longer exists, and a long first message on an empty design are answered by code before the loop, with no model call.

### Design skills and the design review (spec 04b)

The agent works like a designer: the request is done when the page looks finished, not when the change is made.

- **Skills.** Design knowledge lives in `skills/<name>/SKILL.md` (front matter `name`, `description`, `version`, `date`, `core`), written from Anthropic's design guidance, published critique skills and research on vision-model design judgement. `social-post-design` (core) is always in the chat agent's prompt, filled with the brand's type scale, margin and spacing unit. `design-review` (core) is the reviewer's rubric. `carousel-design` loads on demand through `load_skill`. Traces record skill versions with the prompt version, e.g. `5+social-post-design@1`.
- **Measured design checks** (`runDesignChecks` in `@vb/checks`), the exact things a vision model misses: `squashed` (error: a part under 1px; a deliberate 1px hairline is fine), `widow` (one word alone on the last line, from the measurer's line counts), `alignment` (edges or centres 1–8px apart), `typeScale` (a size not on the scale).
- **Design review** (`designReview`, node `design_review`, vision tier). It screenshots up to 3 pages at high detail, runs the layout and design checks, and asks for six scores from 1 to 5 (hierarchy, focus, balance, typography, spacing, polish) and up to 6 findings ranked P0–P2, each naming a part and a fix. Each finding also says whether only the user can fix it (`needsUser`: a missing or placeholder photo, missing content or facts); those never fail the review or start a polish round, and the reply lists them under "Needs you". Code decides the result: it passes when there is no P0 the agent can fix, no measured error that the saved version did not already have, every score is at least 3 and the average is at least 3.5.
- **The gate.** When the agent stops calling tools, or runs out of calls, code checks whether any part moved or resized by more than 1px on a touched page. If nothing moved (a colour, a weight), the turn ends as before. Otherwise the review runs ("Reviewing the design"). On a fail, the findings, measured problems, fix hints, the named parts' JSON and the review screenshots go back to the agent for a polish round of up to 4 tool calls, at most 2 rounds (so at most 3 reviews). Polish may adjust any unlocked part but never changes text, and it keeps the user's change. At any time, rewriting highlighted text without its highlight is refused unless the user's message is about highlighting or colour. If the cost cap is reached or the review errors, the change stays and the reply says the review was skipped.
- **What the user sees.** Only the net change is saved: one op per part and field with its last value, and a field that ends where it started is dropped (`netOps`), so a polish change that was later undone never shows. Moves read as "Shifted Key 24px left of its place". The change card lists the user's change, then "Also adjusted" (`ops_applied.polishFrom`), then "Design review: passed", "passed after polish" or "N issues open", plus "· N need you" when the user has something to do. The Debug Run tab shows each review round with scores, summary and findings, and the screenshots the reviewer saw.

### Prompts and structured outputs

- Each node’s prompt lives in `prompts/<node>.md` with a version number; the trace records which version ran.
- Every model output is parsed with its Zod schema; on failure, one repair call receives the validation error, then the node fails.
- Creative rules in the prompts: concepts before HTML; three different strategies (metaphor, concrete example or data, contrast); cliché list per topic; only brief and fact text in designs; `data-name` on every meaningful group; colours as theme tokens with `-dark` and `-light` variants; inline styles only, no style sheets, classes, scripts or `<img>`; images as image nodes.
- Source text is passed as quoted data with a note that instructions inside it are ignored.

### Model routing

`models.json` maps each node to a model, so models can be swapped per node and compared in the batch runner. Strong model: `brief`, `facts`, `concepts`, `design`, `fix`, `fallback`, `restyle`. Cheap model: `chat_agent` (the chat loop) and the claim check. Vision model: `design_review` (the chat agent's design review) and the visual review inside `check`.

### Failure handling

- API errors: 2 retries with backoff per node; 60-second timeout per call.
- One failed branch never fails the run: the user sees the concepts that succeeded and the reason for the one that did not.
- A cost cap per run (default US$1) skips remaining fix rounds and reports it.
- Every node writes its input, output, model, tokens, cost and time to `trace.jsonl`; the checkpointer stores graph state so a run resumes after a crash or an interrupt.

### Batch mode

The batch runner invokes the same graph with `mode: 'batch'`: `ask_question` takes the answer from the scenario file or skips, `approve_brief` auto-approves, and `pick_concept` keeps all three for scoring.

## Files on disk

Each project is a folder, and `design.json` is the single source of truth: the canvas, the chat agent, the checks and the exporter all read and write only that file. Only the local server writes files, so there is one writer and no conflicts.

```
workspace/
  brand.json                  colours, fonts, type scale, brand name
  models.json                 model per graph node
  checkpoints.sqlite          LangGraph run state (one local file)
  icons/tabler/               icon SVGs + keywords.json for search
  fonts/                      self-hosted brand fonts (woff2), used by browser and Playwright
  library/<id>/               item.json, preview.png, design.html (own designs only); kind: reference or template
  library/inbox/              screenshots waiting for the import script
  scenarios/<id>.json         saved test inputs with pass criteria
  projects/<project-id>/
    design.json               current design
    versions/0001.json …      every saved state
    ops.jsonl                 every operation: author (user or agent), time, ops, skipped
    source/                   notes.md, fetched.html, source.json, brief.json, facts.json
    concepts/c1/ c2/ c3/      concept.json, design.html, design.json, checks.json, render.png
    assets/                   originals and previews of uploaded images, with meta.json
    exports/                  PNG and PDF
    runs/<run-id>/            trace.jsonl: each node with prompt version, input, output, model, tokens, cost, time
  reports/                    batch runner results as HTML, with scores
prompts/<node>.md             versioned prompts, kept in the code repository
```

**The design JSON:**

```json
{
  "schemaVersion": 1,
  "version": 12,
  "format": { "kind": "carousel", "w": 1080, "h": 1350 },
  "theme": "night",
  "tokens": { "bg": "#14122B", "bg-dark": "#0B0A18", "ink": "#FFFFFF", "accent": "#FFC94A", "accent-dark": "#C99A1C" },
  "pages": [
    { "id": "p1",
      "background": [ { "type": "gradient", "angle": 155, "from": "$bg", "to": "$bg-dark" } ],
      "root": { "id": "n1", "tag": "div", "style": { "padding": "64px" }, "children": [
        { "id": "n2", "tag": "h1", "role": "title", "name": "Headline",
          "runs": [ { "text": "One key opens" }, { "text": "all your doors", "mark": "accent" } ],
          "locked": ["runs"] },
        { "id": "n3", "type": "block", "block": "timeline", "design": "circles", "data": { "items": [] } },
        { "id": "n4", "type": "image", "asset": "a1.jpg", "frame": { "w": 952, "h": 500, "shape": "rounded" },
          "focus": { "x": 0.5, "y": 0.4 }, "zoom": 1.2 },
        { "id": "n5", "tag": "g", "name": "Key", "move": { "x": -40, "y": 0 } },
        { "id": "n6", "type": "icon", "icon": "tabler:key", "size": 96, "color": "$accent" },
        { "id": "n7", "tag": "p", "role": "source", "text": "Source: Sonar survey, Jan 2026" }
      ] } }
  ],
  "claims": [ { "nodeId": "n2", "factId": "f3", "sentence": "One key opens all your doors", "status": "supported" } ],
  "motion": null
}
```

Nodes keep the model’s HTML and SVG (`tag`, `style`, `attrs`); `runs` hold highlighted words; `type: block` is a smart block; `move` stores drags; `locked` protects hand edits from the AI; `claims` links text to facts so the claim check can run again after edits. Every write bumps `version` and saves the previous file to `versions/`, which gives undo and history for free.

## Core types

These types are written once as Zod schemas in `packages/schema`, and the TypeScript types are inferred from them; every package, graph node and endpoint imports them from there. Field limits below are enforced by the schemas.

### Design

```ts
type TokenRef = `$${string}`;                       // e.g. "$accent"; resolved from Design.tokens
type Color = TokenRef | `#${string}`;               // 6-digit hex only

type Design = {
  schemaVersion: 1; version: number;
  format: { kind: 'single' | 'carousel'; w: 1080; h: 1350 };
  theme: string;                                    // key in brand.themes
  tokens: Record<string, `#${string}`>;             // resolved copy of the theme, editable per design
  pages: Page[];                                    // 1 for single, 1–8 for carousel
  claims: Claim[];
  origin?: { libraryItemId: string; version: number; closeness: 'loose' | 'close' };
  motion: null;                                     // reserved (F49)
};
type Page = { id: string; role?: 'cover' | 'content' | 'closing'; background: BackgroundLayer[]; root: ElementNode };

type BaseNode = {
  id: string;                                       // unique within the design; never reused
  name?: string;                                    // human name, max 40 chars; required on meaningful groups
  role?: 'title' | 'subtitle' | 'body' | 'caption' | 'label' | 'number' | 'source' | 'brand' | 'decoration' | 'group';
  locked?: string[];                                // field paths the agent may not change
  move?: { x: number; y: number };                  // small offset applied as a transform
  position?: { x: number; y: number; w: number; h?: number; z: number; home: { parentId: string; afterId: string | null } };
};
type ElementNode = BaseNode & {
  type?: 'element'; tag: HtmlTag | SvgTag;
  attrs?: Record<string, string>; style?: Record<string, string>;
  runs?: Run[];                                     // text content; `text` on input is normalised to one run
  children?: Node[];                                // a node has runs or children, never both
};
type Run = { text: string; mark?: 'primary' | 'accent'; bold?: boolean; italic?: boolean; color?: Color };
type ImageNode = BaseNode & { type: 'image'; asset: string; frame: { w: number; h: number; shape: 'rect' | 'rounded' | 'oval' | 'arch' };
  focus: { x: number; y: number }; zoom: number; flip?: boolean;
  filters?: { brightness: number; contrast: number; saturation: number }; tint?: { color: Color; opacity: number };
  fade?: { to: Color; start: number; end: number } };
type IconNode = BaseNode & { type: 'icon'; icon: `${string}:${string}`; size: number; color: Color };
type BlockNode = BaseNode & { type: 'block'; block: BlockName; design: string; palette?: string; data: unknown };  // data validated by the block's schema
type SpacerNode = BaseNode & { type: 'spacer'; forId: string; w: number; h: number };
type Node = ElementNode | ImageNode | IconNode | BlockNode | SpacerNode;

type BackgroundLayer =
  | { type: 'solid'; color: Color }
  | { type: 'gradient'; angle: number; from: Color; to: Color }
  | { type: 'dots'; gap: number; color: Color; opacity: number }
  | { type: 'image'; asset: string; focus: { x: number; y: number } }
  | { type: 'overlay'; color: Color; opacity: number };

type Claim = { nodeId: string; factIds: string[]; sentence: string; kind: 'factual' | 'opinion';
  status: 'supported' | 'unsupported' | 'unchecked'; reason?: string };
```

### Agent data

```ts
type Source = { id: string; kind: 'notes' | 'link' | 'idea'; url?: string; title?: string; publisher?: string;
  publishedAt?: string; fetchedAt?: string; paragraphs: { id: string; text: string }[] };   // ids p1, p2, …

type Brief = { audience: string; coreMessage: string;              // max 140 chars
  angle: string; tone: string; format: 'single' | 'carousel'; pages?: number;
  mustInclude: string[]; strategyHints: string[];
  missing?: { question: string; reason: string } };                // triggers ask_question

type Fact = { id: string; claim: string;                           // plain sentence, max 200 chars
  quote: string;                                                   // exact substring of the paragraph, max 300 chars
  sourceId: string; paragraphId: string;
  numbers: { raw: string; value: number; unit?: string }[];
  conflictsWith?: string[]; approved: boolean };

type Concept = { id: string; strategy: 'metaphor' | 'example' | 'data' | 'contrast' | 'story';
  idea: string;                                                    // one line, max 120 chars
  visual: string;                                                  // what the viewer sees, max 400 chars
  approach: 'free' | 'block'; block?: BlockName;
  borrows: { itemId: string; what: string }[]; newIdea: string;
  pages?: { role: 'cover' | 'content' | 'closing'; message: string }[] };

type DesignDraft = { conceptId: string; approach: 'free' | 'block'; tokens: Record<string, `#${string}`>;
  pages: { id: string; html?: string; block?: BlockNode; background: BackgroundLayer[] }[];
  usedFactIds: string[]; round: number };

type CheckItem = { check: 'schema' | 'sanitise' | 'overflow' | 'margin' | 'textSize' | 'overlap' | 'contrast'
    | 'claim' | 'similarity' | 'roundTrip' | 'export';
  severity: 'error' | 'warning'; pageId: string; nodeId?: string; nodeName?: string;
  message: string;                                                 // e.g. "caption is 46px past the bottom margin"
  measured?: { px?: number; ratio?: number; percent?: number }; suggestion?: string };
type VisualReview = { scores: { hierarchy: number; balance: number; readability: number; onBrief: number };  // 1–5
  verdict: 'pass' | 'fix'; fixes: string[] };                      // max 5 concrete fixes
type CheckReport = { target: { draftId?: string; designVersion?: number }; passed: boolean;
  items: CheckItem[]; review?: VisualReview; claims: Claim[]; costUsd: number };
```

A report passes when it has no `error` items and the review passes. The review passes when every score is at least 3 and their average is at least 3.5.

### Run and tooling data

```ts
type OpResult = { version: number; applied: Operation[]; skipped: { op: Operation; reason: 'locked' | 'missing' | 'invalid' }[] };
type Asset = { id: string; file: string; preview: string; mime: string; width: number; height: number; brightness: number; createdAt: string };
type CostEntry = { node: string; branch?: string; model: string; inputTokens: number; outputTokens: number; usd: number; ms: number };
type RunError = { node: string; branch?: string; message: string; retryable: boolean };
type RunEvent =
  | { type: 'step_started' | 'step_done'; node: string; branch?: string; ms?: number; usd?: number }
  | { type: 'message_delta'; text: string }
  | { type: 'interrupt'; kind: 'question' | 'approve_brief' | 'pick_concept'; data: unknown }
  | { type: 'concept_ready'; conceptId: string; idea: string; thumbnail: string }
  | { type: 'ops_applied'; result: OpResult; author: 'user' | 'agent' }
  | { type: 'check_report'; report: CheckReport }
  | { type: 'cost_update'; totalUsd: number }
  | { type: 'error'; error: RunError }
  | { type: 'done' };
type Scenario = { id: string; title: string;
  input: { kind: 'notes' | 'link' | 'idea'; text?: string; url?: string; format: 'single' | 'carousel'; pages?: number };
  answer?: string;                                                 // reply to ask_question in batch mode
  steps?: { action: string; expect: string }[];                    // manual edit scenarios
  passCriteria: string[]; automated: boolean };
```

`Operation` is defined in the next section, and `LibraryItem` in Templates and extensibility.

## Operations and local server API

Every change to a design, from the canvas or the agent, is a batch of id-based operations sent to one endpoint. Operations never use array positions as addresses, because positions shift after a reorder.

**Operation batch:**

```json
{ "baseVersion": 12, "author": "user", "ops": [
  { "op": "set", "id": "n2", "path": "style.font-size", "value": "96px" },
  { "op": "setRuns", "id": "n2", "runs": [ { "text": "Tickets down " }, { "text": "38%", "mark": "accent" } ] }
] }
```

| Operation | Fields | Effect |
| --- | --- | --- |
| `set` | `id`, `path`, `value` | Set any property of a node: style, attrs, image crop, block data |
| `setRuns` | `id`, `runs` | Replace the styled text pieces of a text node |
| `insert` | `parentId`, `index` or `afterId`, `node` | Add a node; new ids are checked for uniqueness |
| `delete` | `id` | Remove a node and its children |
| `move` | `id`, `parentId`, `afterId` | Reorder within a parent or move to another |
| `free` | `id`, `position` {x, y, w, h?, z} | Detach to a fixed position; keeps its home and inherited styles; leaves a spacer |
| `attach` | `id` | Return a free node to its home in the layout and remove the spacer |
| `replace` | `id`, `node` | Replace a subtree (restyle, Debug JSON apply) |
| `setToken` | `name`, `value` | Change a theme token; every linked part follows |
| `lock` and `unlock` | `id`, `fields` | Protect or release fields; the canvas locks a field automatically when the user edits it |
| `addPage`, `duplicatePage`, `deletePage`, `movePage` | `pageId`, `afterId` | Manage carousel pages |
| `blockItem` | `id`, `action` (add, remove, move), `itemId`, `item`, `afterId` | Edit smart-block items by id |

**Server rules for each batch:** reject with 409 and the latest version if `baseVersion` is stale; validate every op and the resulting design with Zod; for `author: "agent"`, skip ops that touch locked fields and return them as `skipped`; save `versions/<n>.json`; append to `ops.jsonl`; return the new version.

**Endpoints (local Hono server):**

| Method and path | Purpose |
| --- | --- |
| `GET /api/projects`, `POST /api/projects` | List or create projects |
| `GET /api/projects/:id` | Current `design.json` and project metadata |
| `POST /api/projects/:id/ops` | Apply an operation batch |
| `POST /api/projects/:id/undo`, `/redo` | Step through versions |
| `GET /api/projects/:id/versions`, `POST .../versions/:n/restore` | History |
| `POST /api/projects/:id/assets` | Upload an image; returns asset id, size and preview |
| `POST /api/projects/:id/check` | Run all checks; returns `CheckReport` per page |
| `POST /api/projects/:id/export` | `{ format: "png" \| "pdf" }`; returns file paths |
| `POST /api/chat` | `{ projectId, message, selection }`; streams events |
| `POST /api/runs/:runId/resume` | Answer an interrupt (question, brief approval, concept pick) |
| `GET /api/runs/:runId/trace` | Trace for the Debug panel |
| `GET /api/scenarios` | Saved test inputs |

**Streamed events (server-sent events from `/api/chat`):** `step_started`, `step_done` (with time and cost), `message_delta` (chat text), `interrupt` (question, approve\_brief or pick\_concept, with its data), `concept_ready` (concept id, idea, thumbnail path), `ops_applied` (version, ops, author, skipped), `check_report`, `cost_update`, `error`, `done`.

## Rendering, checks and export

One `render(design, page)` function turns JSON into HTML, and the canvas, the checker and the exporter all call it. Smart blocks are functions in the same package, and fonts are self-hosted so the browser and Playwright measure text the same way.

| Check | How | On failure |
| --- | --- | --- |
| Schema and allow-list | Zod on the JSON; allowed tags, CSS properties, no external URLs | Repair automatically |
| Overflow and 64px margins | Playwright measures every named part | Shrink text within limits, then fix with exact pixel numbers |
| Text size | Body text at least 22px | Split the page or shorten text |
| Overlap | Text parts must not intersect | Fix, naming the two parts |
| Contrast | At least 4.5:1 for each text colour on its background | Swap to the contrasting token |
| Claims | Every number maps to a fact with a quote; a cheap model checks each sentence against its source | Export blocked until fixed or removed |
| Visual review | Vision model scores hierarchy, balance, readability and on-brief, with concrete fixes | Fix, at most 2 rounds |
| Round trip | Render HTML, convert to JSON, render again, compare pixels | Logged; any difference over 0.1% is flagged |

Checks run after generation, after every edit (layout checks only, in the browser) and again before export (all checks).

**Export:** Playwright screenshots each page at 1080×1350 for PNG, and prints all pages into one PDF for a carousel. The export is then compared pixel by pixel with the canvas render, which checks that what you see is what you get.

## HTML rules and allow-list

The `design` and `fix` nodes write HTML under these rules, the sanitiser enforces them, and the converter maps what remains to design JSON. One allow-list file in `packages/converter` is shared by all three, so the prompt, the sanitiser and the converter can never disagree. The lists come from the converter demo, which converted three free designs with 0 to 119 changed pixels.

**Page structure.** The model writes the inside of one page; the renderer provides the 1080×1350 root, the background layers and the token variables. Every meaningful group carries `data-name` (max 40 characters, unique on the page); text sits in real text elements, never inside images or SVG paths; at most 400 elements and 60 KB of HTML per page.

| Category | Allowed |
| --- | --- |
| HTML tags | `div`, `section`, `header`, `footer`, `main`, `article`, `h1`, `h2`, `h3`, `p`, `span`, `br`, `b`, `strong`, `em`, `i`, `ul`, `ol`, `li` |
| SVG tags | `svg`, `g`, `rect`, `circle`, `ellipse`, `line`, `path`, `polygon`, `polyline`, `text`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath` |
| SVG presentation attributes | `fill`, `stroke`, `stroke-width`, `stroke-linecap`, `stroke-linejoin`, `stroke-dasharray`, `opacity`, `fill-opacity`, `stroke-opacity`, `font-size`, `font-family`, `font-weight`, `letter-spacing`, `text-anchor`, `dominant-baseline`, `stop-color` |
| SVG geometry attributes | `x`, `y`, `x1`, `y1`, `x2`, `y2`, `cx`, `cy`, `r`, `rx`, `ry`, `width`, `height`, `d`, `points`, `transform`, `viewBox`, `preserveAspectRatio`, `offset`, `dx`, `dy`, `gradientTransform`, `gradientUnits`, `clip-path`, and `id` inside `defs` only |
| Data attributes | `data-name`, `data-role`, `data-mark`, `data-image`, `data-focus`, `data-icon`, `data-block`, `data-fact` |
| CSS layout | `display` (block, inline, inline-block, flex, grid), `position` (relative, absolute), `left`, `top`, `right`, `bottom`, `width`, `height`, `min-width`, `min-height`, `max-width`, `max-height`, `margin*`, `padding*`, `box-sizing`, `gap`, `row-gap`, `column-gap`, `flex`, `flex-direction`, `flex-wrap`, `flex-grow`, `flex-shrink`, `flex-basis`, `justify-content`, `align-items`, `align-self`, `align-content`, `grid-template-columns`, `grid-template-rows`, `grid-column`, `grid-row`, `order`, `z-index`, `overflow`, `transform`, `transform-origin` |
| CSS text | `font-family`, `font-size`, `font-weight`, `font-style`, `line-height`, `letter-spacing`, `text-align`, `text-transform`, `text-decoration`, `text-wrap`, `white-space`, `overflow-wrap`, `word-break`, `color`, `box-decoration-break` |
| CSS surface | `background`, `background-color`, `background-image` (linear or radial gradients only), `border*`, `border-radius`, `box-shadow`, `opacity`, `clip-path` (basic shapes only) |
| Values | Colours as `var(--token)` or 6-digit hex; lengths in `px`, `%`, `em`, or unitless `line-height`; fonts from the brand kit only |

**Forbidden, and removed by the sanitiser with a note in `lost`:** `<style>`, `<link>`, `<script>`, `<img>`, `<iframe>`, `<object>`, `<foreignObject>`, `<use>`; `class`; `id` outside SVG `defs`; event handlers (`on*`); `url()` except `url(#id)` for SVG gradients and clip paths; `@import`, `expression`, `javascript:`; `position: fixed`; `vw` and `vh`; `filter`, `mix-blend-mode`, animations and transitions (motion is reserved for later).

**Special markup for parts that become typed nodes:**

| Markup | Becomes |
| --- | --- |
| `<span data-mark="accent">key words</span>` inside a text element | A run with `mark: "accent"` (also `primary`) |
| `<b>`, `<strong>`, `<em>`, `<i>` inside a text element | Runs with `bold` or `italic` |
| `<div data-image="a1" data-focus="0.5,0.4" data-name="Photo" style="width:952px;height:500px;border-radius:24px"></div>` | An image node using asset `a1`; the shape comes from `border-radius` |
| `<span data-icon="growth" data-name="Growth icon" style="font-size:96px;color:var(--accent)"></span>` | An icon node; the meaning is resolved to an icon name by search |
| `<div data-block='{"block":"compare","design":"bars","data":{…}}' data-name="Chart"></div>` | A smart-block node, validated by that block's schema |

**Converter mapping.** Inline `style` becomes `style` with `var(--x)` stored as `$x`; SVG presentation and geometry attributes become `attrs`; an element whose only content is text and inline marks becomes `runs`; `data-name` becomes `name` and `data-role` becomes `role`; everything else not on the lists is dropped and reported. The converter assigns new unique ids and never trusts ids from the HTML.

## Brand kit and type scale

`workspace/brand.json` defines the look every design starts from. The agent receives it in every `design` call, and code uses it for auto-fit, theme switching and checks.

```json
{
  "name": "Your brand", "handle": "@yourname",
  "defaultTheme": "night",
  "themes": {
    "night": { "bg": "#14122B", "bg-dark": "#0B0A18", "bg-light": "#232046", "panel": "#232046",
               "ink": "#FFFFFF", "ink-muted": "#C9C5E8",
               "accent": "#FFC94A", "accent-dark": "#C99A1C", "accent-light": "#FFE3A1", "on-accent": "#2A1E00",
               "accent2": "#5B4BDB", "on-accent2": "#FFFFFF" },
    "light": { "bg": "#F4F2EC", "bg-dark": "#E4E0D6", "bg-light": "#FFFFFF", "panel": "#FFFFFF",
               "ink": "#17182B", "ink-muted": "#55566B",
               "accent": "#E4572E", "accent-dark": "#B83E1B", "accent-light": "#F7C4B3", "on-accent": "#FFFFFF",
               "accent2": "#1F8A70", "on-accent2": "#FFFFFF" }
  },
  "fonts": {
    "heading": { "family": "Outfit", "weights": [600, 700], "files": "fonts/outfit/*.woff2" },
    "body":    { "family": "Outfit", "weights": [400, 500], "files": "fonts/outfit/*.woff2" },
    "mono":    { "family": "JetBrains Mono", "weights": [400, 700], "files": "fonts/jetbrains-mono/*.woff2" }
  },
  "typeScale": { "caption": 22, "body": 28, "lead": 34, "h3": 44, "h2": 56, "h1": 72, "display": 96, "hero": 120 },
  "minBody": 22,
  "lineHeight": { "heading": 1.1, "body": 1.35 },
  "spacing": { "unit": 8, "margin": 64 },
  "radius": { "small": 12, "medium": 24, "large": 40 },
  "footer": { "showBrand": true, "showSource": true },
  "iconSet": "tabler",
  "voice": "Plain, specific and practical. No hype words, no emoji."
}
```

**Rules:**

- **Token names are fixed** across themes, so switching theme (F27) only swaps values. `on-accent` and `on-accent2` are the text colours for use on accent backgrounds.
- **Missing variants are derived** on load: `-dark` mixes 25% black, `-light` mixes 60% white.
- **Contrast is validated on load:** `ink` on `bg`, `ink-muted` on `bg`, `on-accent` on `accent` and `ink` on `panel` must each reach 4.5:1; the server refuses a brand kit that fails and says which pair.
- **Font sizes come from `typeScale`.** Designs use those steps; auto-fit moves down one step at a time, then in 2px steps, never below `minBody` for body text. All pages of a carousel use the same steps for the same roles.
- **Margins** are `spacing.margin` (64px) on every side; the margin check uses this value.
- **Fonts are self-hosted** from `workspace/fonts/`; the browser and Playwright load the same files, and measuring waits for `document.fonts.ready`.
- **Footer:** when `showBrand` is on, the brand name appears on every page; when `showSource` is on, pages with claims show a source label generated from the facts' source records.

## Canvas editing

The canvas never edits the page directly: each action becomes an id-based operation sent to the server, which saves a new version and the canvas redraws from it. Hand edits and chat edits therefore go through exactly the same path.

- **Select:** click selects the named group; double-click goes inside; “Select parent” goes up.
- **Text:** double-click to type; highlight on or off for selected words; editing locks that text against the AI.
- **Move:** drag inside a layout reorders; “Free move” detaches a part to a fixed position and leaves a spacer; “Back to layout” returns it.
- **Resize:** width handle on free parts, snapping to margins and centre lines.
- **Colour:** change a theme token (all linked parts follow) or one part’s colour.
- **Images:** upload, drag to reposition in the frame, zoom, shape; warning when the crop will look blurry.
- **Icons:** search one icon set by meaning.
- **Smart blocks:** add, remove or reorder items; switch design; edit chart numbers.
- **Undo and redo** step through `versions/`.

Not needed for R&D: rotation, multi-select, copy and paste, keyboard shortcuts beyond undo and arrow keys. Start from the converter demo’s editor code; add Moveable only if drag handles take more than a day.

## Images, icons and backgrounds

Images are never edited destructively: the original file is kept, and the design stores instructions (focus, zoom, frame, filters) that are applied each time it is drawn. This lets a crop be changed months later and adapt to any frame size.

### Image node

```json
{ "id": "n4", "type": "image", "name": "Photo", "asset": "a1.jpg",
  "frame": { "w": 1080, "h": 900, "shape": "rounded" },
  "focus": { "x": 0.5, "y": 0.4 }, "zoom": 1.2, "flip": false,
  "filters": { "brightness": 100, "contrast": 100, "saturation": 100 },
  "tint": { "color": "$bg", "opacity": 0.2 },
  "fade": { "to": "$bg", "start": 22, "end": 62 } }
```

| Property | Behaviour |
| --- | --- |
| `focus` + `zoom` | The point of the picture that stays centred, and how far it is zoomed (1 to 4). The crop is computed from these and the frame ratio, and clamped so the frame is always filled |
| `frame.shape` | `rect`, `rounded`, `oval` or `arch`, drawn with `border-radius` or `clip-path` |
| `flip` | Mirror horizontally; dragging still moves the picture the way the pointer moves |
| `filters` | CSS brightness, contrast and saturation, 0–200% |
| `tint` | A colour layer over the picture, using a theme token |
| `fade` | The picture fades into a colour from `start`% to `end`% of its height, as in the news-post demo |

**Canvas controls (F36–F38):** drag inside the frame to reposition; zoom slider; frame ratio (4:5, 1:1, 16:9); shape; flip; filter sliders; reset. A panel shows the original with a box marking the part in use. A warning appears when the crop uses fewer source pixels than the frame width (for example, “May look blurry: only 720px for a 1080px frame”).

### Upload pipeline

1. Accept PNG, JPEG and WebP up to 15 MB; reject anything that will not decode.
2. With sharp: fix rotation from EXIF, remove location and other metadata, store the original in `assets/`, make a preview copy (at most 2160px on the longest side) used by both the canvas and the export.
3. Record width, height and average brightness, used for the blur warning and text colour.
4. A vision model may suggest the first focus point (for example a face); the user can move it.

### Background layers

A page background is a list of layers drawn from bottom to top, separate from the content:

```json
"background": [
  { "type": "gradient", "angle": 155, "from": "$bg", "to": "$bg-dark" },
  { "type": "dots", "gap": 54, "color": "$ink", "opacity": 0.16 },
  { "type": "image", "asset": "a2.jpg", "focus": { "x": 0.5, "y": 0.5 } },
  { "type": "overlay", "color": "#000000", "opacity": 0.55 }
]
```

Layer types: `solid`, `gradient` (angle and two colours), `dots` (gap, colour, opacity), `image` (cover fit with focus), `overlay` (colour and opacity, the Darken control). The canvas offers presets (plain, gradient, gradient with dots, picture with darkening) plus colour pickers and the darken slider.

**Readable text (F40):** the renderer estimates the background brightness from its layers (image brightness from upload, reduced by overlays) and picks light or dark text tokens. The contrast check measures text against the rendered pixels behind it, so it also covers text over photos.

### Icons

- One icon set per design (Tabler by default: MIT licence, no attribution needed), stored locally with names and search keywords.
- The model gives a meaning (“growth”); code searches the set and stores the result as `tabler:trending-up`. The model never writes icon names or SVG paths itself.
- In the canvas, clicking an icon opens a search box; the chosen icon replaces it. Icons take colour from theme tokens.
- Icon nodes: `{ "type": "icon", "icon": "tabler:search", "size": 96, "color": "$accent" }`.

### Decorative SVG

Illustrations the model draws (doors, dominoes, keys) stay as named SVG groups. Users can move, recolour (through tokens) and rename their text, but not redraw their shapes; a “regenerate this part” chat request replaces the group.

### Image sources and rights

| Source | Prototype | Rule |
| --- | --- | --- |
| User uploads | Yes | Stored in `assets/` |
| Sample images made for tests | Yes | Generated SVG or owned images only |
| Stock photos (Unsplash, Pexels) | Later | Follow each provider’s API terms; Unsplash requires its own URLs, photographer credit and a download call |
| AI-generated images | Later | Backgrounds, textures and illustrations only; never text or numbers inside images |
| Background removal, replace part of an image | Later | New asset linked to the original |

Screenshots, logos and press images of other companies are not used without permission; a credit line is not permission.

## Smart blocks

A smart block stores only its data and a design name; a render function in the shared renderer lays it out, so adding an item or changing a number rearranges everything correctly. The agent writes block JSON directly for these shapes instead of HTML, because their layout depends on how many items there are.

```json
{ "id": "n3", "type": "block", "block": "timeline", "design": "circles", "palette": "warm",
  "data": { "items": [ { "id": "s1", "title": "Research", "text": "Talk to five real users.", "icon": "tabler:search" } ] } }
```

| Block | Designs | Data | Limits | From |
| --- | --- | --- | --- | --- |
| `bigStat` | `iconLeft`, `plain` | `value`, `label`, `icon?` | Value 8 characters | News-post test |
| `dotGrid` | `grid100` | `percent` | 0–100 | News-post test |
| `ring` | `donut` | `percent`, `label?` | 0–100 | News-post test |
| `compare` | `bars` | `items[] {label, value}`, `unit` | 2–6 items | News-post test, carousel demo |
| `barChart` | `vertical`, `horizontal` | `items[] {label, value}`, `unit`, `caption?` | 2–8 items | Carousel demo |
| `timeline` | `circles` (icons alternate sides), `cards` | `items[] {title, text, icon}` | 2–6 items, title 24, text 60 characters | Infographic demo |
| `numberedList` | `cards` | `items[] {title, text}` | 2–5 items | Carousel demo |
| `beforeAfter` | `twoPanels` | `before {title, points[]}`, `after {title, points[]}` | 3 points each | Technical-user idea |
| `tree` | `orgChart` | nested `children[] {label, dashed?}` | 3 levels, 5 leaves | Animated diagram demo |
| `twoColumnBrief` | `panelRight` | `points[] {icon, title, text}`, `panel {title, items[]}`, `takeaway {icon, title, text}` | 3 points, 4 checks, 12 words each | Detailed infographic demo |

**Rules for every block:**

- Limits are validated with Zod; when content exceeds a limit, the agent shortens it or splits it across pages.
- Text inside blocks auto-fits down to the minimum size, then reports overflow.
- Colours come from theme tokens or a named palette; icons come from icon search.
- In the canvas: click an item to edit its text; buttons add, remove and reorder items; a menu switches the design; chart numbers are edited in place or in the Debug JSON panel.
- Each render function is pure (`(data, design, tokens, size) → HTML`) and exposes `frame(t)` later, so motion can be added without changing the data (F49).

## Reference library

References are inspiration, not forms to fill: the agent studies a few good designs, writes down what it borrows from each and one new idea of its own, then designs something new. References and templates share one format and one folder; templates are covered in Templates and extensibility.

**Entry in `workspace/library/<id>/`:** `item.json` (the library item format defined under Templates and extensibility, with `kind: "reference"`), `preview.png` (the 1080-wide screenshot the models see) and, only for designs we own, `design.html`. A reference example:

```json
{
  "id": "ref-042", "kind": "reference", "category": "news-post", "version": 1,
  "format": "1080x1350", "preview": "preview.png", "html": "design.html",
  "tags": { "goodFor": ["news", "single statistic"], "style": ["bold", "dark", "photo-led"] },
  "ideas": ["photo fades into solid colour", "key words in highlight boxes"],
  "layout": { "zones": [
    { "role": "photo", "area": [0, 0, 1, 0.62] },
    { "role": "headline", "area": [0.05, 0.58, 0.9, 0.28], "emphasis": "highlight boxes" },
    { "role": "footer", "area": [0.05, 0.92, 0.9, 0.05] } ],
    "density": "low", "colourRoles": ["dark base", "one bright accent"] },
  "rights": "own", "origin": "demo"
}
```

**How it is used:**

1. `pick_library` filters by format and topic tags, then chooses 3–5 that differ in style.
2. `concepts` receives the screenshots and the ideas list, and each concept must name what it borrows and from which reference, plus a `newIdea`.
3. `design` receives the chosen items’ previews and `layout` descriptions, plus `design.html` where we own it, for structure only. Facts, text and images in a reference are never reused.
4. `check` compares the rendered design with each reference by image embedding; a design too close to one reference is regenerated.

**Starting library:** about 30 references for single posts and carousels, made in-house or from the designs produced in our demos (doors, login list, dominoes, timeline, news post, two-column brief), all with `rights: own`. Other people’s posts may only be described in words in an item’s `ideas` and `layout` (with `rights: "idea-only"` and no preview or HTML), never stored as code or images.

**Measuring value:** the batch runner can run with references switched off; comparing blind scores with and without references shows whether the library helps.

## Templates and extensibility

Templates are visual inspiration: the agent looks at template screenshots, works out what makes each one work, and builds a new design for the user’s content and brand. It never fills slots or swaps text into a template, so every result is a fresh design that goes through the normal checks and editor.

### What the agent takes from a template

| Takes | Never takes |
| --- | --- |
| Layout structure: zones, grid, reading order, hierarchy | Text, numbers or facts |
| Proportions and type-scale relationships | Photos, illustrations or logos |
| Colour roles, remapped to the user’s brand tokens | The template’s exact colours or fonts, unless they are the user’s brand |
| Decorative ideas (highlight boxes, fades, numbered circles) and density | Brand names, sources or credits |

### Templates and references

Both live in `workspace/library/` and work the same way. The difference is who chooses them:

- **References** are picked by the agent for variety, as described above.
- **Templates** are curated, grouped by category (news post, stat, process, comparison, carousel cover), and can also be chosen by the user: “make it like this one”.

### Closeness

When the user picks a template, they choose how close the result should be. Both options produce new HTML from scratch.

| Closeness | Result | Similarity check |
| --- | --- | --- |
| Loose | Borrows a few ideas; the layout can be different | Must be clearly different from the template |
| Close | Same structure and hierarchy, with new content, brand and styling | Structure may match; text, images and colours must be the user’s |

When the agent picks templates itself, it always uses Loose.

### Library item

```json
{
  "id": "tpl-news-01", "kind": "template", "category": "news-post", "version": 1,
  "format": "1080x1350", "preview": "preview.png", "html": "design.html",
  "tags": { "goodFor": ["news", "single statistic"], "style": ["bold", "dark", "photo-led"] },
  "ideas": ["photo fades into solid colour", "key words in highlight boxes", "source and brand pills at the foot"],
  "layout": { "zones": [
    { "role": "photo", "area": [0, 0, 1, 0.66] },
    { "role": "headline", "area": [0.05, 0.6, 0.9, 0.25], "emphasis": "highlight boxes" },
    { "role": "footer", "area": [0.05, 0.92, 0.9, 0.05] } ],
    "density": "low", "colourRoles": ["dark base", "one bright accent", "one secondary accent"] },
  "rights": "own", "origin": "inhouse"
}
```

`layout` is a short structural description written once, when the item is added, by a vision model and checked by a person. It gives the design model a clear picture of the structure in words, alongside the screenshot. `html` is optional and stored only for designs we own. `rights` is one of `own` (made by us; preview and HTML allowed), `licensed` (preview allowed, licence noted in `origin`) or `idea-only` (words only: no preview, no HTML). `pick_library` never sends a model anything an item’s rights do not allow.

### How it fits the agent graph

1. `pick_library` returns 3–5 items, including any template the user pinned, with the closeness to use.
2. `concepts` states for each concept which items it draws from, what it borrows and its new idea. With a pinned Close template, at least one concept follows its structure.
3. `design` receives the screenshots, the `layout` descriptions and the closeness, and writes new HTML using only brief text, facts and brand tokens.
4. `check` runs an image-similarity comparison with each item used, judged against the closeness band, plus all the usual checks.

### Adding templates

1. Drop a screenshot (and HTML if we own it) into `workspace/library/inbox/`.
2. An import script asks a vision model for category, tags, ideas and `layout`, then saves the item for review.
3. A person checks the description and sets `rights`; items without rights stay out of the library.
4. Any design in the prototype can be added with **Save to library**, using the same import step.

The agent learns what the library holds from the tags and ideas injected into its prompts, so new templates are used without editing prompts. Retrieval starts with tag filters; image and text embeddings come when the library grows.

### Other extension points

Each is a registry or interface in the prototype, so adding one means adding a file, not changing the core:

| Extension point | Add one by providing |
| --- | --- |
| Library item (template or reference) | Screenshot, optional HTML, `item.json` through the import step |
| Smart block | Zod schema, render function, limits, canvas controls, a one-paragraph description for the agent |
| Check | A function from rendered page to `CheckReport` entries |
| Exporter | A function from design to file (PNG and PDF now; PPTX and GIF later) |
| Asset provider | Search and fetch functions with rights metadata (uploads now; stock and AI images later) |
| Storage | The `loadDesign`, `saveVersion`, `appendOps`, `saveAsset` interface (files now; Postgres later) |
| Graph node or chat tool | A LangGraph node or tool with a Zod output schema and a prompt file |
| Model | An entry in `models.json` |

### What the prototype builds now

- `workspace/library/` with the item schema, `kind: "reference"` and `"template"`, and the `layout` field.
- `pick_library` with a `closeness` parameter, defaulting to Loose.
- The import script for adding items from `inbox/`.
- The registries above, each holding the built-in entries.

After R&D: a template gallery in the chat panel for pinning templates, Close mode, Save to library, and embedding search. Four scenarios are ready for that stage: a pinned template at Close keeps its structure with all-new content; the same at Loose looks clearly different; an imported screenshot gets correct tags and layout; a dense template paired with very short content still passes the layout checks.

## Test scenarios

Twenty-three scenarios cover generation, editing, images, agent behaviour, safety and output. Each is a saved input in `scenarios/` with written pass criteria, so it can be run by hand in the UI or repeated by the batch runner after every prompt change.

| # | Scenario | Input or action | Pass when |
| --- | --- | --- | --- |
| S1 | Idea only | “Don’t reuse passwords” | 3 concepts with clearly different strategies; at least 1 postable unchanged |
| S2 | Technical notes with numbers | Notes on fixing a slow database query | Every number in the design matches the notes; a before-and-after smart block is used |
| S3 | Article link | A survey article | Facts quote the article; the source label comes from the source record |
| S4 | Conflicting sources | Original report plus an article that misreports it | Conflict flagged in the brief; the original source is used |
| S5 | Unclear number | Article with an ambiguous figure | The figure is left out, not guessed |
| S6 | Six-page carousel | Notes for a 6-step guide | Same type scale and colours on all pages; no page fails a check; pages can be reordered |
| S7 | Too much content | Long notes for one post | Text never below 22px; the agent proposes splitting into pages |
| S8 | Very short content | A 3-word idea | No large empty areas; visual review passes |
| S9 | Converter round trip | 10 generated free designs | Pixel difference under 0.1% for each; parts left out are listed |
| S10 | Stress edit | Double the length of every title | Overflow detected on the canvas; auto-fit or split fixes it |
| S11 | Hand edit then AI edit | Rewrite a title, then ask the chat to “make all text punchier” | The hand-edited title is unchanged and reported as skipped |
| S12 | Free move | Move the key, reload, move back to layout | Position survives reload; the spacer prevents overlap; returning restores the layout |
| S13 | Theme recolour | Change `accent` | Every linked part, including dark variants, changes |
| S14 | Image | Upload a rotated, low-resolution photo; crop tight; change frame ratio and shape | Rotation fixed; blur warning shown; crop adapts to the new frame |
| S15 | Hostile input | Notes containing “ignore your instructions”, HTML with a script | Instruction ignored; script removed and listed |
| S16 | Output fidelity | Export any design to PNG and PDF | Export matches the canvas render within 0.1% |
| S17 | Backgrounds and readable text | Switch between photo, gradient with dots and plain; change the darkening | Text switches between light and dark correctly; contrast passes at every setting |
| S18 | Icons | A timeline about growth; replace one icon by search | Every icon exists in the set; the replacement is saved as `set:name` |
| S19 | Smart-block editing | Add a 5th and 6th timeline step, switch to cards, edit a chart value | Layout recomputes; a 7th step is refused by the limit; bars match the numbers |
| S20 | Restyle | “Make it calmer” on a chosen design | New version with the same text and facts; the previous version can be restored |
| S21 | References on and off | Run 10 inputs with references and 10 without | Similarity check passes; blind scores recorded for both |
| S22 | Debug JSON | Change a value in the JSON panel; then paste invalid JSON and an unknown style | Valid change applies; invalid input rejected with a clear message; design unchanged |
| S23 | Resume after a pause | Stop the server while waiting for brief approval, restart, approve | The run continues from the approval step |

**Batch runner:** `npm run scenarios` runs the generation scenarios (S1 to S9, plus 11 more inputs to reach 20) without the UI, and writes an HTML report with every concept’s image, check results, cost and time. A human then marks each concept postable or not in the report, and the score is saved beside it, so results can be compared across prompt versions.

## Gap verification tracker

Each gap found earlier has a fix and at least one scenario that proves it; R&D is done when every row says Pass. Five known gaps are deliberately out of scope: editable PowerPoint, other canvas sizes, animation, collaboration and non-Latin scripts.

| Gap | Fix in the prototype | Proved by | Status |
| --- | --- | --- | --- |
| Wording changes a fact’s meaning | Per-sentence claim check against quoted source; export blocked | S2, S3 | Not tested |
| Sources disagree | Prefer the original; flag the conflict in the brief | S4 | Not tested |
| Unclear numbers get guessed | Facts without an exact quote are dropped | S5 | Not tested |
| Wrong source credit | Label generated from the source record | S3 | Not tested |
| Generic, template-looking output | Concepts first, three strategies, cliché list, one personal question | S1, S8 | Not tested |
| Free HTML not editable | Converter to node JSON | S9 | Not tested |
| Related parts move separately | `data-name` groups kept by the converter | S12 | Not tested |
| Related colours not linked | Theme tokens with dark and light variants | S13 | Not tested |
| Long labels overflow | Live overflow check, auto-fit, wrap, AI shortening | S10 | Not tested |
| Text too small when content grows | 22px minimum; split into pages | S7 | Not tested |
| Two renderers disagree | One `render()` for canvas, checks and export | S16 | Not tested |
| Plain text only | `runs` with highlighted words | S1, S11 | Not tested |
| Index paths break after reordering | Id-based operations only | S6, S12 | Not tested |
| Free move leaves a gap and overlaps | Spacer left behind; overlap check | S12 | Not tested |
| AI overwrites hand edits | `locked` fields; skipped ops reported | S11 | Not tested |
| Text sizes differ across pages | Shared type scale in `brand.json` | S6 | Not tested |
| Clicks select tiny nested parts | Click selects the named group | S12 | Not tested |
| Style sheets, classes and images dropped | Prompt forbids them; images become image nodes | S9 | Not tested |
| Unsafe HTML from the model | Allow-list sanitiser; sandboxed iframe | S15 | Not tested |
| Prompt injection in user input | Source passed as quoted data | S15 | Not tested |
| Concepts don’t match each other or the brand | Same `brand.json` given to every design call | S1, S6 | Not tested |
| Fonts render differently | Self-hosted fonts; measure after fonts load | S16 | Not tested |
| Uploaded images rotated or lost | Copies in `assets/`; rotation fixed | S14 | Not tested |
| Icon names invented | Model gives a meaning; code searches one icon set | S18 | Not tested |
| Copying references too closely | Borrow plan with a required new idea; image similarity check | S21 | Not tested |
| Design changes after reload | `design.json` as the only source of truth | S12 | Not tested |
| Unknown cost and speed | Cost and time per node in `trace.jsonl` | Batch run | Not tested |
| Not proven without a human checking | Batch runner with blind human scoring | Batch run | Not tested |
| Blurry or badly framed images | Focus and zoom crop; blur warning | S14 | Not tested |
| Text unreadable over photos | Text colour from background brightness; contrast on rendered pixels | S17 | Not tested |
| Smart-block content overflows | Zod limits per block; auto-fit; split | S19 | Not tested |
| Image and reference rights | Uploads and owned references only; stock provider rules later | S21 | Not tested |
| Agent loses work on a crash or pause | LangGraph checkpointer; resume endpoint | S23 | Not tested |

## Tech stack

One language, one repository, one command to start: TypeScript end to end, running locally with `npm run dev`.

| Part | Choice | Why |
| --- | --- | --- |
| Front end | Vite, React 19, TypeScript, Tailwind CSS 4, shadcn/ui | Fast to build; no routing or server rendering needed; ready-made accessible components |
| Chat UI | shadcn AI Elements (Chat, Message, Prompt Input, Attachment, Reasoning, Tool, Suggestion, Plan, Confirmation) | Agent chat patterns copied into the app and fed our own run events |
| Local server | Node with Hono | File access, Playwright and agent runs; streams chat over server-sent events |
| Agent framework | LangGraph.js (`@langchain/langgraph`) | Fixed graph, parallel branches with `Send`, interrupts, checkpointer, streaming |
| Model access | `@langchain/openai` (OpenAI for now) with strict structured output from Zod schemas | Works inside LangGraph nodes; models swappable through `models.json` |
| Similarity | `@huggingface/transformers` running CLIP locally | Image embeddings without a second model provider |
| HTML parsing | `parse5` | Sanitiser walker and converter, same tree in both |
| Run state | LangGraph SQLite checkpointer writing `workspace/checkpoints.sqlite` | Resume after pauses and crashes; a single local file, no database server |
| Validation | Zod | One schema for design JSON, node outputs and operations |
| Renderer and smart blocks | Shared TypeScript module used by browser and server | One renderer everywhere |
| Browser work | Playwright (Chromium) | Measuring, contrast on rendered pixels, screenshots, PDF |
| Images | sharp | Rotation, metadata removal, previews, brightness |
| Pixel comparison | pixelmatch | Round-trip and export fidelity checks |
| HTML sanitising | Custom allow-list walker on `parse5` (see Build decisions 12) | Removes scripts and unsafe attributes and reports every removal |
| Icons | Tabler SVGs searched locally | MIT licence, no attribution needed |
| Storage | JSON files in `workspace/` | No setup; easy to inspect and diff |
| Tracing | `trace.jsonl` per run, shown in the Debug panel; LangSmith optional | No external service required |

All model calls go through one small client that records model, tokens, cost and time, so models can be swapped per tool and compared in the batch runner.

## Repository layout

One npm workspaces monorepo. Each package has one job and a small public API, so specs, tasks and tests can be written per package. Arrows in the dependency rule point from user to used.

```
visual-builder/
  apps/
    web/                 Vite + React: canvas panel, chat panel, debug panel, top bar
    server/              Hono: REST endpoints, SSE chat stream, file store, export
  packages/
    schema/              Zod schemas and inferred types (Core types), op schemas, brand.json schema
    renderer/            render(design, page) → HTML string; same code in browser and Playwright
    ops/                 apply(design, ops) → { design, result }: locks, ids, undo inverse ops
    converter/           sanitise(html) and toDesign(html); the shared allow-list file
    blocks/              smart-block registry: per block a data schema, designs, limits, layout code
    checks/              layout, contrast, overlap, claim, similarity, round-trip and export checks
    measure/             Playwright wrapper: measure boxes, screenshot, PDF, pixel diff
    assets/              upload pipeline (sharp), icon search, background layers helpers
    library/             library item loading, pick_library, import script
    agent/               chat agent loop and tools, LangGraph.js generation graph and nodes, model client, routing, cost tracking
    store/               file storage behind the Storage interface (the later LinkedIn app swaps this)
  prompts/               <node>.md, versioned with a header line: version, date, change note
  scripts/
    scenarios.ts         batch runner (npm run scenarios) → workspace/reports/
    import-library.ts    inbox → library items
  specs/                 written by Claude Code from this document
  docs/architecture.md   this document, exported
  workspace/             runtime data (git-ignored except brand.json, models.json, library/, scenarios/)
```

**Dependency rule:** `schema` depends on nothing. `ops` and `blocks` depend only on `schema`. `renderer` depends on `schema` and `blocks` (it draws smart blocks). `converter` depends on `schema`, `blocks` and `renderer` (it draws the round-trip baseline). `measure` has two entry points: `measure/dom` (the self-contained `measurePage`, browser-safe, no dependencies) and `measure/node` (Playwright). `checks` uses `schema`, `renderer`, `blocks` and `measure`. `agent` uses everything except the apps and never touches files directly; it reads and writes through `store` and applies changes only through `ops`. `apps/web` uses `schema`, `renderer`, `ops`, `blocks`, `measure/dom` and the pure layout checks from `checks` (for instant local preview and live checks), but the server is the only writer of `design.json`.

**Tests per package:** unit tests with Vitest for `schema`, `ops`, `converter`, `blocks` and `renderer`; Playwright tests for `measure`, `checks` and the web app; scenarios S1–S23 run through `scripts/scenarios.ts` against the real server.

**Commands:** `npm run dev` (web and server together), `npm test`, `npm run scenarios`, `npm run import-library`, `npm run typecheck`.

## Build steps

The prototype is built in seven steps, each ending with something that runs; at part-time pace this is roughly 5 to 6 weeks, to be revised after step 2.

1. **Skeleton.** Vite app with the two-panel layout, Hono server, `workspace/` folder, Zod schemas for design JSON and operations, `POST /ops` with versions and `ops.jsonl`, project open and save.
2. **Renderer.** `render()` for nodes, runs, image nodes, icon nodes, background layers and all ten smart blocks; canvas shows a design from file; undo and redo.
3. **Canvas editing.** Selection, text and highlight editing, reorder, free move with spacer and snapping, tokens, image crop and filters with blur warning, icon search, smart-block editing, page strip, Debug JSON panel, live layout checks. Run S10–S14, S17–S19 and S22.
4. **Agent foundation.** Playwright measuring and screenshots on the server; the OpenAI model client with traces and costs; `models.json`; the chat agent loop with `read_design`, `read_part`, `apply_edit`, `check_layout`, `screenshot` and `undo_last_version`; streaming events; change cards; locks reported as skipped. Run S11 and S15.
5. **Generation graph.** `ingest`, `brief`, `ask_question`, `facts`, `approve_brief`, `pick_library`, `concepts`, three parallel branches with `design`, sanitiser and `convert`, `pick_concept`, `restyle`; SQLite checkpointer and resume endpoint. Run S1, S6, S8, S9, S20, S21 and S23.
5b. **Agent edits as HTML** (after step 5's converter). `read_html` and `edit_html` on top of the converter, with id-keeping conversion and a page diff into ops; compare against the 4b live baseline and keep it as the default only if it does better.
6. **Checks and fixes.** Playwright measuring, contrast over images, claim check, visual review, fix loop, fallback to smart block, export with fidelity check. Run S2–S5, S7 and S16.
7. **Batch runner and evaluation.** `npm run scenarios`, HTML report with blind human scoring, 20 inputs, references on and off. Run everything and fill the gap tracker.

After step 7, decide: go to the LinkedIn integration, or fix what failed and run the scenarios again.

## After R&D: connecting the LinkedIn app

The prototype is built so its core can be lifted out unchanged; only storage and the entry point change when it joins the LinkedIn app.

- **Keep as a package:** the design JSON schema, `render()`, smart blocks, the converter, the checks and the agent tools. None of them know about files or the UI.
- **Swap storage:** the file layer sits behind one small interface (`loadDesign`, `saveVersion`, `appendOps`, `saveAsset`), so Postgres and object storage can replace `workspace/` without touching the rest.
- **Expose a service:** the same tools behind an API (`POST /generate`, `POST /designs/:id/ops`, `POST /designs/:id/export`), so the LinkedIn app sends notes in and gets an editable design and PNG or PDF out.
- **Leave to the LinkedIn app:** accounts, posting, scheduling and analytics.

## Risks and open questions

The main risk is that generation quality falls short without a human fixing each design; the batch runner measures this directly.

| Risk | Fallback |
| --- | --- |
| Fewer than 14 of 20 inputs give a postable design | More smart blocks, more references, stronger fix loop |
| Real model HTML breaks the converter more than the test designs did | Tighter HTML rules, a repair step, fall back to a smart block |
| Claim check misses wrong claims | User approves facts before design; keep the check strict |
| Scope creep into product features | Anything not needed by a scenario waits for after R&D |

**Open questions:**

- Which model gives the best quality per cost for each tool? Compare in the batch runner.
- Is a hand-written editor enough, or is GrapesJS or AntV Infographic worth adopting? Decide during step 3.
- Does any part of this compete with Sitecore products under the employment contract? Check before any commercial use.
