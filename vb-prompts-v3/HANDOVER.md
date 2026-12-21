# Handover: v3 prompts, phase 4

*Written 2026-12-20, after phases 1 and 2 were merged to `main` at `19b370a`; updated the same day after phase 3 was built, measured live and committed to `main`. Read this file, then `SYSTEM-CHANGES.md` in this folder, before you change anything.*

You are taking over the visual builder's v3 prompt work: an agentic social-post designer in `visual-builder/` (TypeScript, LangGraph, OpenAI, Playwright measuring, React + shadcn web app). `SYSTEM-CHANGES.md` is the spec. It is split into four phases (§0). Phases 1, 2 and 3 are done; phases 2 and 3 were measured live together (§8). Your job is phase 4.

## 1. Rules that come from the project owner

These are not in the code. Follow them.

1. **Ask before spending money.** Before any live model run (`*.live.test.ts`, `scripts/run-scenario.ts … --live`), say the estimated cost and wait for a yes. The owner flagged a day over $20. Before a costly subagent (a whole-branch review, a fork), ask first, or offer a cheaper model.
2. **Never use OpenAI "sol" models** (`gpt-6.x-sol`). Every tier in `workspace/models.json` is `gpt-6-luna`. If quality needs a step up, use `gpt-6.1-terra`, not sol. The whole gpt-5 family is deprecated (it answers `model_not_found`). §11 of the spec names `gpt-6.2-sol`: **that part of the spec is overruled.** Use luna, and terra where a tier needs more.
3. **Measure each phase separately** (§0): after phase 3, rerun the scenario set with the current models; only then do the model work of §11.
4. **Commits:** the owner asks for commits, merges and pushes explicitly. Don't commit, merge or push unless they ask. When you commit, include only `visual-builder/` and `vb-prompts-v3/`. The repo root holds a lot of unrelated uncommitted work (`inforgraphics_backend/`, `inforgraphics_frontend/`, `docs/`, `card_template*.html`, `agentic_ppt_genarator/`, scratch files). Never stage, stash, clean or restore it.
5. **Keep tool output small:** send long test logs to a file and read the tail.

## 2. Where things are

| What | Where |
|---|---|
| Spec | `vb-prompts-v3/SYSTEM-CHANGES.md` |
| v3 prompt sources (already copied into the app) | `vb-prompts-v3/prompts/` → live copies in `visual-builder/prompts/` |
| Generation graph | `visual-builder/packages/agent/src/graph/` (`graph.ts`, `branch.ts`, `interrupts.ts`, `types.ts`, `runs.ts`) |
| Nodes | `visual-builder/packages/agent/src/nodes/` (`design.ts`, `designPage.ts`, `fix.ts`, `check.ts`, `convert.ts`, `buildCarousel.ts`, `concepts.ts`, `conceptsDiffer.ts`, `verifyFacts.ts`) |
| Review | `visual-builder/packages/agent/src/review/designReview.ts`, `agent/reviewGate.ts` |
| Chat agent and tools | `visual-builder/packages/agent/src/agent/runAgent.ts`, `tools/` (`applyEdit.ts`, `checkLayout.ts`, …) |
| Checks | `visual-builder/packages/checks/src/` (`layout.ts`, `design.ts`, `composition.ts`, `consistency.ts`, `autofit.ts`, `numbers.ts`) |
| Schemas and constants | `visual-builder/packages/schema/src/` (`constants.ts`, `agent.ts`, `run.ts`, `llm/*.ts`, `ops.ts`, `footer.ts`, `platforms.ts`) |
| Workspace config | `visual-builder/workspace/` (`models.json`, `brand.json`, `platforms.json`, `scenarios/S*.json`) |
| Skills given to the models | `visual-builder/skills/` (`design-review`, `social-post-design`, `carousel-design`) |
| Generation overview for people | `visual-builder/docs/how-generation-works.md` |

## 3. Commands

Run from `visual-builder/`:

```bash
npx vitest run                     # unit tests: 131 files, 801 tests, all passing after phase 3
npx tsc -p tsconfig.json           # typecheck: clean after phase 3
npx playwright test                # e2e: 46 tests passing (see the flaky one in §7)
npx tsx --env-file=.env scripts/run-scenario.ts S1 --live   # one live scenario: COSTS MONEY, ask first (rule 1)
```

The scenario files are `workspace/scenarios/S1, S6, S8, S9, S20, S21, S23.json`. `.env` holds `OPENAI_API_KEY`. Don't print it.

## 4. What phases 1 and 2 built

