# How the visual builder makes and edits a post

*For review by the architect and the senior prompt engineer. First written 2026-12-19 for the classic steps; rewritten 2026-12-22 (two-agent plan phase 5): single posts are now made by two agents (section 3), carousels by the classic steps (section 4).*

The visual builder turns a short input (an idea, notes or a link) into a finished 1080×1350 social post (one page or a carousel of up to 8), then lets the user change it by chatting. This document explains every step, which prompt it uses, what goes in and out, and what code checks around it. The prompts themselves are in `visual-builder/prompts/` and `visual-builder/skills/`; read them alongside this.

---

## 1. The big picture

There are now three flows. **Single posts** are made by the two agents of section 3, the default since 2026-12-22. **Carousels** (and single posts when the composer's Engine switch says Classic) are made by the classic chain of steps of section 4, described below as it was first written. **Editing** by chat is section 5.

There are two flows:

1. **Generation**: input → brief → facts → three concepts → three designs in parallel → the user picks one → saved. Built as a LangGraph graph with checkpoints (SQLite), so a run survives a server restart and pauses for the user at two points.
2. **Editing**: the user asks for a change in chat → an agent edits the design with tools → a reviewer model looks at screenshots → up to 2 polish rounds → saved.

```mermaid
flowchart TD
  A[User input: idea / notes / link] --> B[ingest<br/>code: fetch and split into paragraphs]
  B --> C[write_brief<br/>LLM: brief.md]
  C -->|input has no angle and no number| Q[ask_question<br/>PAUSE: user answers]
  Q --> D
  C --> D[find_facts<br/>LLM: facts.md + code verifies quotes]
  D --> E[approve_brief<br/>PAUSE: user edits/approves]
  E --> F[pick_library<br/>code: choose reference designs]
  F --> G[make_concepts<br/>LLM: concepts.md + code checks they differ]
  G --> H1[branch c1]
  G --> H2[branch c2]
  G --> H3[branch c3]
  subgraph branch [one branch per concept, in parallel]
    direction LR
    X[design<br/>LLM: design.md] --> Y[convert<br/>code: HTML to editable design] --> Z[check<br/>code: layout and rule checks]
  end
  H1 & H2 & H3 --> P[pick_concept<br/>PAUSE: user picks, or asks for 3 more]
  P -->|three more| G
  P -->|carousel| K[build_carousel<br/>LLM: design.md + design_page.md per page]
  P -->|single| S[finalize<br/>code: save version]
  K --> S
```

**Design principle used throughout:** the model writes; code checks. Every model output is a strict JSON schema. If it fails validation (or a code check), the model gets **one** repair call with the error message. Facts are verified against exact quotes by code, not trusted from the model.

---

## 2. Models and cost

All model choices live in one file: `workspace/models.json`. Each step ("node") maps to a tier.

| Tier | Model | Reasoning effort | Steps using it |
|---|---|---|---|
| strong | gpt-6-luna | medium | content_agent and design_agent (two agents, 120 s and 150 s, with their thinking kept); brief, facts, concepts, design, design_page, restyle, fix, fallback (classic) |
| cheap | gpt-6-luna | low | claim_check; chat_agent, at its own effort, medium |
| vision | gpt-6-luna | low | design_review, visual_review, library_import |
| embedding | text-embedding-3-small | – | concept similarity check, library search |

Price (gpt-6-luna): $0.10 per 1M input tokens, $0.01 cached, $0.50 output.

A node may also be an object, `{ "tier": "strong", "effort": "low", "timeoutMs": 150000 }`. Time limits per call: design, design_page, restyle, fix, fallback and revise 150 s; sketch 60 s; design_review, visual_review and claim_check 90 s; every other step 60 s. A step with a limit above 60 s retries a timeout once; rate limits and server errors are still retried twice. A timeout is marked `timeout: true` in `trace.jsonl` and counted in `metrics.json`.

**Prompt order for caching:** OpenAI caches a prompt's longest shared beginning. So the design prompts start with what every call shares: the rules (`design.md` filled with the brand values and the design skill), the allow-list and the brand kit. After those comes `## This post`: platform, the concept theme's colour tokens and the block catalogue (no example by default since vb4 P2.2). The task comes last. `metrics.json` counts the calls that hit the cache (`cachedCalls`).

**Measured in a real run** (Instagram post "4 simple habits for better sleep", single page):

| Step | Tokens in / out | Cost |
|---|---|---|
| brief | 562 / 565 | $0.0003 |
| facts | 550 / 488 | $0.0003 |
| concepts | 972 / 2,223 | $0.0012 |
| design, one concept, first try | 3,741 / 1,063 | $0.0006 |
| design, same concept, repair | 3,813 / 4,240 | $0.0022 |
| **whole run, 3 concepts** | | **≈ $0.0075, ~90 s** |
| one chat edit (9 agent steps + 1 review) | | ≈ $0.0033, ~40 s |

Cost caps per run: $1.00 single, $2.50 carousel (`COST_CAP_USD` in `packages/schema/src/constants.ts`). Earlier the strong tier was gpt-6.2-sol: the same S1 test cost $0.16 instead of $0.006, with somewhat better layouts.

---

## 3. Generation with the two agents (single posts, the default)

*Added 2026-12-22 with phase 5 of `docs/two-agent-plan.md`. The plan holds the reasons; this section says what runs.*

A single post is made by two ReAct agents that remember, reason and write to each other: a **content agent** that owns the words and facts, and a **design agent** that owns layout and visuals. There is no orchestrator agent and no separate judge: code runs the graph, keeps the limits, checks the words and saves every step. The composer's **Engine** switch ("Two agents" / "Classic") picks the system for a new single post; a carousel always uses the classic steps (section 4). The scenario runner keeps classic as its default (`--engine team` for the agents), because its scenario lists include carousels.

```mermaid
flowchart TD
  A[Your idea, notes or link] --> I[ingest<br/>code: sources and paragraphs]
  I --> C[content agent<br/>save_facts, save_copy, message_designer]
  C --> W{{approve_copy<br/>PAUSE: the words card}}
  W -->|a comment| C
  W -->|approved| D[design agent<br/>plan_directions: three directions]
  D --> D1[draft c1] & D2[draft c2] & D3[draft c3]
  D1 & D2 & D3 <-->|message_content / message_designer| CA[content agent, its own copy per draft]
  D1 & D2 & D3 --> P{{pick_concept<br/>PAUSE: pick a draft, or three more}}
  P -->|three more| D
  P --> Q{{question noted during the draft<br/>PAUSE, only then}}
  Q --> PO
  P --> PO[polish<br/>the same designer, a craft pass]
  PO --> F[adopt_words, finalize, claim_check<br/>code]
```

### 3.1 The words (content agent, `prompts/content_agent.md`)
- **Tools:** `read_source` (the safe fetcher), `save_facts` (code checks each quote is in the source and the numbers match), `save_copy` (the whole set of words: headline and up to two others, items, labels, source line, call to action, what matters most, what could be drawn; code checks limits, required terms, numbers against facts, and runs the claim check on new words), `ask_user` (at most 2 questions before the drafts), `message_designer` (ends its turn).
- **Limits:** 8 tool calls from the input to the words; 4 for each later answer (`TEAM_LIMITS` in `packages/schema/src/team.ts`).

### 3.2 approve_copy (pause, the words card)
`CopyReview.tsx` shows every text with the facts and quotes behind it, what is still unsettled, what changed since the last look, and the content agent's letter to the designer. The user edits texts (their words are marked as theirs and the agents keep them), then **approves**, or writes a comment: **Ask for this change** sends it back to the content agent, which saves new words and shows the card again. On approval the designer receives the words with the letter (`source/handover.md`).

### 3.3 Directions and drafts (design agent, `prompts/design_agent.md` + `skills/art-direction/SKILL.md`)
- `plan_directions` plans three different directions (post type, main visual, background, text design); code refuses ones that are too alike.
- The three drafts run at once (LangGraph `Send`). Each draft has **its own copy** of both conversations and of the words, so one cannot disturb another.
- **Tools in a draft:** `draw_page` (whole page as HTML, at most 3 per draft), `edit_page`, `go_back`, `find_icon`, `make_picture` (at most 2 per run), `message_content`, `submit_design`. A screenshot and the measurements come back after every change. `draw_page` (from the second), `edit_page` and `submit_design` start with a written `review`: what it sees, what is wrong, what it will do.
- **The conversation:** `message_content` ends the designer's turn; code attaches the user's request, the current words, the screenshot, the words not on the page yet and the empty areas, and the content agent answers with `message_designer` (saving new words with `save_copy` when they change). At most 3 conversations per design, the draft and its polish together. A message under 25 words is sent back once.
- **Limits:** 10 steps and 2 minutes per draft (then 2 late steps). Code blocks only real breakage at `submit_design` (cut-off text, words that are not approved, an empty bottom); everything else is information for the designer.

### 3.4 pick_concept and the polish
The picker shows each draft's newest page while it is drawn (`draft_updated`), then the finished drafts. **Preview → Use and polish this** picks one. A question the draft's content agent noted is asked now (one question; three drafts asking at once would be confusing). The designer then polishes the picked draft in the same conversation: a craft pass (alignment, equal gaps, line breaks, tones), then the biggest weakness; at most 8 steps, one new drawing and 75 seconds. **Stop and keep this** (`POST /api/runs/:id/finish-polish`) ends the polish before the designer's next AI call; the run saves the best version it has.

### 3.5 Saving
`adopt_words` makes the picked draft's words the project's (`source/copy.json`, `brief.json`, `facts.json`); `finalize` and `claim_check` are the classic ones (4.11, 4.12). The app then shows **Words after design**: the texts that changed from the approved words, facts added from the sources, and labels the designer added (`copy_changes` event).

### 3.6 What the app shows while they work
Every agent step sends events that the chat folds into lanes, one for the words, one for the directions and one per draft (or its polish), built from AI Elements components (`apps/web/src/components/ai-elements/`: Chain of Thought, Reasoning, Tool, Shimmer, adapted to our events and to Base UI):

| Event | Shown as |
|---|---|
| `agent_step` | The step: who, what it is doing, its `review` ("What it sees"), its thinking summary ("What it thought", from the Responses API with `summary: auto`), and the tool with short arguments (a page's HTML is only counted) |
| `agent_tool_result` | The tool's answer under its step, red when refused |
| `agent_message` | The message between the agents, in full, with the one it answers |
| `draft_updated` | Each new page version as a picture, with how many problems still block it |
| `polish_started`, `polish_done` | The polish card, and the end of the lane |
| `copy_changes` | The card of changed words |

The lanes are folded; the header of a running lane says live what is happening ("Designer: Drawing the page…"). After a reload during a run, the lanes are rebuilt from `runs/<run>/events.jsonl` (and the chat run that started it).

### 3.7 Saving every step, and Continue
Every step of a two-agent run is saved in `workspace/checkpoints.sqlite` (AI calls before their tools, so a crash never pays for the same call twice). A server stop marks such a run `stopped`; the app shows **The last design run was stopped** with **Continue** (`POST /api/runs/:id/continue`), which goes on from the last saved step and rebuilds the cost from `trace.jsonl`. Nothing continues by itself, because that spends money. **Discard** cancels it.

### 3.8 Tracing
One Langfuse trace per post (`design-post`), with each agent turn, AI call, tool and message, and the drafts side by side (plan B8). `metrics.json` has `team.drafts`: draws, edits, conversations, words changed, refused submits and why each draft and polish stopped (`user` when stopped by hand).

---

## 4. Generation with the classic steps (carousels; single posts when Classic is chosen)

### 4.1 ingest (code, no model)
- **Does:** turns the input into numbered sources (`s1`, `s2`…) split into numbered paragraphs (`p1`, `p2`…). Links are fetched (every redirect hop and resolved IP is checked against private addresses).
- **Out:** `source/source.json`, `source/notes.md`.
- **Why paragraphs:** facts must later quote one exact paragraph.

### 4.2 write_brief (LLM, `prompts/brief.md`)
- **Does:** writes the brief the designer works from.
- **In:** the sources, wrapped in `<untrusted_source>` tags.
- **Out (JSON):** `audience`, `coreMessage` (≤140 chars), `angle` (a take, not a topic), `tone`, `format`, `pages` (carousel only, 3–8), `mustInclude` (exact phrases to keep), `strategyHints` (ranked: metaphor, example, data, contrast, story), `topicTags`, `missing`.
- **Key rules:** never add facts not in the input. `missing` is set only when the input has **no personal angle and no number**; then it asks one question.
- **Real example output:** audience "People looking for better sleep"; core message "Four simple habits can help make a better sleep routine."; mustInclude = the four habit phrases.

### 4.3 ask_question (pause, only if `missing`)
The run stops and shows the question. The answer becomes another source.

### 4.4 find_facts (LLM, `prompts/facts.md`, then code)
- **Does:** lists the facts the design may state, each backed by an exact quote.
- **Out (JSON):** per fact `claim` (≤200 chars), `quote` (character for character from ONE paragraph, ≤300 chars), `sourceId`, `paragraphId`; plus `conflicts` and `sourceRoles` (original / secondary / unknown). At most 12 facts.
- **Code after it (`nodes/verifyFacts.ts`):** drops any fact whose quote is not really in that paragraph, and any claim whose numbers do not appear in its quote (rounding allowed). Detects number conflicts between facts. Durations in weeks, months and years and clock times ("2pm" = "14:00") count as numbers, so "4 weeks" in a quote does not back "4 months".
- `facts.md` version 3 treats as facts: a list's lead sentences, the framing intro ("From last year's migration…") and times.

### 4.5 approve_brief (pause)
The user sees audience, core message and the facts with their quotes, can edit or remove them, then clicks Continue. Code refuses an edited claim that introduces a number not in its quote.

### 4.6 pick_library (code)
Chooses a few reference designs from `workspace/library/` by format and topic tags (seeded per run, so it is repeatable). Concepts may borrow their structure, never their text, numbers or images.

### 4.7 make_concepts (LLM, `prompts/concepts.md`, then code)
- **Does:** three genuinely different ideas for how the core message lands at a glance.
- **Out (JSON), per concept (prompt v4, vb4 P2.1):** `strategy` (three different ones), `idea` (≤120 chars), `headline`, `direction` (the art direction: `family` from the composition families, `theme` from the brand themes, `type` treatment, an ASCII `wireframe` of at most 14 lines × 40 characters, the `boldMove`, the `material` (type, icons, diagram, number, or image when the run can still make a picture), `imageBrief`, and which generic defaults it `avoid`s), `approach` (`free` = drawn HTML/SVG, or `block` = a smart block), `block`, `borrows`, `newIdea`, `pages` (carousel plan).
- **Key rules:** `data` strategy and number blocks only when an approved fact has a number. Avoid the topic's listed clichés (`workspace/cliches.json`) and the tells of generated design (`{{avoidList}}`, the Avoid section of `skills/social-post-design`).
- **Code after it (`nodes/conceptsDiffer.ts`):** three different strategies and three different families; at least two themes; at least one family that is not `grid` or `stacked-rows`; not every wireframe a stack of identical boxes; a theme the brand has; image material only for as many concepts as the run can still make pictures, each with an `imageBrief`, and `image-led` only with a picture; a headline of at most 10 words; a carousel plan that covers every brief item; a planned smart block within that block's limits; and no two concepts that read alike (embedding cosine of idea + headline below 0.88). On failure: the one repair call, which names the problem. What a second miss leaves is settled by code (an unknown theme becomes the default, an image direction without a picture uses icons and gives up the `image-led` family, a block that cannot hold the items becomes a free layout).
- **"Three more":** the user can ask again; earlier ideas are passed with their strategies and families, and at least two families must be new.
- **The picker** shows each concept's direction in one line: family · theme · bold move.

### 4.8 branch: design → convert → check → revise → review (one per concept, in parallel)

**Does the post need a picture?** The concepts call decides this first, by what the post is about: a `reason`, then `picture.needed` (both kept in the trace). Yes when the subject is something people see in the world (a body moving, food, a plant, a place, a product, one scene of a personal story). No for work, software, ideas and data, where a picture could only decorate. On yes, usually one of the three concepts uses it, so the user can choose; on no, code lets no concept use one.

**make_image (vb4 P3.3, only when a concept's `material` is `image`)**, `nodes/makeImages.ts`, before that concept's design call and in parallel with the other branches. A cheap call (`prompts/image_brief.md`, node `image_brief`) turns the concept's image brief, the brand's `imageStyle` (brand.json) and the theme colours into one image prompt, an aspect and an alt text. Code adds "no text, no logos, no real people". `ModelClient.image()` makes one PNG, `processUpload` normalises it, and it is stored as a project asset with `rights: "generated"`, its prompt and its alt text. The design call is given the asset id and sees the picture.
- **Switch:** the `image` block of `workspace/models.json`. With `enabled: false` no concept is offered a picture. A run on the fake model never calls OpenAI for one.
- **Limits:** at most `MAX_GENERATED_IMAGES` (2) pictures per run, "three more" included. The estimated price (`usdPerImage`) must fit under the run's cost cap before the call; the real cost comes from the token usage when the answer has it.
- **No picture** (off, over the limit, no money, refused, timed out): the concept is designed anyway, told to use type, icons or a diagram. A picture that timed out is not asked for again, since it may have been billed.

**design (LLM, `prompts/design.md` v4, vb4 P2.2)**, built in `nodes/design.ts`. The designer draws the concept's direction: hard rules (canvas, usable area, footer, facts, roles, type scale, colour pairs), the avoid-list, and "scale before you spread"; sizes per role, height arithmetic and gap limits from P1 (back in version 8, after P2 scored lower), no fixed skeleton and, by default, no example (`models.json` `design.designExamples: "other-family"` sends one example of another family as a quality bar). The system prompt (under 17,500 chars) is assembled from:
1. `prompts/design.md` with the brand values, the avoid-list and the design skill (without its Avoid section, so the list appears once).
2. Allowed HTML tags and inline CSS (generated from code: the sanitiser's allowlist).
3. The brand kit without colours: fonts, type scale, spacing, margin, radius.
4. `## This post`: platform, the colour tokens of the concept's theme (vb4 P2.3: the direction's `theme` picks the brand theme; the saved design records it), and the block catalogue only when the concept uses a block.

The user message carries the brief, must-include wording, approved facts, the chosen concept, and (when there is a library) reference descriptions and screenshots.

- **Out (JSON):** per page `role`, `html` **or** `blockJson`, `background` layers; plus `usedFactIds`.
- **Key rules:** one root `<div data-name="Page">` 1080×1350 with 64px margin; the bottom 80px is left free because code adds the brand/source footer there; text in real text elements; `data-fact="f3"` on text that states a fact; colours only `var(--token)` or hex; sizes only from the type scale; headline ≤ ~12 words, ≤ 3 supporting lines.
- **Real example:** concept 2 first returned a `beforeAfter` block whose title was over 30 characters and which merged two habits into one line. The code check rejected it; the repair message said *"after.title: at most 30 characters… or give the page as html instead"*. The repair returned ~8,000 chars of HTML/SVG (a messy desk vs a calm bedroom, with the four habits numbered), which became the final design.

**convert (code, `nodes/convert.ts`)**: sanitises the HTML against the allowlist, converts it to the editable design JSON, renders it again and compares pixels with the model's HTML (round-trip check), adds the footer. Anything removed is listed in `lost.json`.

**check (code, `nodes/check.ts`)**: layout checks on the measured page (text cut off, overflow, overlaps, a drawn line through words, text below minimum size, margins), words hidden by a picture or hard to read on one (three screenshots, only for pages with a picture), composition (fill, gaps, hollow panels, rows left without text, carousel pages that repeat an earlier page, a cover that gives the items away), the platform's rules (`platforms.json`: smallest body text, word budget, an error where `strictWords` is set), must-include terms (on a carousel, each on the page it belongs to; the cover alone is held to its own), block data validity, type-scale consistency across carousel pages, round-trip difference. `passed` = no errors; otherwise the concept is shown as `needs_fix` but can still be picked.

Empty space is judged by what is drawn, not by box sizes (vb4 P1.1–P1.2). Drawn content is text, icons, images, blocks and small panels; a panel is a box with its own colour or a visible border. Content is merged into horizontal bands, and the checks read the empty runs between the bands:
- **fill:** the last band ends within 96 px of the bottom of the usable area. Big statements and big numbers are exempt.
- **largestGap:** no empty run between bands is over 96 px. The message names the stretched box that hides the run, for example "Timeline is stretched over 226px of it". On a big statement, the space above and below the focal band may differ by at most 25%. In chat edits a run of 96–343 px is a warning, and one over 343 px is an error.
- **hollowPanel:** a panel over 200 px tall whose content covers less than 55% of its inner height, or leaves an empty run over 120 px inside it.

Diagrams drawn in SVG (vb4 P3.2): filled shapes and closed outlines count as content; lines, long open curves and a wide SVG card do not, so they cannot hide empty space. Words over a filled shape are judged against that shape's colour, and a connector that ends under the shape is not a line through the words. Parts inside an SVG are never "squashed" (a straight connector's box is 0 px high). Arrowheads are SVG `marker`s.

Icons (vb4 P3.1): 32–480 px. The converter asks for the three best icons for a meaning (`packages/assets/src/icons.ts`, with the synonyms in `workspace/icons/synonyms.json`) and takes the first one the page does not use yet; the same meaning always gets the same icon.

Two soft checks (warnings, vb4 P2.4): **restatesHeadline**, a text other than the headline that shares at least 70% of its content words with the headline or the brief's core message (both with three or more), and **repeatedLabel**, the same short text (≤ 4 words) three or more times on a page.

**revise (LLM, `prompts/design.md` + `prompts/revise.md`, vb4 P2.6)**: after the first check the designer looks at its own render once: the page HTML and layout plan, a screenshot with the real footer, the concept's direction and the measured problems (errors and warnings). It writes a critique of at most 6 lines and a verdict. `keep` goes on to the review. `revise` returns the whole page, which goes through convert and check again; code keeps it only if it has no more errors than the original, otherwise the original goes on (also when the revision cannot be converted or the call fails). The critique and the outcome are saved in `concepts/<id>/revise.json`. The self-critique takes the place of fix round 1: after it, one fix round is left before the smart-block fallback. A carousel has no fallback: it gets a second fix round instead, because a block needs several items to show (vb4 P7.1). Carousel content pages (built after the pick) are not revised.

`scripts/replay-checks.ts` re-measures saved designs with the current checks and never calls a model. See `docs/evaluation.md`.

### 4.9 pick_concept (pause)
The user previews each concept full size and picks one, or asks for three more. The preview carries the design's hash and "Use this" sends it back: the run saves exactly that design or refuses.

### 4.10 build_carousel (LLM, `prompts/design.md` + `prompts/carousel.md` + `prompts/design_page.md`), carousels only
Designs the remaining pages one by one. The cover gives the style (fonts, colours, margins, line work); page 2 gives the layout and the sizes the other content pages follow. `prompts/carousel.md` also goes into every other carousel call (cover, self-critique, fixes).
- The cover carries the hook only: two or more of the brief's items on it is an error (`coverItems`).
- Role sizes are compared among the content pages; the cover and the closing page have their own.
- Pages: the user's number, else one per item plus a cover and a closing page. Code writes "Swipe →" in the footer of every page but the last.

### 4.11 finalize (code)
Saves the chosen design as a new version, and the concept's archetype in `source/concept.json` (later edits are judged by it).

### 4.12 claim_check (code, then LLM, `prompts/claim_check.md`)
Every text of the saved design gets a verdict: `supported`, `framing`, `overstated` or `unsupported` (`nodes/claimCheck.ts`, report in `checks/claims.json`).
- **Code judges exact words first:** a text with the words of an approved fact's claim or quote is supported, with no model call. The design may drop a numbering prefix ("Step 1:", "#1", "1.") and change the first letter's case. A bare number in front ("8 hours…") is not a prefix.
- **Code judges numbers next:** a number in a text with no fact link is unsupported; a number that is not in the linked fact's quote is overstated. Smart blocks cannot carry fact links, so their numbers are held to every approved fact. List numbers, page markers, the count of the brief's items ("4 habits") and a source line's own year are not claims.
- **The model judges the rest**: first what the text claims, then the verdict. Advice, slogans, questions and labels claim nothing. `scripts/eval-claims.ts --live` scores the prompt on labelled texts. A text it leaves out, or a failed call, counts as not checked and blocks the export.
- It runs again after a chat edit that changed words (not after a recolour) and before every export. Unchanged texts keep their verdict, so a repeat check costs nothing.

### 4.13 export (code, `export/exportDesign.ts`)
One PNG per page in `exports/v<version>/`. Blocked (409 `claims_open`) while an overstated or unsupported text is neither edited nor accepted. Accepting counts for those exact words only. The dialog also lists the words the agent wrote itself. PDF is not built yet.

---

## 5. Editing by chat

### 5.1 chat_agent (LLM, `prompts/chat_agent.md` + `skills/social-post-design/SKILL.md`)
A tool-calling loop (`agent/runAgent.ts`), at most **8 steps**, at most 4 screenshots, last 2 images kept in context.

**Tools:**

| Tool | What it does |
|---|---|
| `read_design` / `read_part` | the outline or one part's JSON |
| `apply_edit` | many operations in one call: `set` style/attrs/block data, `setRuns` (text), `setToken` (theme colour), `replaceHtml` (redraw a decorative SVG group), moves |
| `screenshot` | renders one page (low/high detail) for the agent to look at |
| `check_layout` | measured problems in pixels |
| `undo_last_version` | only when the user asks to undo |
| `load_skill` | loads an on-demand skill (e.g. carousel design) |
| `generate` / `restyle` | start a full generation, or restyle with all text kept (`prompts/restyle.md`) |

**Key rules:** edit straight from the outline; screenshot after any change that can crowd or cut off the page; locked fields (edited by hand) are skipped and reported; colours as `$token`, sizes from the scale; brand voice for any new text. Reply in 1–3 sentences.

### 5.2 review gate (LLM, `prompts/design_review.md` + `skills/design-review/SKILL.md` + `skills/social-post-design/SKILL.md`)
After the agent's answer, if pages moved or resized, a vision model reviews screenshots plus the measured problems.
- **Scores 1–5** with anchors: hierarchy, focus, balance, typography, spacing, polish.
- **Pass** (code, `reviewPasses`) = every score ≥ 3, average ≥ 3.5, no P0 finding the agent could fix, no measured layout error **of any age** on a reviewed page, and, when the request was about a named problem, that problem gone from a fresh check. An old error on a part the user set by hand is reported to the user instead.
- **A named problem** comes from the message or from "Fix in chat" on a warning. If it is still there after the polish rounds, code adds "Not fixed yet" to the reply.
- **Findings** P0 (broken) / P1 (weak) / P2 (polish), at most 6, each with a concrete fix; `needsUser: true` for things only the user can fix (missing photo or copy).
- On a fail: findings go back to the agent for up to **2 polish rounds** of 4 steps each. Cost cap reached mid-way: the draft is kept and the reply says what was left open.

### 5.3 Other model steps
- **restyle** (`prompts/restyle.md`): redesign the look, every text kept word for word.
- **library_import** (`prompts/library_import.md`, script `scripts/import-library.ts`): describes a reference design (category, style tags, zones, density, colour roles) for the library. Never copies text.

### 5.4 Auto-fit (code, `packages/checks/src/autofit.ts`)
Works on the warning that was clicked: shrinks that part's own text one type-scale step at a time (never below 22px), then the rest of the page's text if that is not enough, and checks the part again after each step. Nothing changes unless the part fits; it never touches the words.

### 5.5 Planned, not wired yet
`split` has a tier in `models.json` but no code calls it.

---

## 6. Safety and guardrails (code, not prompt)

- All user and web text is wrapped in `<untrusted_source>` tags; every prompt says to treat it as data.
- Facts must match an exact quote; numbers must match.
- HTML is sanitised against an allowlist (no `url()`, scripts, classes, event handlers, fixed positioning, filters).
- Link fetching checks every redirect and resolved address (no private networks).
- Per-run cost cap; every model call is traced to `projects/<id>/runs/<run>/trace.jsonl` with prompt, output, tokens, cost and time.
- The same calls go to Langfuse when its keys are in `.env` (`packages/agent/src/trace/langfuse.ts`, names in `trace/names.ts`). One session per project. Traces: `generate-post` (up to the first pause), `continue-post` (after each answer of the user), `answer-message` (a chat message, with the `edit-post` agent and its tools inside) and `check-claims` (before an export). Costs come from `models.json`. A tracing problem never fails a run.

---

## 7. What we saw in testing (2026-12-19, gpt-6-luna)

**Works well**
- Brief and facts were correct and grounded in the input.
- Concepts were three really different ideas using the exact wording.
- The repair loop turned a broken block into a good illustrated layout.

**Weak or broken**
1. **First drafts leave empty space at the bottom.** In script test S1 one concept was two small cards in the middle of an empty page.
2. **The design step does not get the design-quality rules.** `skills/social-post-design/SKILL.md` (balance, "large holes read as unbalanced", reading order) is loaded only by the chat agent and the reviewer, not by `design` / `design_page`.
3. **The prompts are hard-coded to "LinkedIn post"** (`brief.md`, `facts.md`, `concepts.md`, `design.md`) even when the user asks for Instagram.
4. **The chat agent replaced the brand footer instead of adding a line** when asked to "use the empty space at the bottom". The reserved footer area and the agent's view of "empty space" conflict.
5. *(Addressed in phase 3, not yet measured live.)* **The edit agent fixed the wrong text.** The check said "Busy bedside text is cut off"; the agent resized the habit list instead. The reviewer then said "passed" while the cut-off warning was still shown, because the pass rule ignores layout errors the page already had before the edit.
6. *(Fixed in phase 3.)* **App bugs (code, not prompts):** once, "Use this" saved a different concept than the one previewed (not reproduced on a second run); Auto-fit shrank the headline and did not clear the warning.

---

## 8. Questions for the reviewers

**Architect**
1. Is "model writes, code checks, one repair call" the right contract, or should failed concepts go through the planned `fix` / `fallback` steps before the user sees them?
2. Three concepts in parallel triples the design cost. Is that worth it at ~$0.0025 per concept, or should we design one and offer more on request?
3. Should the review gate also run on generation (not only on chat edits), so first drafts are polished before the user sees them?
4. One tier per step in `models.json`: do we want per-step overrides (e.g. a stronger model only for `design`) and automatic fallback to another model when one is deprecated (the gpt-5 family was removed without notice)?

**Prompt engineer**
1. `design.md` is short (~35 lines of rules) next to ~9,000 chars of allowlist, block catalogue and brand kit. Is the creative guidance strong enough, and should `social-post-design` be included in the design step?
2. How should the reserved footer area be explained so neither the designer nor the chat agent treats it as "empty space"?
3. The platform name is fixed to LinkedIn. Should the platform (Instagram, LinkedIn…) become a brief field that every prompt receives?
4. The block-vs-HTML choice: the first design picked a block whose limits it then broke. Should the concept step see the block limits, or should the design step default to HTML?
5. The chat agent runs at low reasoning effort and picked the wrong part to fix. Medium effort, a clearer "find the part named in the check" rule, or both?
6. Are the review anchors and pass rule strict enough? In testing it passed a page with a visible cut-off warning, because only new errors fail the review. Should an edit that was asked to fix an error be required to clear it?

---

## 9. Where things are

| What | Path (under `visual-builder/`) |
|---|---|
| Prompts | `prompts/*.md` (version header at the top of each) |
| Skills (design rules, review rubric, carousel) | `skills/*/SKILL.md` |
| Model choice and prices | `workspace/models.json` |
| Generation graph (classic) | `packages/agent/src/graph/graph.ts`, `branch.ts` |
| The two agents | `packages/agent/src/team/` (`graph.ts` the run, `draft.ts` a draft and its polish, `loop.ts` one agent's turn, `visible.ts` what the app sees), `prompts/content_agent.md`, `prompts/design_agent.md`, `skills/art-direction/SKILL.md` |
| The app's view of the agents | `apps/web/src/chat/agentWork.ts`, `AgentWorkView.tsx`, `CopyReview.tsx`, `PolishCard.tsx`, `StoppedRunCard.tsx`, `components/ai-elements/` |
| Run routes (resume, continue, finish-polish, cancel) | `apps/server/src/routes/runs.ts`, `packages/agent/src/graph/runs.ts` |
| Steps | `packages/agent/src/nodes/*.ts` |
| Model client (schema, one repair, retries, tracing, cost) | `packages/agent/src/models/client.ts` |
| Chat agent and review gate | `packages/agent/src/agent/runAgent.ts`, `reviewGate.ts`, `packages/agent/src/review/designReview.ts` |
| Limits (cost caps, steps, review thresholds) | `packages/schema/src/constants.ts` |
| Test scenarios | `workspace/scenarios/*.json`, run with `npx tsx scripts/run-scenario.ts S1 --live` |
| Full prompt + output of every call in a run | `workspace/projects/<project>/runs/<run>/trace.jsonl` |
