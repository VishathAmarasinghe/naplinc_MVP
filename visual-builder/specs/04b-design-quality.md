# Spec 04b: Designer agent (design skills, design checks, design review)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The chat agent finishes like a designer. It works from a design skill, and after any change that moves or resizes something, code runs a design review it cannot skip: measured checks plus a vision model's scores. Up to 2 rounds of polish follow, and the extra changes are shown on the change card.

**Architecture:** Skill files in `skills/<name>/SKILL.md`, read by `createSkillLoader` and given to prompts by code (core) or by a `load_skill` tool (on demand). `@vb/checks` gains measured design checks; the DOM measurer gains line counts. `designReview` (in `@vb/agent`) screenshots the touched pages, sends them to the vision tier with the review skill, and decides pass/fail in code. `runAgent` runs the review gate whenever the agent ends a turn after moving something, feeds failed findings back, and records where polish began.

**Tech Stack:** as spec 04 (TypeScript, Vitest, Playwright, `@langchain/openai`, Hono, React).

**Spec:** `docs/superpowers/specs/2026-12-18-designer-agent-design.md` (approved in conversation; approach C; the agent may adjust parts the user did not mention). Builds on `specs/04-agent-foundation.md`.

## Global Constraints

All of `specs/README.md` § Global constraints and spec 04's, plus:
- Skills live in `visual-builder/skills/<name>/SKILL.md` with front matter `name`, `description`, `version`, `date`; no other location.
- Model-output and tool-argument schemas live in `packages/schema/src/llm/` and pass `findOptionalFields(schema) === []`.
- Pass rule for a review: no `P0` finding, no *new* measured `error` (not on the saved version), every score ≥ 3, average ≥ 3.5. Decided by code.
- Polish rounds per message: `AGENT_MAX_POLISH_ROUNDS = 2`; extra tool calls per polish round: `AGENT_POLISH_STEPS = 4` (constants in `packages/schema/src/constants.ts`).
- Polish never changes text: during a polish round, `setRuns` and `set` on `data.*` string fields are skipped `invalid` with "Polish keeps the text as it is".
- Movement tolerance: a page "moved" when any measured part's box changed by more than 1 px, or a part appeared or disappeared.

## Review Focus

1. **The review model names parts or pages that do not exist.** Expect those findings kept as text for the agent but never to crash the run; findings with an unknown `pageId` are dropped. Test in Task 3.
2. **The cost cap is reached during a review or a polish round.** Expect the draft committed as it is, and the reply saying the design review was skipped or not finished. Test in Task 4.
3. **During polish the agent tries to rewrite the copy.** Expect the text op skipped with "Polish keeps the text as it is" and the rest applied. Test in Task 4.
4. **A carousel edit touches many pages.** Expect the review to send at most 3 page screenshots (touched pages, first ones). Test in Task 3.
5. **A colour or weight change that moves nothing.** Expect no review call, so simple edits stay fast. Test in Task 4.

---

### Task 1: Skill files, loader and `load_skill`

**Files:**
- Create: `skills/social-post-design/SKILL.md`, `skills/design-review/SKILL.md`, `skills/carousel-design/SKILL.md`
- Create: `packages/agent/src/skills/loader.ts`, `packages/agent/src/tools/loadSkill.ts`, `packages/schema/src/llm/skills.ts`
- Modify: `packages/agent/src/runtime.ts` (`skills` on Runtime; `RuntimeOptions.skillsDir`), `packages/agent/src/tools/registry.ts`, `packages/agent/src/tools/types.ts` (`AgentToolName` gains `load_skill`), `packages/agent/src/agent/runAgent.ts`, `prompts/chat_agent.md` (v4: `{{designSkill}}`, `{{skillList}}`, polish rules), `packages/agent/test/helpers.ts` (`SKILLS_DIR`)
- Test: `packages/agent/src/skills/loader.test.ts`, `packages/agent/src/tools/loadSkill.test.ts`, `packages/agent/src/agent/runAgent.test.ts`