### Phase 1 (§1, §2, §3, §5, plus §12's platform picker)
- v3 prompts with placeholders filled by `prompts/vars.ts`: `platform`, `platformNotes`, `blockSection` (the block catalogue only when the concept uses a block), `blockLimits`, type scale and voice.
- Schemas: Brief v2 (`platform`, `contentShape`, `items`, `hookOptions`), Concept v3 (`archetype`, `headline`, `structure`, `itemTreatment`), design output v3 (`layoutPlan`, `footerNote`), `FixLlmSchema`, and `ClaimCheckResultSchema` (**schema only; no node yet**).
- Design prompt assembly (`designSystemPrompt` in `nodes/design.ts`): design.md, then the short allowlist, the brand kit, and the task section (`design_page`, `restyle`, `fix`, `fallback`). There are two examples per call, picked by archetype (`prompts/examples.ts`).
- Code-drawn footer (`schema/src/footer.ts`, converter `footer.ts`): `apply_edit` rejects footer operations with `FOOTER_MANAGED`, and the `footerNote` op exists (`schema/src/ops.ts`).
- Platform picker in the web app (`PlatformToggle.tsx`) and `workspace/platforms.json`.
- Library items carry `archetype` and `whyItWorks`, and `whyItWorks` reaches the designer (`library/src/payload.ts`).

### Phase 2 (§4, §6)
- **Composition checks**, `packages/checks/src/composition.ts`, run by `nodes/check.ts` on generation and by `designReview` on edits:
  - `fill`: content ends within 96px of the footer zone. Error on generation, warning on edits.
  - `largestGap`: no gap over 96px between top-level groups. On `big-statement` pages, the space above and below the statement may differ by at most 25%.
  - `groupOverlap`.
  - `roleConsistency`: same role, same size and weight, on a page and across a carousel. The measurer now records `fontWeight`.
  - `typeRatio`, a warning: the headline is at least 2.5× the body text.
  - `wordBudget`, a warning: headline at most 10 words, page within `platforms.json` `maxWords`.
  - `mustInclude`, an error.

  Thresholds are in `schema/src/constants.ts` (`FILL_MAX_GAP`, `LARGEST_GAP_MAX`, `BIG_STATEMENT_BALANCE`, `TYPE_RATIO_MIN`).
- **Generation branch loop**, `graph/branch.ts`: design → convert → check → `visual_review` (`designReview` in generation mode). A failed review goes to `fix` (`nodes/fix.ts`, at most `MAX_FIX_ROUNDS` = 2), then `fallback` (the concept forced to a smart block), then `needs_fix`.
  - The loop stops early on the best round (fewest measured errors) when the cost cap is reached, a fix throws, or a fix cannot be converted.
  - Rounds are saved in `concepts/<id>/rounds/<R>/`: 0 is the first draft, 1–2 are fixes, 3 is the fallback.
  - New stream events `review_done` and `fix_started` (`schema/src/run.ts`). Step labels read "Reviewing concept 2" and "Fixing concept 2, round 1".
- **build_carousel** runs the whole carousel through the same graph, starting at `convert`. Its round numbers continue after the cover's.
- **Statuses** (`graph/types.ts`): `ready | ready_after_fix | fallback | needs_fix | failed | running`. `SHOWN_STATUSES` lists the pickable ones. `passed` no longer exists. The picker shows the status with a round count (`apps/web/src/chat/conceptStatus.ts`).
- `designReview` now takes `base?` (optional), `checks?` (items computed by the caller), `node?` (`visual_review` or `design_review`), `branch?`, and returns `cost`.

### Decisions made in phase 2 that you should know
1. There is no separate `groupMargin` kind. The existing `margin` check plus `footerClear` cover the usable area.
2. Overlap with the footer zone is reported only by `footerClear`.
3. The part named "Body" is opened into its children on every archetype (one wrapper deeper when it holds a single list).
4. `mustInclude` matches across all pages, ignoring case and spacing.
5. `roleConsistency` replaced the old `consistency` check in the generation check. The old function is still exported.
6. On generation, every measured error counts for `reviewPasses`; there is no "new versus old" there. **The "error the screenshot shows" part of §9 is still yours (phase 3).**
7. A review that cannot run (a model error) leaves the decision to the checks. The cost cap stops the loop.
8. Fix rounds redo only pages with an error or a P0/P1 finding.
9. Restyle re-checks in edit mode.

