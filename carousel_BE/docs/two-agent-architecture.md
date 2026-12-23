# Architecture: the two-agent system

*Written 2026-12-22 for a reader who is new to this project. It describes the system as it is built today (commit `d6f4c53`, branch `vb/langfuse-tracing`). The plan behind it, with the reasons for each decision and the test results, is `docs/two-agent-plan.md`. The older one-shot system is described in `docs/architecture.md` and `docs/how-generation-works.md`.*

---

## 1. What the system does, in one minute

A user gives an idea, some rough notes or a link. The system returns **a finished LinkedIn post image** (1080×1350), built as real HTML that stays editable afterwards.

Two AI agents do the creative work together, like two colleagues in a small studio:

- The **content agent** is the copywriter. It reads the material, saves the facts with their exact quotes, and writes the words of the post.
- The **design agent** is the art director. It plans three different visual ideas, draws each one as a page, looks at a screenshot of what it drew, and improves it until it is good.

They **talk to each other in plain language** when one needs something from the other ("the middle of the page is empty, can you give me 2 or 3 short examples?").

Around them, ordinary **code** (not AI) checks everything that can be checked exactly: that facts are really in the source, that the page shows only approved words, that no text is cut off or unreadable, that the run stays within its time and money limits. Code also saves every step, so a run can pause for the user and continue later, even after a server restart.

The **user** is asked twice: once to approve the words, and once to pick one of three designs.

> **Why two agents?** The previous system was a fixed chain of nine separate AI calls. Each call started with no memory, so a criticism found in one step never reached the step that fixed the page, and when content was missing nobody could ask for more. Two agents that remember their own work and can ask each other fix both problems. The owner chose this flow as the way forward on 2026-12-22.

---

## 2. Status today