**Interfaces:**
- Produces: `type Skill = { name: string; description: string; version: string; body: string; core: boolean }`; `createSkillLoader(dir: string): SkillLoader` with `list(): Skill[]` and `load(name: string): Skill` (throws `Unknown skill "<name>"`). A skill is `core` when its front matter has `core: true`; `social-post-design` and `design-review` are core, `carousel-design` is not.
- `LoadSkillArgsSchema = z.object({ name: z.string() }).strict()`; tool `load_skill`, label `Reading the <name> skill`; output is the body, or `Unknown skill "<x>". Skills: <names>.`
- `runAgent` fills `{{designSkill}}` with the `social-post-design` body and `{{skillList}}` with one `- <name>: <description>` line per non-core skill; `CallCtx.promptVersion` becomes `<prompt version>+social-post-design@<skill version>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('skill loader reads front matter and body; list() has the three skills; unknown name throws', ...);
test('skill without a version in its front matter is rejected with the file name', ...);
test('load_skill returns the carousel-design body; an unknown name lists the skills', ...);
test('chat_agent system prompt holds the social-post-design body and lists carousel-design; trace promptVersion is "4+social-post-design@1"', ...);
```

- [ ] **Step 2: Run** `npx vitest run packages/agent/src/skills packages/agent/src/tools/loadSkill.test.ts packages/agent/src/agent` — Expected: FAIL.
- [ ] **Step 3: Write the skills.** Content as in the design doc. The core skill states numbers from the brand kit through the placeholders `{{typeScale}}`, `{{minBody}}`, `{{margin}}`, `{{spacingUnit}}`, filled by code. It covers the leave-out list, the "would you believe an AI made this?" test, and the polish rules: adjust any unlocked part, never rewrite text, keep the user's change. The review skill has the six areas with 1/3/5 anchors, and the P0/P1/P2 definitions.
- [ ] **Step 4: Implement** the loader (front matter parsed as `key: value` lines between `---` fences), the tool, Runtime wiring, and prompt v4.
- [ ] **Step 5: Run** the same — Expected: PASS. Then `npm test` and `npm run typecheck` — Expected: PASS.
- [ ] **Step 6: Commit** `"visual-builder: design skills with a loader and load_skill"`

### Task 2: Measured design checks

**Files:**
- Modify: `packages/measure/src/dom/index.ts` (`lines`, `lastLineWords` on text nodes), `packages/schema/src/measurement.ts`, `packages/schema/src/agent.ts` (`CHECK_KINDS` += `squashed`, `widow`, `alignment`, `typeScale`)
- Create: `packages/checks/src/design.ts`; export from `packages/checks/src/index.ts`
- Test: `packages/checks/src/design.test.ts`, `packages/measure/src/node/measurer.test.ts`

**Interfaces:**
- Produces: `runDesignChecks(design: Design, pageId: string, m: PageMeasurement, brand: BrandKit): CheckItem[]`, made of `checkSquashed(m)` (error: a non-spacer part with box w or h < 2), `checkWidows(m)` (warning: a text part with `lines >= 2` and `lastLineWords === 1`), `checkAlignment(m)` (warning: two non-decoration parts whose left edges, right edges or centres differ by more than 0 and at most 8 px, one item per pair, at most 5 per page), `checkTypeScale(m, brand)` (warning: a text part whose `fontSizePx` is not a type-scale value, ±0.5 px).
- Messages name the part: "Underline is squashed to 0px high", "Body ends with one word on its last line", "Headline and Body left edges are 4px apart", "Label is 27px, not on the type scale".

- [ ] **Step 1: Write the failing tests**