### Phase 3 (§7, §8, §9, §10)
- **§8** `nodes/conceptsDiffer.ts` (`conceptProblems`, `settleConcepts`), `blockItemsProblem` in `packages/blocks/src/limits.ts`.
- **§9** `review/problems.ts` (measured problems by id, named problems, `problemLine`), `reviewPasses` (an error of any age fails), `agent/reviewGate.ts` (hints for the composition checks, `stillOpen`), score anchors in `skills/design-review/SKILL.md` (version 3).
- **§10** problem ids travel from "Fix in chat" (`CheckBadge`) or the message to the gate; `check_layout` lists `id · name · problem · measured`; `apply_edit` warns on `roleConsistency`; `chat_agent` runs at medium effort (`models.json` nodes accept `{ tier, effort }`); "Use this" sends the previewed design's hash (`graph/designHash.ts`, 409 `concept_changed`); Auto-fit works on the clicked problem.
- **§7** `nodes/claimTexts.ts`, `nodes/claimCheck.ts` (after `finalize`, after chat edits that change words, before export), `export/exportDesign.ts`, `apps/server/src/routes/export.ts`, `apps/web/src/layout/ExportDialog.tsx`.

### Decisions made in phase 3 that you should know
1. **No export existed** (only a reserved `exports/` folder), so phase 3 added a small one: one PNG per page. PDF and a pixel comparison are not built.
2. The "Use this" bug: the likely cause is that concept ids restart at c1 in every run while the thumbnail kept one address, so the browser could show an earlier run's picture. Thumbnail addresses now carry the design's hash. The bug was never reproduced, so this is a reading of the code, not a confirmed cause.
3. Claim check exceptions to "a number without a fact link is unsupported": list numbers that count up from 1, page markers, a bare number equal to the count of the brief's items, and a source line's own year. Block numbers are held to all approved facts, because block data cannot carry fact links.
4. A text the model leaves out, or a failed model call, counts as unsupported ("not checked") and blocks the export; it never fails the run.
5. Accepting a text counts for those exact words on that part. An edit needs a new look.
6. Old errors on a part the user set by hand do not fail the review; they go to "Needs you".
7. Auto-fit clears one problem per click. If no size clears it, nothing is changed.
8. `renderAndMeasure` returns pages in page order (it used to be the order the measures finished), because role consistency takes its reference from the first pages.
9. The last fix try of the concepts step is settled by code rather than failing the run.
10. After the live run (§8), five code fixes were made. The first two were replayed on the saved drafts, all have unit tests, and the rerun in §8 confirmed them:
    - a fixed-height box made for its tightly set lines no longer counts as "cut off by 11px" (`spillBelow` in `packages/measure/src/dom/index.ts`);
    - the big-statement balance rule applies only when a gap around the statement is over 96px;
    - a fallback with as many errors as an earlier round and lower review scores no longer replaces it (`earlierBest` in `graph/branch.ts`);
    - a page whose background is missing gets `$bg` (`toBackground`), and the contrast check treats a page with no background as white, which is how it is drawn;
    - a text with no letters or digits ("••••") states nothing in the claim check.

11. Owner's decision (2026-12-20): one step of weight at the same size (700 against 800) is a `roleConsistency` **warning**; any size difference or a bigger weight step stays an error.
12. Owner's decision (2026-12-20): the fallback page keeps its headline. Code takes it from the page's last HTML with its fact ids (`headlineOf` in the converter), draws it above the block, and stretches the block over the rest of the page (`fill` on the block node, `env.fill` and `whenFill` in `packages/blocks`; few words also go one type step up). Code gives block items fresh ids and fills in missing nullable fields: those two slips had made 2 of 4 live fallbacks fail.

13. Weak spots fixed after the rerun (2026-12-20, asked for by the owner, confirmed live: §8):
    - **Carousels that repeat a list.** The cause was ours: while only the cover existed, `checkMustInclude` demanded every term of the carousel on it, and the prompts said every item appears on "the page". Now the cover is held to its own message's terms, a missing term is reported on the page it belongs to (`PagePlan`), each page is told what the others say (design 4, design_page 3, concepts 4, fallback 3), and two checks catch what slips through: `pageRepeat` and `emptyRows` (errors on generation, warnings on edits).
    - **Lines through words.** `measurePage` finds thin drawn boxes and straight SVG strokes that cross the letters (`lineThrough` on the text) and `checkLineThrough` reports an error. Strikethroughs, underlines and text on a filled chip do not count.
    - **Claim check too strict.** claim_check 3 asks what the text claims before it gives a verdict; advice, slogans, questions and labels are framing. `scripts/eval-claims.ts --live` (about 1 cent) scores it on 49 labelled texts in `packages/agent/fixtures/claim-cases.json`; run it after any change to that prompt.
    - The new checks were replayed on 256 saved designs: 30 hits, and the hits looked at were real defects.

## 5. What is left