| Area | State |
|---|---|
| Content agent, design agent, their conversation, 3 drafts, pick, polish | **Built and tested**, with the fake model and on the real model (`gpt-6-luna`) |
| Last real test (run `p4-T`, 7 real published posts redesigned) | 21 designs, all ready, $1.09 in total, 163–220 s per post |
| How to start a run | **Only from the command line** (`scripts/run-scenario.ts --engine team`) |
| Web app | **Not connected yet** (phase 5). The server and the app still start the old system |
| Post formats | **Single posts only.** Carousels still use the old system (phase 6) |
| Model | `gpt-6-luna` for everything (owner's rule: never `sol`, never `terra`) |

The old system (called `classic`) still exists beside the new one (called `team`). A switch chooses between them. Nothing of the old system is removed yet.

---

## 3. The main parts

```mermaid
flowchart LR
  U[User] <--> APP[Web app<br/>apps/web]
  APP <--> SRV[Server<br/>apps/server]
  CLI[Scenario runner<br/>scripts/run-scenario.ts] --> RUN
  SRV --> RUN[Run manager<br/>graph/runs.ts]
  RUN --> TG[Two-agent graph<br/>team/graph.ts]
  RUN --> CG[Old graph<br/>graph/graph.ts]
  TG --> CA[Content agent]
  TG --> DA[Design agent]
  CA & DA --> LLM[OpenAI<br/>gpt-6-luna]
  DA --> PIPE[Page pipeline<br/>convert, check, screenshot]
  TG --> DB[(checkpoints.sqlite<br/>every step saved)]
  TG --> FS[(workspace/ files<br/>pages, pictures, words)]
  TG -.-> LF[Langfuse<br/>tracing, optional]
```

| Part | What it is | Where |
|---|---|---|
| Web app | React + Vite screen: canvas on the left, chat on the right | `apps/web` |
| Server | Hono HTTP server on 127.0.0.1:8787, streams progress to the app | `apps/server` |
| Run manager | Starts, pauses, resumes and stops runs; picks the engine | `packages/agent/src/graph/runs.ts` |
| Two-agent graph | The whole flow of one post, as a LangGraph graph | `packages/agent/src/team/graph.ts` |
| Agents | Prompts, tools and the shared "think and act" loop | `packages/agent/src/team/` |
| Page pipeline | HTML → design JSON → checks → screenshot → saved version | `team/design/page.ts`, `packages/converter`, `packages/checks`, `packages/measure` |
| Storage | Plain files on disk, one folder per project. No database except the LangGraph checkpoint file | `workspace/` |

**Technology:** TypeScript everywhere. LangGraph (JavaScript, 1.8.1) for the flow. OpenAI's Responses API for the model. Playwright (headless Chromium) to render pages and take screenshots. SQLite (`SqliteSaver`) for saved steps. Langfuse for tracing (optional).

---

## 4. The flow of one post

```mermaid
flowchart TD
  A[User's idea, notes or link] --> I[ingest<br/>read the input]
  I --> C[Content agent<br/>facts + words]
  C -->|needs to know something| Q1[Asks the user]
  Q1 --> C
  C --> AC{{User approves the words}}
  AC -->|change this| C
  AC --> D[Design agent<br/>plans 3 directions]
  D --> D1[Draft c1] & D2[Draft c2] & D3[Draft c3]
  D1 & D2 & D3 <-->|talk| CA2[Content agent<br/>one copy per draft]
  D1 & D2 & D3 --> PK{{User picks one}}
  PK -->|three more| D
  PK -->|a question was noted| Q2[Asks the user]
  Q2 --> P
  PK --> P[Polish the picked draft]
  P --> AW[Picked draft's words<br/>become the project's]
  AW --> F[finalize: save the design]
  F --> CC[claim check: are the words backed by facts?]
  CC --> E[Done]
```

Double boxes are where the run **pauses** and waits for the user.

Step by step:

1. **Ingest.** Code reads the user's input and any links (with a safe fetcher that blocks private addresses).
2. **Content.** The content agent reads the sources, saves facts with their exact quotes, and saves the words of the post as a **copy sheet** (section 6). It may ask the user up to 2 questions. It ends by writing a hand-over message for the designer.
3. **Approve the words.** The run pauses. The user approves the words (with or without edits) or writes "please change this". A change request goes back to the content agent.
4. **Directions.** The design agent plans **three really different visual ideas** for the same words. Code refuses them if they are too similar (same strategy, same background kind, and so on).
5. **Three drafts at once.** Each direction becomes a draft. The three run **in parallel**. In each draft the designer draws, looks, improves, and talks to the content agent when needed.
6. **Pick.** The run pauses again. The user sees three thumbnails and picks one, or asks for "three more" (new directions from the same words; the first three stay).
7. **Polish.** The designer finishes the picked draft: a craft pass (edges, gaps, line breaks, small details), then the biggest remaining weakness. It may still talk to the content agent.
8. **Adopt the words.** The picked draft's words (which may have changed during design) become the project's words.
9. **Finalize and claim check.** The old system's code saves the design, then a small AI check reads each sentence against the facts' quotes. This step is shared with the old system.

At the end the user is told which words changed during design, which new facts were added, and which small labels the designer added on its own.

**Batch mode** (used by tests and the scenario runner) answers for the user: it approves the words as written and polishes **all three** drafts, so finished pages can be compared with finished pages.

---

## 5. Three graphs, nested

The whole flow is built from three small LangGraph graphs. The lower two are reused everywhere.

```mermaid
flowchart TB
  subgraph run [1. Run graph — one per post, saved in SQLite]
    direction LR
    I[ingest] --> C[content] --> AC{{approve_copy}} --> PD[directions] --> D[draft ×3] --> PC{{pick_concept}} --> PO[polish] --> AW[adopt_words] --> F[finalize] --> CC[claim_check]
  end
  subgraph dr [2. Draft graph — one per draft, also used for polish]
    direction LR
    DE[designer turn] -->|wrote a message| CO[content agent turn] --> DE
    DE -->|submitted or out of limits| DONE[end]
  end
  subgraph lo [3. Agent loop — one per agent turn]
    direction LR
    T[think<br/>one AI call] --> A[act<br/>one tool] --> T
  end
  D -.uses.-> dr
  DE -.uses.-> lo
  CO -.uses.-> lo
```

### 5.1 The agent loop (`team/loop.ts`)

This is the heart of both agents. It is a standard **ReAct loop**: the model thinks, chooses one tool, the tool runs, the model reads the result, and so on.

- `think`: one paid AI call. The model gets its system prompt, its whole conversation so far, and its list of tools. It answers with one tool call.
- `act`: code checks the tool's arguments, runs the tool, and adds the result to the conversation.
- The loop ends when a tool says "the turn is over" (for example `message_designer` or `submit_design`), or when steps, time or money run out.

`think` and `act` are **separate saved steps on purpose**. A saved step is never repeated. So if the process crashes inside a tool, the AI call before it is not paid for twice.

We use plain LangGraph, not LangChain's `createAgent` or Deep Agents. The loop is about 25 lines of logic, reuses our model client (cost cap, retries, Langfuse), and Deep Agents' sub-agent pattern does not fit two colleagues who talk several times and must remember. The full reasoning is in the plan, Part B1.

### 5.2 The draft graph (`team/draft.ts`)

Two nodes, `designer` and `content`, that hand over to each other:

1. The designer takes a turn (one agent loop).
2. If it ended by writing to the content agent, code builds the message (section 8) and the content agent takes a turn.
3. The content agent's reply goes back to the designer, who continues.
4. When the designer submits, or a limit is reached, the draft ends and code picks the best version (section 10).

The same graph is used for the polish, with smaller limits.

### 5.3 The run graph (`team/graph.ts`)

The outer flow of section 4. The three drafts are started with LangGraph's `Send`, which runs one `draft` node per direction at the same time. Only this outer graph has a checkpointer; the inner graphs inherit it, so **every step of every draft is saved**.

---

## 6. The words: the copy sheet

The content agent's main output is a structured **copy sheet** (`CopySheet` in `packages/schema/src/team.ts`). It is the single source of truth for what the page may say.

| Field | Meaning |
|---|---|
| `audience`, `coreMessage`, `angle`, `tone` | Who the post is for and what it must say |
| `headline`, `headlineOptions` | The headline, plus up to 2 alternatives (drafts may use different ones) |
| `texts` | Every other text in reading order. Each has an id, a `kind` (item, detail, source, example…), whether it is `required`, and the `factIds` behind it |
| `groups` | Which texts belong together, and why |
| `showable` | **What could be drawn**: what connects to what, what changes, what parts it has, with short labels of 1–3 words. A designer cannot draw a diagram from three sentences; this gives it the material |
| `callToAction`, `mustInclude`, `priorities` | The ending, required terms, and what matters most |
| `version` | Goes up with every save |

**Facts** are saved separately, each with the exact quote from the source. Code checks that the quote really is in the source and that numbers match it.

**Example words** (kind `example`) are realistic sample content for a panel, such as a chat message. They need no fact, but code refuses them if they state a result or a statistic, and the page must show a visible "Example" label next to them.

**Words the user wrote** are marked as theirs. They are not checked against facts, and the agents are told to keep them.

---

## 7. The two agents in detail

### 7.1 Who owns what

| | Content agent | Design agent |
|---|---|---|
| **Owns** | Words and facts | Layout and visuals |
| **May suggest** | Where a text should go, what should stand out | Different or shorter words |
| **May not** | Change the design | Change the approved words by itself |

If they disagree, the owner of that area decides. There is no third "manager" agent and no separate AI judge of the design.

### 7.2 Content agent

Prompt: `prompts/content_agent.md`. Code: `team/content/`.

| Tool | What it does | What code checks |
|---|---|---|
| `read_source` | Reads a link or a saved source | Only links the user gave; a page cannot send the agent elsewhere |
| `save_facts` | Saves facts with exact quotes | Quote is in the source; numbers match. Refused facts come back with the reason |
| `save_copy` | Saves the copy sheet | Length limits, required terms, numbers backed by facts, an AI claim check on new words |
| `ask_user` | Asks the user one question (pauses the run) | At most 2 before the drafts, 1 after the pick |
| `message_designer` | Writes to the designer; ends the turn | Not too short (under 25 words is sent back once) |

### 7.3 Design agent

Prompt: `prompts/design_agent.md` plus the skill `skills/art-direction/SKILL.md`, the brand kit and the themes. Code: `team/design/`.

| Tool | What it does | What it gives back |
|---|---|---|
| `plan_directions` | Plans three directions: post type, main visual, what it explains, background, text design, marked words | Refused if the directions are too similar |
| `draw_page` | Draws a whole page as HTML (at most 3 per draft) | Screenshot + measurements + list of parts |
| `edit_page` | Changes named parts, inserts a part, or redraws one drawing | Screenshot + measurements; a close-up of a redrawn drawing |
| `go_back` | Returns to an earlier version | That version's screenshot |
| `find_icon` | Searches icons by meaning | Up to 3 real icon names |
| `make_picture` | Generates one picture (people, places, real objects) | The picture. At most 2 per post, shared by all drafts |
| `message_content` | Writes to the content agent, can point at up to 3 parts of the page; ends the turn | The reply arrives as the next message |
| `submit_design` | "I am finished" | Accepted, or refused with every reason |

**There is no "review" tool.** A screenshot comes back after every change automatically. `draw_page` (from the second time), `edit_page` and `submit_design` each start with a required text field, `review`, where the designer writes what it sees, what is wrong, and what it will do and why. This written reasoning stays in its conversation, so nothing is lost between steps. The prompt gives it a checklist: is the message clear in two seconds on a phone, is the meaning right, is there one focus, does it look designed or just placed, is any empty area deliberate, does it look like a template, would a demanding designer post it.

**One hard look.** The first time the designer submits a page that nothing blocks, code refuses it once and shows the page **next to two of the owner's own reference posts** (`workspace/references/`, not in git), asking for the three things that most separate it from studio-level work. Only after fixing those can it submit.

### 7.4 What each agent remembers

Each agent keeps **its own conversation**. The messages between them appear in both. They do not share one history, because the designer's HTML and screenshots would fill the content agent's memory with things it does not need, and every step would cost more.

- Screenshots are saved as **file paths**, never as image data, and loaded from disk only for the AI call. Only the last 2 pictures are sent; older ones become a short note.
- The model's own hidden reasoning is carried from step to step (OpenAI Responses API, sent back encrypted, `store: false`).

---

## 8. How the agents talk

They write **full messages in normal language**, not forms. Both prompts ask for five things in every message:

1. What I am working on and what I see.
2. What the problem is.
3. What I already tried, or why I chose this.
4. What I need, with the limits ("room for about 6 words per line").
5. My own suggestion, if I have one.

A real exchange from a test run, in short: the designer asked for a shorter author line because 70 words did not fit, explained what it had tried, and suggested a version. The content agent saved a shorter line, chose the user's own wording over the designer's suggestion, and said what had to stay.

**Code always attaches the basics**, because even a good agent forgets details (`team/messages.ts`):

| Message | Code attaches |
|---|---|
| Content agent → designer | The user's original request, the current words with their facts, what changed since the last message |
| Designer → content agent | The user's original request, the current words, the latest screenshot, which approved words are not on the page yet, measured empty areas, and the text of the parts the designer pointed at |

**Rules:**
- **Talk freely, save properly.** Words that appear only in a message are not approved. New words count only when the content agent saves them with `save_copy`, where code checks them.
- **At most 3 conversations per design**, the draft and its polish together.
- A message that is too short is sent back once with "explain the situation, what you tried and what you need".
- **No questions to the user during the drafts.** Three drafts asking at once would be confusing. If a draft needs something only the user knows, the content agent notes the question and the designer works without it. The question is asked once, after the pick, and the polish starts with the answer.

---

## 9. What code guarantees (the gate)

The designer judges how good the page looks. Code only blocks what is **broken or untrue**. This split is deliberate: in our measurements, the number of check errors hardly followed quality (correlation 0.09), so most checks are information for the designer, not pass or fail. The rules are in `team/design/gate.ts`.

**Blocked: `submit_design` is refused while any of these is true**
- Text cut off, overflowing, overlapping other text, or crossed by a line; content in the footer or outside the margin; a squashed part.
- Text too small (under 22px) or with too little contrast. Over drawings and gradients, contrast is measured on the real pixels.
- A broken page (invalid structure, over the size limit, empty rows).
- **The lower part of the page left empty** (made blocking by the owner on 2026-12-22; it was on most pages while it was only reported).
- **Words:** any text that is not part of an approved text, any required approved text that is missing, or an example text without its "Example" label. The designer may add small labels of its own (up to 3 words, no numbers), which are listed for the user at the end.

**Asked about once:** a hole between parts larger than 343px. The first submit comes back with "this is empty, fix it or say why it is deliberate".

**Only reported:** gaps, alignment, size differences, line breaks, a flat background, and the rest.

**After the save:** the claim check reads every sentence against the facts' quotes. A sentence the facts do not support is flagged.

Messages between agents can never switch off a code rule.

---

## 10. What happens to a page: the page pipeline

Every change by the designer goes through **one path** (`team/design/page.ts`):

```mermaid
flowchart LR
  H[Designer's HTML<br/>or edit] --> S[Sanitise<br/>allow-list]
  S --> CV[Convert to<br/>design JSON]
  CV --> SRC[Link texts to facts,<br/>add footer and source line]
  SRC --> CK[Layout checks<br/>+ word comparison]
  CK --> SH[Render in Chromium,<br/>screenshot]
  SH --> V[Save as version n]
  V --> BACK[Back to the designer:<br/>picture, blocked, info,<br/>what was removed, part list]
```

- The model writes HTML because it is good at it. The **converter** turns it into our own design format (`design.json`), which the canvas and the export use and which stays editable. Anything the converter cannot keep is reported back ("removed: …").
- A page that cannot be converted at all is an answer to the designer, not the end of the draft, and does not count as one of its 3 draws.
- Each version is a folder: `concepts/<id>/versions/<n>/` with `design.json`, `checks.json`, `page.png`, and for full draws `page.html` and `layout-plan.md`.

**Which version a draft ends with** (`bestVersion`):
1. The submitted version.
2. At a limit: the current version if nothing blocks it, else the last version that nothing blocks.
3. Else the version with the fewest blocked problems, marked `needs_fix`.

A draft that fails never stops the other two.

---

## 11. Saving, pausing and continuing

| Need | How it works |
|---|---|
| Save every step | LangGraph checkpointer, `SqliteSaver`, file `workspace/checkpoints.sqlite`. The state is saved after every node, including inside drafts |
| Pause for the user | LangGraph `interrupt()`: approve the words, pick a design, `ask_user`. The answer comes back with `Command({ resume })` |
| Continue after a crash or server stop | At server start, an unfinished two-agent run is marked `stopped`. `continueRun` goes on from the last saved step. It does **not** continue by itself, because that would spend money without asking |
| Cost after a restart | Rebuilt from `trace.jsonl`, so the cost cap still counts everything already paid |
| Cancel | `graph/stop.ts` keeps one stop switch per run. The agent loop checks it **before every AI call**, so cancelled drafts stop paying |

**Rules that keep this safe:**
- A paused step starts again from its beginning when answered. So a tool that asks the user calls `interrupt()` first and does nothing before it.
- `interrupt()` works by throwing, so it is never caught inside a try/catch.
- A tool may run twice after a crash. Files are named after the version or tool call, so a repeat overwrites the same file, and `make_picture` checks first whether it already made its picture.
- Only plain data goes into the saved state: no image bytes, no class objects.

---

## 12. Three drafts at once, without mixing

Each draft receives **its own copy** of:
- the designer's conversation,
- the content agent's conversation,
- the words (copy sheet, facts, sources).

So if the content agent shortens a line in draft c2, drafts c1 and c3 do not see it. A draft's changed words are saved in `concepts/<id>/words/`. The picked draft continues with its own copies into the polish; the others stay on disk as they are. After the polish, the picked draft's words become the project's (`source/copy.json`, `brief.json`, `facts.json`). The words the user originally approved stay in `source/handover.md`.

The two picture generations per post are counted in **one place** for all drafts, so two drafts cannot both take the last one.

---

## 13. Limits

All in one file: `TEAM_LIMITS` in `packages/schema/src/team.ts`. They are starting points that the tests correct.

| Limit | Value |
|---|---|
| Content agent, writing the words | 8 tool calls |
| Content agent, answering one message | 4 tool calls |
| Questions to the user | 2 before the drafts, 1 after the pick |
| Planning the directions | 3 tries, then code settles what it can |
| Each draft | 10 tool calls, at most 3 full draws, **2 minutes** |
| Polish | 8 tool calls, at most 1 full draw, **75 seconds** |
| After the time is up | "Finish now", and 2 more tool calls |
| Conversations between the agents | 3 per design (draft + polish) |
| Generated pictures | 2 per post |
| Money | $1.00 per run (hard cap) |

When a limit is reached, code takes the best version as described in section 10.

---

## 14. Models, cost and time

**Model.** Every AI call uses `gpt-6-luna` through OpenAI's Responses API (`workspace/models.json`). The agents use the `strong` tier (medium reasoning effort); the claim check uses `cheap` (low effort). Pictures use `gpt-image-2.6-flare`. The owner's rule: never `sol`, never `terra`, also not in tests. When luna falls short, the answer is better prompts, checks and references, not a bigger model.

**Prompt caching.** The system prompt and the tool list are the same on every step and for every post; everything that changes is in the messages. That way OpenAI's cheaper cached-input price applies to most of each call.

**Measured cost** (luna):
| | Cost per post |
|---|---|
| Old system | about $0.03–0.035 |
| Two agents, batch mode (all three drafts polished) | $0.10–0.20 (run `p4-T`: $0.12–0.20) |
| Two agents, normal use (only the picked draft polished) | expected $0.06–0.12 |

**Measured time** (run `p4-T`): the three designs were ready in 163–220 s per post, median 189 s. The drafts are the slow part; that is why they now have 2 minutes each.

---

## 15. Seeing what happened

| Tool | What it shows | Where |
|---|---|---|
| **Langfuse** (optional) | **One trace per post**, from the idea to the saved page: every agent turn, every AI call with prompt, answer, tokens and cost, every tool with its `review` text and screenshot, every message on both sides. Tagged `engine:team` | Set the `LANGFUSE_*` keys in `.env` |
| `trace.jsonl` | Every AI call and step, also when Langfuse is off. Source of truth for cost | `projects/<id>/runs/<runId>/` |
| `metrics.json` | Per draft: draws, edits, conversations, messages, words changed, refused submits, why it stopped | same folder |
| `run.json`, `timeline.jsonl` | Run status and timing | same folder |
| Live events | Streamed to the app: `agent_message`, `draft_updated` (with a thumbnail), `copy_saved`, `polish_started`, `polish_done`, plus the usual step events | `config.writer` → `runs.ts` → server → app |
| Scenario runner output | Prints every message of every draft and what the designer wrote before each version | terminal |

Trace names are fixed in `packages/agent/src/trace/names.ts`, so saved Langfuse filters keep working.

---

## 16. Where things are

### Code
| Path | Contains |
|---|---|
| `packages/agent/src/team/graph.ts` | The run graph (section 5.3) |
| `packages/agent/src/team/draft.ts` | The draft graph and the polish (section 5.2) |
| `packages/agent/src/team/loop.ts` | The agent loop (section 5.1) |
| `packages/agent/src/team/messages.ts` | Builds every message an agent receives, with code's attachments |
| `packages/agent/src/team/state.ts` | The saved state of a run |
| `packages/agent/src/team/history.ts` | Conversations, with pictures as file paths |
| `packages/agent/src/team/copy.ts` | Checks words, compares them with a page, makes a `Brief` for the old checks |
| `packages/agent/src/team/content/` | Content agent: turn and five tools |
| `packages/agent/src/team/design/` | Design agent: turn, tools, page pipeline (`page.ts`), gate (`gate.ts`), picture counter |
| `packages/schema/src/team.ts` | `CopySheet`, `TeamMessage`, tool argument schemas, `TEAM_LIMITS` |
| `packages/agent/src/graph/runs.ts` | Starts, resumes, continues runs; chooses `classic` or `team` |
| `prompts/content_agent.md`, `prompts/design_agent.md` | The two agents' prompts (versioned; the version is on every AI call in Langfuse) |
| `prompts/claim_check_words.md` | Extra claim-check rules for the copy sheet |
| `skills/art-direction/SKILL.md` | The designer's taste: ideas, main visual, backgrounds, type, colour, illustration |

### Files of one post (`workspace/projects/<project>/`)
| Path | Contains |
|---|---|
| `source/copy.json`, `facts.json`, `brief.json` | The final words and facts |
| `source/handover.md` | The words the user approved, as the designer received them |
| `source/references/` | The owner's reference posts, copied for this project |
| `concepts/<id>/versions/<n>/` | Every version of every draft (design, checks, screenshot) |
| `concepts/<id>/words/` | A draft's own words, when they changed during design |
| `concepts/<id>/design.json`, `render.png` | The design the draft ended with (what the picker shows) |
| `runs/<runId>/` | `trace.jsonl`, `metrics.json`, `run.json`, `timeline.jsonl` |

`workspace/checkpoints.sqlite` holds the saved steps of all runs.

---

## 17. How to run it

From `visual-builder/`, with `OPENAI_API_KEY` in `.env`:

```bash
# Free: unit tests with a scripted fake model (no AI cost)
npm test

# Paid: one real run of scenario S1 with the two agents (about $0.10–0.20)
npx tsx --env-file=.env scripts/run-scenario.ts S1 --live --engine team --label my-test --max-usd 0.5
```

Without `--engine team` the scenario runner uses the old system. Paid runs need the owner's yes first (project rule). Scenarios are in `workspace/scenarios/`; results go to `workspace/reports/<date>-<label>/`.

---

## 18. Known problems and what comes next

**Found in the last real test (`p4-T`) and decided by the owner to fix in this flow:**
- **Empty lower part of the page.** Now blocked by code (section 9); not yet measured on a real run.
- **The same three backgrounds in every post** (c1 dark, c2 cream, c3 yellow). Across many posts they read as one family.
- **Dense posts lose their content.** The content agent's rule "one idea, not a summary" turns a dense cheat sheet into a simple post. Needs the owner's decision on how dense a post may be.

**Next phases:**
- **Phase 5, into the app:** a words-approval card, a **Continue** button for stopped runs, the agents' conversation shown live in the chat (folded by default), "Polishing…" with **Stop and keep this**, the list of changed words at the end. Then `team` becomes the default for single posts.
- **Phase 6, later:** carousels (one designer draws all pages in one conversation, so they fit together), then chat edits (the same designer continues its conversation when the user asks for a change).

---

## 19. Glossary

| Word | Meaning |
|---|---|
| **Agent** | An AI model in a loop with tools and a memory of its own conversation |
| **ReAct loop** | Think (one AI call that picks a tool) → act (run the tool) → repeat |
| **Turn** | One run of an agent's loop, until it hands over, submits or hits a limit |
| **Copy sheet** | The structured, checked words of a post (`CopySheet`) |
| **Fact** | A claim with its exact quote from a source |
| **Direction / concept** | One of three visual ideas for the same words (`c1`, `c2`, `c3`) |
| **Draft** | One direction being drawn and improved, with its own copy of both conversations |
| **Polish** | The finishing pass on the picked draft |
| **Version** | One saved state of a page, after a draw or an edit |
| **Gate** | Code's decision on what blocks a submit and what is only reported |
| **Showable** | What the content agent says could be drawn, with short labels |
| **Hand-over** | The content agent's message to the designer after the user approves the words |
| **Checkpoint** | A saved step in `checkpoints.sqlite`; lets a run pause and continue |
| **Interrupt** | A pause where the run waits for the user |
| **`classic` / `team`** | The old nine-step system / the new two-agent system |
| **Batch mode** | A run without a user: words approved as written, all drafts polished |
| **luna** | `gpt-6-luna`, the only model this project uses |