```ts
test('measurer reports lines and lastLineWords for a wrapped title ending in one word', ...); // real Chromium
test('checkSquashed flags a 0px-high underline as an error and ignores spacers', ...);
test('checkWidows flags a 3-line body whose last line is one word; a 1-line title is fine', ...);
test('checkAlignment flags left edges 4px apart, not 0px or 40px apart', ...);
test('checkTypeScale flags 27px and accepts 72px when 72 is on the scale', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), `npm test` + typecheck, commit `"visual-builder: measured design checks (squashed, widow, alignment, type scale)"`.

### Task 3: Design review

**Files:**
- Create: `packages/schema/src/llm/designReview.ts`, `packages/agent/src/review/designReview.ts`, `prompts/design_review.md`
- Modify: `workspace/models.json` (`design_review` → `vision`), `packages/schema/src/agent.ts` (node list includes `design_review`), `packages/schema/src/run.ts` (event `design_review`)
- Test: `packages/agent/src/review/designReview.test.ts`

**Interfaces:**
- Produces: `DesignReviewLlmSchema`: `{ scores: { hierarchy, focus, balance, typography, spacing, polish: int 1–5 }, findings: { priority: 'P0'|'P1'|'P2', pageId: string, partId: string|null, problem: string, fix: string }[] (max 6), summary: string }`.
- `reviewPasses(scores, findings, checks: CheckItem[]): boolean`, using the pass rule in Global Constraints.
- `designReview(rt: Runtime, args: { projectId: string; runId: string; design: Design; pageIds: string[]; request: string; budget: RunBudget }): Promise<DesignReviewResult>`, where `DesignReviewResult = { passed: boolean; scores; findings; summary: string; checks: CheckItem[]; images: ImagePart[] }`. It measures each page once, runs the layout checks plus `runDesignChecks`, screenshots at most 3 pages (`detail: 'high'`), and calls `models.structured` with node `design_review`. The system prompt is `design_review.md` filled with the review and core skills. The user text holds the request, the outline in `untrusted()`, and the measured problems in `untrusted()`. Findings with an unknown `pageId` are dropped.
- RunEvent `{ type: 'design_review', round: number, passed: boolean, scores: Record<string, number>, findings: {priority, pageId, partId, problem, fix}[], summary: string }`.

- [ ] **Step 1: Write the failing tests**

```ts
test('reviewPasses: P0 fails; a measured error fails; a score of 2 fails; average 3.4 fails; all 4s pass', ...);
test('designReview sends one high-detail screenshot per touched page (max 3), the outline and measured problems, and decides pass in code', ...);
test('a finding on page "p9" is dropped; partId of a missing part is kept as text', ...);
test('score 6 fails the schema and triggers one repair call', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), `npm test` + typecheck, commit `"visual-builder: design review with a code-decided pass"`.

### Task 4: Review gate and polish rounds in the agent loop

**Files:**
- Modify: `packages/agent/src/agent/runAgent.ts`, `packages/agent/src/edit/draft.ts` (`moved(pageIds): Promise<string[]>` returns the pages that moved), `packages/agent/src/tools/applyEdit.ts` (polish text guard), `packages/agent/src/tools/types.ts` (`LoopState.polishing: boolean`), `packages/schema/src/run.ts` (`ops_applied.polishFrom?`), `packages/schema/src/constants.ts`
- Create: `packages/agent/src/agent/reviewGate.ts`
- Test: `packages/agent/src/agent/reviewGate.test.ts`, `packages/agent/src/tools/applyEdit.test.ts`

**Interfaces:**
- Consumes: `designReview` (Task 3), `Draft.moved`.
- Produces: `runAgent` flow. When a reply has no tool calls and `rounds < AGENT_MAX_POLISH_ROUNDS` and `draft.moved(touched)` is not empty:
  1. Emit step `design_review` ("Reviewing the design"), call `designReview` for the moved pages, and emit the `design_review` event.
  2. On pass, finish with the reply.
  3. On fail, record `polishStart = draft.ops.length` on the first failure and set `state.polishing = true`.
  4. Push a user message with the findings, the measured problems and the review images ("Design review round N: … Fix the P0 and P1 findings, keep the user's change and the text, then answer."). Allow `AGENT_POLISH_STEPS` more tool calls and continue.
  5. If round 2 fails, push "Design review still open: <findings>. Reply now: what you changed, what you improved and what is still open." and ask once without tools.
- `ops_applied` gains `polishFrom` (index in `result.applied` where polish ops start) when polish applied anything.
- `BudgetExceededError` during a review finishes with the reply plus "The design review was skipped: cost cap reached."

- [ ] **Step 1: Write the failing tests**

```ts
test('a colour change moves nothing: no design_review call, one model turn', ...);
test('a size change that moves parts runs the review; pass ends the turn with the reply', ...);
test('review fails, agent polishes (centre title), second review passes: two design_review events, polishFrom = 1', ...);
test('review fails twice: final reply asked without tools after "Design review still open", stopped "done"', ...);
test('during polish, setRuns is skipped "Polish keeps the text as it is" and other ops apply', ...);
test('cost cap during the review: draft committed, reply ends with "The design review was skipped: cost cap reached."', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), `npm test` + typecheck, commit `"visual-builder: design review gate and polish rounds"`.

### Task 5: Fixes from the UI test

**Files:**
- Modify: `packages/agent/src/edit/toOperations.ts`, `packages/ops/src/describe.ts`, `prompts/chat_agent.md` (move rule)
- Test: `packages/agent/src/edit/toOperations.test.ts`, `packages/ops/src/describe.test.ts`

**Interfaces:**
- `set` with path `move.x` or `move.y` on a part becomes one `set` of `move` to `{ x, y }`, with the other coordinate taken from the part's current `move` or 0. `toOperations` therefore takes the design: `toOperations(ops: LlmOp[], design: Design)`.
- `describeSkipped` for `invalid` shows the message without a leading schema path (`/^[\w.]+: /`), and "Invalid input" becomes "that value is not allowed here".

- [ ] **Step 1: Write the failing tests**

```ts
test('move.y alone becomes set move {x: 0, y: -28}; with an existing move keeps its x', ...);
test('describeSkipped invalid drops "pages.0.root.children.5: " and rewrites "Invalid input"', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), `npm test` + typecheck, commit `"visual-builder: move.x/move.y ops and readable skip reasons"`.