### Phase 4: measure, then tune (§11, §12 remainder, §13, §14)

**§11 Models.** Per-step overrides, a per-tier fallback chain (on model not found, deprecation or repeated 5xx, use the next model and record the substitution in the trace and cost report), and (done in phase 3) `chat_agent` effort medium. **Use luna and terra only (rule 2), never sol.** The model client is in `packages/agent/src/models/` (`client.ts`, `tierFor`). Cost-cap tests compute their caps from `models.json` with `fakeCallUsd()`, so changing prices doesn't break them.

**§12 remainder.** The platform picker and `platforms.json` are done. Still to do:
- The `approve_brief` UI (`apps/web/src/chat/BriefReview.tsx`) shows `contentShape`, the items and the three `hookOptions`. The user picks a hook or writes one, and it goes to concepts as the preferred headline. `approveBriefPayload` in `graph/interrupts.ts` already sends the whole brief; the resume value in `validateResume` needs the hook.
- Show `mustInclude` as exact terms.
- `verifyFacts.ts`: times and durations ("2pm", "1 hour") must match their quote. `numbers.ts` already parses hours and minutes; check "2pm" and "14:00".

**§13 Examples and library.**
- `prompts/examples/` has the four archetype examples, and `examples.test.ts` checks that they load. **Missing:** every example must pass the full check suite through the renderer in CI. Add a test that converts each example and runs `checkNodeV1` or the composition checks (see `nodes/check.test.ts` for the setup).
- Add `big-number` and `map` examples.
- Library seeding needs the owner: they must say which designs are their own. Never set `rights: own` for them.
- In scenario runs, exclude library items whose `topicTags` match the scenario. `library/src/pick.ts` uses `topicTags` today; check whether it prefers or excludes them.

**§14 Tests and acceptance.**
- Add scenarios S-list3, S-list7, S-number, S-opinion, S-news, S-carousel, E-space, E-cutoff and E-restyle to `workspace/scenarios/` (schema `ScenarioSchema` in `@vb/schema`; runner `packages/agent/src/scenarios/runScenario.ts`; criteria in `scenarios/criteria.ts`).
- Report per run: first-draft pass rate, final pass rate and share of fallbacks, median fill (`contentBottom`, `largestGap`), average review scores, claim-check counts, and cost and time per step. Branch state has `rounds`, `status`, `fellBack` and per-round `review.json` / `checks.json`, so a first-draft pass is `status === 'ready'`.
- Done when: S1 and the list scenarios show no first-round `fill` or `largestGap` error, and E-space and E-cutoff pass.

## 6. How tests are built (read before writing any)

- **Fake model.** `testEnv({ responses, route, measurer })` in `packages/agent/test/helpers.ts`. `responses` is a queue; `route(messages)` answers by content first. Parallel branch calls must be **routed**, not queued, or they take each other's answers.
  - A run that reaches `finalize` also calls the claim check: route `You check the words of one social post design` (see `isClaims` in `graph/graph.test.ts`).
  - Every graph test must route the generation review: the system prompt contains `Mode: generation`. See `graph/graph.test.ts` (`isReview` / `passReview`) and `graph/branch.test.ts` (`kindOf`).
  - The fix prompt contains `## This task: fix a page you designed`. The fallback prompt contains `## This task: give the concept as a smart block`.
- **Messages with images** have array content. Read text parts with `(content as {type, text}[])`; `String(content)` gives `[object Object]`.
- **`fakeMeasurer()`** (`test/fakeMeasurer.ts`) measures no nodes, so checks pass. Use `testEnv()` with the shared real measurer (and `closeSharedMeasurer` in `afterAll`) when a test needs real measurements.
- **e2e fake model:** `apps/web/e2e/fixtures/fake-edit.json` holds `routes` (the claim check, then `Mode: generation` with a passing review, then the generation steps) plus a `queue` shared by every chat test in order. Keep its format: **1-space indent, no trailing newline**.
- Write the failing test first, watch it fail, then implement.

## 7. Known issues

- `apps/web/e2e/checks.spec.ts` "edit to redraw with checks under 300 ms" is flaky. It polls for the timing badge to change and fails when two timings are equal (29 ms both). It passes when rerun.
- The IDE shows stale TypeScript errors in files you aren't editing. Trust `npx tsc -p tsconfig.json`.
- Live design calls sometimes hit the 60 s `MODEL_TIMEOUT_MS`.
- `S21` (references on and off) can't pass until a similarity check exists. It is also the most expensive scenario: 20 runs, $0.18 at baseline.

## 8. Baseline numbers (phase 1, live, gpt-6-luna, 2026-12-20)

