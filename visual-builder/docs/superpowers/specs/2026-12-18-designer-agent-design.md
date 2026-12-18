# Designer agent: design skills, measured design checks and a design review

Date: 2026-12-18. Status: approved in conversation (approach C, agent may adjust parts the user did not mention). Builds on `2026-12-18-chat-agent-loop-design.md`.

## Intent

The chat agent carries out requests literally. In the real-model UI test, "make the title stand out more" made the title 96px. The title then wrapped badly, the underline under "Your key" was squashed to nothing, and the agent stopped without centring or rebalancing anything. The user wants the agent to finish like a designer: after a change, judge the whole page, polish it, and hand back something that looks like a quality product.

## Goals

- Design knowledge lives in readable, versioned **skill files** that a designer can edit, shared by the chat agent now and the generation graph later.
- After any change that moves or resizes something, the page gets a **design review** that the model cannot skip. Code measures the exact things models miss; a vision model judges what models judge well.
- The agent **polishes**: up to 2 rounds of fixes driven by the review, and it may adjust parts the user did not mention.
- The user sees what happened: a "Reviewing the design" step, the extra changes listed separately on the change card under the same Undo, and the review result.

## Non-goals

- No rewriting of text during polish. Wording changes only when the user asks for them; a designer adjusts layout and style, not copy.
- No change to how designs are generated (spec 05). Spec 06's visual review should reuse the review built here instead of adding a second one.
- No unlimited polishing, and no review for edits that move nothing.

## Anti-goals (failure even if it "works")

- Simple edits ("make this bolder") get slow. Target: still about 5 s when nothing moved.
- The agent fights the user: undoing what they asked for in the name of balance. The user's change stays; polish works around it.
- A model's opinion alone decides pass/fail. Code decides from scores and measurements.

## What the research said (sources in the conversation)

- Anthropic's design guidance: judge the work as if from a good studio; commit to one direction; rules are concrete numbers; keep an explicit "leave out" list; look, fix once, stop.
- Published critique skills: two independent assessments (a model review and a deterministic detector), each area scored 0–4, findings ranked P0–P3 with a named fix, and an "AI-made look" test first.
- Haraguchi et al. 2024: GPT-4o judges alignment, overlap and white space better than code rules, but misses small offsets. Use a checklist per principle, an anchored scale and JSON output; measure exact positions in code.
- Figma's critique agent reviews structure (layers), not only a flat image.

## Approaches considered

- **A. Skills loaded only on demand** (`load_skill`). Simple, but the cheap model already skips steps it is told to take, so quality would depend on it choosing to load the skill.
- **B. Skills as files, always given by code.** Reliable; adds about 1–2k cached tokens to every message.
- **C. Hybrid (chosen).** The core design skill is always in the agent's prompt and the review step is always run by code. Specialist skills (carousel first) load on demand through `load_skill`, following the LangChain multi-agent skills pattern, implemented as one tool in our own loop.

## Design

### Skills

- Folder `visual-builder/skills/<name>/SKILL.md`. Front matter: `name`, `description` (one line, shown in the skills list), `version`, `date`. The body is plain Markdown.
- `social-post-design`: core skill. How to design a 1080×1350 social post: one focal point and a clear reading order; the brand type scale and line spacing; line breaks (no single word alone on the last line, break titles at natural phrases); alignment (one alignment axis per page, shared edges, centre only when the layout is centred); spacing rhythm from the brand spacing scale; balance and margins; colour from theme tokens with contrast; nothing cut off, squashed, overlapping or crowded; a "leave out" list; the "would you believe an AI made this?" test; the polish rules (may adjust any unlocked part, never rewrite text, keep the user's change).
- `design-review`: how to critique. Six areas scored 1–5 with anchors (hierarchy, focus, balance, typography, spacing, polish). Findings ranked P0 (broken: cut off, squashed, unreadable, overlapping), P1 (clearly weak: awkward wrap, misaligned, unbalanced, cramped), P2 (polish), each naming the part and a concrete fix.
- `carousel-design`: on-demand skill for multi-page posts (consistent structure, a cover that pulls into page 2, one idea per page, matching margins and title positions).
- Prompts embed skills with `{{skill:<name>}}`; the trace records skill versions with the prompt version. `load_skill` returns a skill body and is offered only when there is an on-demand skill.

### Measured design checks (code)

New check kinds next to the layout checks, from the same measurement:

- `squashed` (error): a non-spacer part narrower or shorter than 1 px (a deliberate 1px hairline is fine).
- `widow` (warning): a text part of 2+ lines whose last line holds a single word. The measurer gains `lines` and `lastLineWords` for text nodes.
- `alignment` (warning): two parts on a page whose left edges, right edges or centres are 1–8 px apart, which looks like a near miss rather than a choice.
- `typeScale` (warning): a font size not in the brand type scale.

### Design review (vision model)

- `designReview(rt, { design, pageIds, request, checks, ctx })` screenshots the pages and sends them to the vision tier (node `design_review`) with the review skill and the core skill as the system prompt. The model also gets the outline and the measured problems, and is told not to repeat measured problems.
- Output (strict schema): `scores` (six areas, 1–5), `findings` (at most 6: priority, pageId, partId or null, problem, fix), `summary`.
- Pass rule decided by code: no P0 finding, no *new* measured error (errors the saved version already had are listed but do not fail), every score ≥ 3, and an average ≥ 3.5. Scores use the same threshold as spec 06. (Changed during the build: the sample design already carries layout errors, which would otherwise fail every review.)

### Loop

1. The agent works as today, with the core skill in its prompt.
2. When it answers without tool calls, code checks whether the draft moved or resized anything on a touched page, by comparing measured boxes with the saved version. If nothing moved, the turn ends as today.
3. Otherwise code runs the review (step "Reviewing the design"). On pass, the turn ends.
4. On fail, and fewer than 2 polish rounds used, code puts the findings, the measured problems and the review screenshots into the conversation as a user message, and the agent gets up to 4 more tool calls to fix them. Then go to 2.
5. After 2 rounds, the agent answers with what it improved and what is still open.
6. The cost cap and the screenshot cap still apply; a review that would pass the cost cap is skipped and the reply says so.

### What the user sees

- Step "Reviewing the design", and a `design_review` event with scores, findings and pass/fail for each round (shown in the Debug Run tab).
- The change card lists the user's change first, then "Also adjusted" for ops made during polish, all under one Undo. A line shows "Design review: passed" or "Design review: 2 issues open".

### Fixes found in the UI test

- `move.x` / `move.y` set alone fails because `move` needs both: the agent's op conversion fills the other coordinate from the part's current value or 0.
- Skip reasons show schema paths ("pages.0.root.children.5: Invalid input"): show a plain message instead.

## Constraints

- Everything in specs/README Global constraints and spec 04 still holds: OpenAI through `@langchain/openai`, schemas in `packages/schema/src/llm/`, prompts with version headers, design text inside `untrusted()`, designs change only through `applyBatch`.
- Live tests are `*.live.test.ts`.

## Left to the builder

- Exact wording of the skills, within the content above.
- The box-change tolerance for "moved" (1 px suggested).
- How many screenshots the review sends for a carousel (touched pages, at most 3).