### Task 6: Change card and run view show the review

**Files:**
- Modify: `apps/web/src/chat/runReducer.ts` (`reviews` on the turn; `Change.polishFrom`), `apps/web/src/chat/ChangeCard.tsx`, `apps/web/src/chat/stepLabels.ts` (`design_review` → "Reviewing the design", `load_skill` → "Reading a skill"), `apps/web/e2e/fixtures/fake-edit.json`, `apps/web/e2e/chat.spec.ts`
- Test: `apps/web/src/chat/runReducer.test.ts`, `apps/web/e2e/chat.spec.ts`

**Interfaces:**
- The card lists ops before `polishFrom`, then a heading "Also adjusted" and the rest. Under them goes one line: "Design review: passed", "Design review: passed after polish" or "Design review: N issues open", where N counts the last review's P0 and P1 findings.

- [ ] **Step 1: Write the failing tests**

```ts
test('reducer keeps design_review events in order and polishFrom on the change', ...);
test('chat e2e: "make the title stand out more" shows "Reviewing the design", an "Also adjusted" list and "Design review: passed after polish"', ...);
```

- [ ] **Step 2–5:** Run (FAIL), implement, run (PASS), `npm test`, `npm run test:e2e`, typecheck, commit `"visual-builder: change card shows polish and the design review"`.

### Task 7: Live check and docs

**Files:**
- Create: `packages/agent/src/agent/designerAgent.live.test.ts`
- Modify: `docs/architecture.md` (chat agent: skills, design review, polish; model routing `design_review` → vision), `specs/README.md` (row 4b), `specs/06-checks-fixes-export.md` (Task 4 reuses `designReview` and the skills)

- [ ] **Step 1: Write the live tests**

```ts
test('live: "make the title stand out more" runs the review, ends with no squashed parts on p1, at most 2 polish rounds, under $0.05', ...);
test('live: "make this bolder" still finishes within 8 s (no review when nothing moves)', ...);
```

- [ ] **Step 2: Run** `npm run test:live -- designerAgent runAgent` — Expected: PASS. Record scores, rounds, time and cost in the commit body.
- [ ] **Step 3:** Update the docs as listed.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run test:e2e` — Expected: PASS.
- [ ] **Step 5: Commit** `"visual-builder: designer agent live checks and docs"`

## Done when

In the app with the real model:
- "Make the title stand out more" shows "Reviewing the design". The result has no squashed or cut-off parts, and the card lists what was also adjusted.
- "Make this bolder" stays under 8 seconds.
- The Debug run view shows each review round with its scores and findings.
- `npm test`, `npm run typecheck`, `npm run test:e2e` and the live designer tests pass.

---

## Follow-up (decided 2026-12-18)

The live 96px run showed the reviewer finds the right problems, but the cheap fixer guesses when it edits JSON. Decision: the chat agent will later edit pages as HTML/CSS, and code will convert the result back to JSON (design: `docs/superpowers/specs/2026-12-18-agent-html-editing-design.md`, planned as spec 05b after spec 05 Task 7). Until then this spec's flow (JSON operations plus review) stays as it is. The 96px live result recorded in that design is the baseline 05b must beat.

### Fixes after the Chrome check (2026-12-18, branch `vb/04c-designer-fixes`)

The real-model run on the "UI test agent" project found four problems, now fixed:
- **Needs you.** A finding only the user can fix (a missing photo) never fails the review or starts a polish round; it is listed in the reply under "Needs you" (`DesignFinding.needsUser`, design-review skill v2).
- **Highlights kept.** Rewriting highlighted text without any highlight is refused unless the user's message is about highlighting or colour.
- **Net changes only.** The version and the card hold one op per part and field (`netOps`); a field set back to where it started is dropped.
- **Moves in words.** "Shifted Key 24px left of its place" instead of the JSON offset.