| Scenario | Result | Cost |
|---|---|---|
| S1 Idea only | pass | $0.012 |
| S6 Six-page carousel | fail: `accent2` text on `bg-light`, contrast 2.54:1 | $0.061 |
| S8 Very short content | fail: header cut off by 11px, plus the same contrast pair | $0.010 |
| S9 Converter round trip | pass | $0.086 |
| S20 Restyle | pass | $0.010 |
| S21 References on and off | fail: similarity check not built | $0.177 |
| S23 Resume after a pause | pass | $0.009 |

Total: $0.36. ### Phases 2 and 3 together (live, gpt-6-luna, 2026-12-20, before the fixes in §4 decision 10)

| Scenario | Result | Cost |
|---|---|---|
| S1 | pass | $0.020 |
| S6 | pass, but the last page was white with an invisible headline (found by eye, fixed) | $0.113 |
| S8 | pass | $0.025 |
| S9 | pass, worst round trip 0.000% on 30 pages | $0.185 |
| S20 | pass | $0.016 |
| S23 | pass | $0.023 |

Total $0.38 for 15 runs and 45 concepts (S21 not run).
- **First draft passed:** 15 of 45. **Passed in the end:** 41 of 45; 4 ended as needs_fix.
- **First-draft errors (concepts):** roleConsistency 13, overflow 10, largestGap 6, contrast 2, overlap 2, squashed 2, mustInclude 1, footerClear 1. No `fill` error on any first draft.
- **Replay of 42 saved first drafts (S6 left out) after the overflow and balance fixes:** drafts with no check error went from 18 to 26; only false alarms went away.
- **Claim check:** 180 texts: 71 supported, 91 framing, 13 unsupported, 5 overstated. 7 of 15 designs would be held back at export. Six of the 18 flags were password dots (fixed); some others look too strict ("SEARCH FIRST", "YOUR FIRST ACCOUNT").
- **Found and changed since:** roleConsistency on 700 against 800, and the fallback page (§4 decisions 11 and 12).

### Rerun after those changes (live, 2026-12-20): S1, S8, S23, S6, all pass, $0.154

| Same four scenarios, 12 concepts | Before | After |
|---|---|---|
| First draft passed | 3 | 8 |
| Passed in the end | 11 | 11 |
| Extra rounds (fixes and fallbacks) | 21 | 15 |
| Average review score, last round | 3.83 | 3.94 |
| Cost | $0.182 | $0.154 |

The fallback pages were used on two carousels (S6 c2, c3) and rescued one. On the other, a five-card block ran over the footer unreported; fixed after the rerun (a filling block is never smaller than its content, tighter cards), tested but not rerun live. So is "Continue to Step 2", which the claim check flagged as a number.

### Run after the weak-spot fixes (live, 2026-12-20): claim eval, S1, S6, all pass, $0.095

- **Claim eval:** 33 of 33 fine texts let through, 16 of 16 real claims caught (first try 29 of 33: the model left out 3 texts, so `judgeTexts` now asks once more for those). S1 had no flagged text; S6 had one, the page marker "3/6 · Swipe →", now read as a marker (fixed by code after the run).
- **S6:** $0.068 against $0.108, 211 s against 381 s; one fallback call against six; no page repeats another; all 3 carousels pass.
- **Open:**
  - The carousel cover is step 1, not a cover. With 6 steps and 6 pages the plan has no room for an opening page, and a headline about step 6 over step 1 (c3) cost four rounds.
  - Content pages are sparse: one 28px sentence in a card most of the page high. `fill` sees the card, not the empty space in it.
  - Content pages may have no headline (S6 c3, pages 2 to 6).
- The points below are from the earlier runs; the first three are fixed.
- **Earlier:** the claim check is strict about headlines ("One account. One password." is overstated): 3 of these 4 designs would be held back at export; the carousel S6 c1 repeats the same six-step list on every page, and page 5 shows steps with no text; nothing measured catches a line drawn through text (S1 c3); 2 fix calls in the first run hit the 60 s timeout; the model sometimes fills unused fields with nonsense (":null"); the reviewer marks the placeholder brand name "Your brand" in `brand.json` as unfinished.

The 2.54:1 contrast is one brand pair, `accent2` #5B4BDB on `bg-light` #232046. The design prompt does not forbid it yet; a one-line rule in `prompts/design.md` would.

## 9. Suggested order

1. Look at the open points of the live runs (§8).
2. Phase 4: §14 scenarios first (so §11 can be measured), then §12 and §13, then §11.
3. Before merging: run the full unit, typecheck and e2e suites, and offer the owner a whole-branch review by a separate agent (ask first; it costs money).
