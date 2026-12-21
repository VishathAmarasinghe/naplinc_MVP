# Visual builder v4: from clean templates to production-quality design

*Written 2026-12-20 for the coding agent working in `visual-builder/` on `main` at `1d7faef` (v3 phases 1–3 done). Read this file, then `vb-prompts-v3/HANDOVER.md` (rules, test helpers, known issues), before changing anything. New prompt drafts are in `vb4/prompts/`, new skill drafts in `vb4/skills/`.*

## 0. Goal, rules and how to work

### 0.1 Goal
After v4 the agent should make posts that a demanding designer would publish, that do not look alike from one run to the next, and that arrive fast:

| Target | Today (measured 2026-12-20) | v4 target |
|---|---|---|
| Blind score "would post as is" (realistic set, §2) | not measured; estimated about 6/10 | ≥ 7 of 10 inputs have at least one postable concept; average quality score ≥ 4.0/5 |
| Distinctness: the three concepts of a run use different compositions | rarely (same headline + panels + summary box) | ≥ 2.5 distinct composition families per run on average (P0.4) |
| Time from "Continue" to first concept visible | 60–150 s | p50 ≤ 45 s, p90 ≤ 75 s |
| Time to all three concepts visible | 140–215 s | p50 ≤ 75 s, p90 ≤ 110 s |
| Polish of the picked concept (after the pick, in the background) | n/a (done before the pick) | p50 ≤ 60 s |
| Chat edit | 60–150 s | p50 ≤ 40 s |
| Broken output at export (overflow, cut off, overlap, contrast, unsupported claim) | rare | 0 |
| Cost per single-post run, polish included | US$0.016–0.027 | ≤ US$0.20 (headroom for terra and images) |
| Design calls that time out | 3 of 6 in one run | 0 in 20 runs |

### 0.2 Rules from the project owner (unchanged, follow them)
1. **Ask before spending money.** Before any live run, give the estimated cost and wait for a yes.
2. **Never use OpenAI "sol" models.** Text tiers use `gpt-6-luna`; where a step needs more, use `gpt-6.1-terra`. Image generation uses an OpenAI image model chosen in `models.json` (§6.2); confirm the model id with the owner before the first live call.
3. **Measure each phase** with the evaluation in §2 before starting the next.
4. **Commits only when asked**, only `visual-builder/`, `vb-prompts-v3/` and `vb4/`. Never touch the unrelated work at the repo root.
5. **Keep tool output small;** long logs go to a file.

### 0.3 How to read each change
Every change has an id (`P2.3`), the issue ids it closes (§1), **Files**, **Do**, **Tests** and **Done when**. Write the failing test first (see HANDOVER §6 for the fake model, routed parallel calls and the real measurer). Keep the e2e fixture format in `apps/web/e2e/fixtures/fake-edit.json` (1-space indent, no trailing newline).

### 0.4 Phase overview

| Phase | Theme | Main issues | Live cost to measure |
|---|---|---|---|
| P0 | Evaluation you can trust: realistic scenarios, blind scoring, metrics | Q1, Q2 | ≈ US$0.40 baseline |
| P1 | Correct checks and quick speed wins | C1, C2, S1, S2, G1, G2, B1 | ≈ US$0.40 |
| P2 | Creative freedom: art direction, design prompt v4, avoid-list, self-critique | D1–D6, K1 | ≈ US$0.60 |
| P3 | Visual material: icons as design, diagrams, generated images | V1–V3 | ≈ US$1.00 (images) |
| P4 | Explore then build, drafts first, polish after the pick | D4, S1, S3 | ≈ US$0.80 |
| P5 | Review that judges: terra, ranking, stricter pass rule | R1–R3 | ≈ US$0.60 |
| P6 | Chat edits that scale and finish fast | E1–E3 | ≈ US$0.20 |
| P7 | Carousel and platform | CA1–CA3, PL1 | ≈ US$0.80 |
| P8 | Production hardening | H1–H6 | ≈ US$0.60 |

P1 is independent of the rest and should land first. P2 and P3 can be built in parallel by two people. P4 depends on P2 (concepts with directions). P5's ranking depends on P4 (sketches).

---

## 1. Issue register

Every issue found in the review (doc "Visual builder: agent quality review", 2026-12-20) and the follow-up discussion, with the change that closes it.

| Id | Issue | Evidence | Closed by |
|---|---|---|---|
| Q1 | Test set does not measure quality: 5 of 7 scenarios are "Don't reuse passwords" | `workspace/scenarios/*.json` | P0.1 |
| Q2 | No blind scoring or distinctness metric; pass rates only | `scenarios/criteria.ts` | P0.2, P0.3 |
| C1 | Fill and gap checks measure container boxes and open only a part named "Body": any stretched box hides empty space | `checks/src/composition.ts` `topLevelGroups`; E-space edit passed with a 200 px band | P1.1 |
| C2 | No check for hollow panels (tall boxes, little content) | S6 carousel, G1 c2/c3 | P1.2 |
| S1 | Design and fix calls hit the 60 s timeout and restart | G2 trace: 3 of 6 design calls | P1.3 |
| S2 | Design system prompt is 27,600 characters; two examples are 11,000 | G2 trace | P1.4, P2.2 |
| S3 | Review and fix rounds run before the user sees anything | `graph/branch.ts` | P4.3 |
| G1 | Facts miss list lead sentences and the intro line; claim check then flags them | G1 brief, claim check flag | P1.5 |
| G2 | Items land word for word ("Step 1: …" beside "01", lower-case starts) | S6, G2 | P1.6 |
| B1 | Brand kit still "Your brand"; type scale stops at 120 px | `workspace/brand.json` | P1.7 |
| D1 | Every design shares one layout: headline top left, stacked panels, a summary box that repeats the headline | 18 of 18 finals reviewed | P2.1–P2.4 |
| D2 | The v3 prompt and its four examples ask for the current AI design tells (near-black + one bright accent, identical rounded cards, all-caps labels everywhere, 01/02/03 markers, one coloured headline word) | `prompts/design.md` v3, `prompts/examples/*` | P2.2, P2.5 |
| D3 | No visual direction per concept; concepts are text strategies | `prompts/concepts.md` v3 | P2.1 |
| D4 | No exploration: exactly three full designs, then fixing | `graph/graph.ts` | P4.1, P4.2 |
| D5 | Spreading instead of scaling (90 px gaps, hollow cards) | G1 c1 plan, S6 | P2.2, P1.1, P1.2 |
| D6 | The designer never sees its own render | `nodes/design.ts` | P2.6 |
| K1 | Skills contradict the prompts (coloured word, "full page reads cramped", no text suggestions) | `skills/social-post-design`, `skills/design-review` | P2.5 |
| V1 | Icons confined to small badges | `prompts/design.md` v3 | P3.1 |
| V2 | No diagrams: SVG limited to geometry decoration | `prompts/design.md` v3 | P3.2 |
| V3 | No images unless the user uploads one; no image generation | `packages/assets` | P3.3 |
| R1 | Reviewer on luna low effort; scores cluster at 4; passes known P1 problems | review.json files; `models.json` | P5.1 |
| R2 | Absolute 1–5 scores with no comparison | `review/designReview.ts` | P5.2 |
| R3 | P1 findings never fail a review | `reviewPasses` | P5.3 |
| E1 | Chat agent spreads instead of scaling; made a page worse | G1 edits | P6.1, P6.2 |
| E2 | Edits take 1–2.5 min (2 polish rounds of 4 steps) | G1 edits | P6.3 |
| E3 | Chat agent passes its own regressions (gap hidden in a stretched box) | G1 edit 1 | P1.1, P6.2 |
| CA1 | Carousel cover is step 1, not a hook | S6 | P7.1 |
| CA2 | Every carousel page is one tall hollow panel | S6 | P7.2, P1.2 |
| CA3 | Cover footer says "Save…", content pages "Swipe" | S6 | P7.1 |
| PL1 | Platform barely changes output; Instagram word budget only a warning | G2 | P7.3 |
| H1 | No model fallback chain | `models/client.ts` | P8.1 |
| H2 | One timeout for every node | `schema/src/constants.ts` | P1.3 |
| H3 | No per-run time report; latency invisible | traces only | P0.3, P8.2 |
| H4 | Examples are not checked in CI | `prompts/examples.test.ts` loads only | P8.3 |
| H5 | Concurrency and rate limits not bounded (6 sketches + 3 designs + images in parallel) | new in v4 | P8.4 |
| H6 | Phase 4 items from the v3 handover (hook picker, mustInclude display, times in verifyFacts) | HANDOVER §5 | P8.5 |

---

## 2. Phase P0: evaluation you can trust

Nothing else in this plan can be judged without this. Build it first, run it on v3 as the baseline.

### P0.1 Realistic scenario set (Q1)
**Files:** `workspace/scenarios/R*.json` (new), `packages/schema` `ScenarioSchema` (no change expected), `packages/agent/src/scenarios/runScenario.ts`, `scenarios/criteria.ts`.

**Do:** add twelve scenarios with real material, mixed platform and format. Keep S6, S8, S9, S20, S23 as regression tests; drop S1/S21's three-word input from quality scoring.

| Id | Platform / format | Input (write it out in full in the JSON) |
|---|---|---|
| R1 | LinkedIn single | 3 lessons from splitting a monolith into microservices (the G1 text from the review) |
| R2 | Instagram single | Code review wait time cut from 2 days to 6 hours, three changes (the G2 text) |
| R3 | LinkedIn single | 3 short tips with no numbers (e.g. writing better commit messages) |
| R4 | LinkedIn single | 7 tips (e.g. 7 habits for effective 1:1 meetings), each one line |
| R5 | LinkedIn single | One strong statistic with a source paragraph (paste a short public report paragraph) |
| R6 | LinkedIn single | A one-paragraph opinion with a personal angle ("Most standups are status reports…") |
| R7 | LinkedIn single | A news paragraph about a product launch, with a date and two numbers |
| R8 | LinkedIn single | A comparison: monorepo vs polyrepo, 4 points each |
| R9 | LinkedIn single | A personal story with a turn (a failed deploy and what changed) |
| R10 | LinkedIn carousel, 5 pages | Notes: how to run a blameless postmortem in five steps |
| R11 | Instagram carousel, 4 pages | Notes: 4 desk stretches for engineers |
| R12 | LinkedIn single | A framework with named parts (e.g. "the 3 Cs of code review: correct, clear, consistent") |

Criteria per scenario: the existing hard ones (no broken output, items present, mustInclude, claim check counts) plus timings (`firstConceptMs`, `allConceptsMs`) and cost. No visual criterion here: that is P0.2.

**Tests:** schema validation of each file; a fake-model run of R1 and R10 end to end.

**Done when:** `npx tsx scripts/run-scenario.ts R --live` runs all twelve and writes one report.

### P0.2 Blind scoring sheet (Q2)
**Files:** `scripts/score-sheet.ts` (new), output `workspace/reports/<date>-<label>/sheet.html` and `scores.json`.

**Do:** after a scenario batch, build one static HTML page that shows every concept's final render (all pages for carousels) in random order, without run, prompt version or status. For each concept a person enters:
- Quality 1–5 (1 broken, 2 weak, 3 fine but generic, 4 good, 5 would post proudly)
- "Would post as is" yes/no
- Composition family (dropdown, P0.4)
- Free note

Scores save to `scores.json` (a download button, since the page is static). A second script `scripts/score-report.ts` joins scores with run data and prints per label: average quality, share postable, inputs with at least one postable concept, distinct families per run, time and cost percentiles.

**Done when:** the owner can score a 36-concept batch in under 20 minutes and get a report comparing two labels (for example `v3-baseline` vs `v4-p2`).

### P0.3 Run metrics in every run (H3)
**Files:** `packages/agent/src/graph/graph.ts`, `graph/branch.ts`, `trace/*`, `runs/<run>/metrics.json` (new).

**Do:** write `metrics.json` at the end of every run: wall time per node and per branch, time to first and all concepts, time to pick, polish time, model calls by node with tokens, cost, timeouts and retries, rounds per concept, check errors per round, review scores per round. The scenario runner and the score report read it.

**Done when:** every live run in `workspace/projects/*/runs/*` has `metrics.json` and the score report shows p50/p90 timings.

### P0.4 Distinctness labels (Q2)
Composition families used in scoring and later in concepts (§4): `type-poster` (type only, no panels), `hero-number`, `split`, `timeline-path`, `grid`, `stacked-rows`, `diagram`, `image-led`, `annotated-object` (an icon or image with callouts), `editorial` (columns, pull quote), `other`. Put the list in `packages/schema/src/constants.ts` as `COMPOSITION_FAMILIES`.

**Baseline:** run R1–R12 on v3 with luna (about US$0.40), score blind, save as label `v3-baseline`. Every later phase is compared with it.

---

## 3. Phase P1: correct checks and quick speed wins

### P1.1 Fill and gaps measured on content, not boxes (C1, D5, E3)
**Files:** `packages/checks/src/composition.ts`, `composition.test.ts`, `packages/schema/src/measurement.ts` (no change needed: `kind`, `bgColor`, `decoration` are already measured).

**Do:**
- Replace `topLevelGroups` as the basis of `fill` and `largestGap` with **content bands**: collect the boxes of what is drawn: every `text`, `icon`, `image`, `block`, `blockItem` node, and every `element` with a non-null `bgColor` or a border that differs from the page background (panels count as drawn, but see P1.2). Skip `decoration: true` nodes and nodes inside the footer zone.
- Merge boxes into horizontal bands: sort by `y`, merge any box that overlaps the current band vertically. The gaps between bands are the page's empty runs.
- `fill`: the last band ends within `FILL_MAX_GAP` (96 px) of `USABLE_AREA.bottom` (1206).
- `largestGap`: the largest empty run between bands ≤ `LARGEST_GAP_MAX`.
  - **Severity:** error when the run is over 30% of the usable height (343 px); warning above 96 px.
  - **Exception:** for `big-statement` / `type-poster` / `hero-number` pages, the runs above and below the focal element may differ by at most 25% (the existing balance rule).
- Remove the dependency on the name "Body". Keep `topLevelGroups` only for `groupOverlap`.
- A panel (an element with a background) does not "fill" space by itself: when computing bands, a panel counts only where it has content inside it, unless the panel is shorter than 200 px (a strip or a small card counts as drawn).

**Tests (real measurer):**
- the E-space page from the review (steps at the top of a `flex:1` box named "Timeline") gives a `largestGap` error;
- the v3 timeline example passes;
- a big statement in the optical middle passes;
- two small cards in the middle of an empty page fail `fill`.

**Done when:** replaying the saved finals from the review flags every design where a box hides a vertical empty run over 96 px (S6 pages, G1 edit 1's page), and no design without one. Horizontal voids (empty space beside a narrow column, as in S1 c3) are left to the review.

### P1.2 Hollow panel check (C2, CA2, D5)
**Files:** `packages/checks/src/composition.ts`, constants in `schema/src/constants.ts`.

**Do:** new check `hollowPanel` for every measured `element` with a background or border, taller than 200 px:
- content height = the union of its descendants' content boxes (text, icon, image, block);
- **fail when** the content covers under 55% of the panel's inner height, or the largest empty run inside the panel is over 120 px;
- **severity:** error on generation, warning on edits;
- message names the panel and the empty run in px, with a hint ("shrink the panel or enlarge its content").

Add it to `FIX_HINTS` in `agent/reviewGate.ts`.

**Tests:** the S6 carousel page fails; G1 c2's "4 months" card fails; a card with title top, text bottom and 40 px between passes.

### P1.3 Timeouts per node (S1, H2)
**Files:** `packages/schema/src/constants.ts`, `packages/agent/src/models/client.ts`, `workspace/models.json` schema.

**Do:**
- Allow `timeoutMs` per node in `models.json` (`"design": { "tier": "strong", "timeoutMs": 150000 }`); default stays `MODEL_TIMEOUT_MS` (60 s).
- Set 150 s for `design`, `design_page`, `fix`, `revise`, `fallback`, `restyle`, `sketch` 60 s, review 90 s.
- `chatFor` caches one client per model + effort + timeout.
- On a timeout, retry once only (not twice) for these long nodes; record `timeout: true` in the trace and `metrics.json`.

**Done when:** 20 live design calls show zero timeouts.

### P1.4 Prompt order for caching and one example (S2)
**Files:** `packages/agent/src/nodes/design.ts` (`designSystemPrompt`), `prompts/examples.ts` (`pickExamples`).

**Do:**
- Order the system prompt so everything identical across branches and runs comes first: the rules text, the allow-list, the brand kit, the design skill. Variable parts (examples, block section, platform notes, task section) go last. This lets the provider's prompt cache serve the long common prefix for the three parallel branches and every fix call.
- `pickExamples(…, n = 1)`. P2 replaces examples entirely; this is the interim saving.
- Log `cachedInputTokens` per call in `metrics.json` and check that design calls 2 and 3 of a run show cached input.

### P1.5 Facts: list leads and intro lines (G1)
**Files:** `prompts/facts.md` → v3 (draft in `vb4/prompts/facts.md`), `nodes/verifyFacts.ts` (times, H6).

**Do:** apply the draft. It adds:
- each list item's lead sentence is a fact (the lesson itself, not only its support sentence);
- the intro sentence that frames the list is a fact ("…last year", "in one quarter");
- times and durations ("2pm", "14:00", "1 hour", "4 months") must match their quote (`numbers.ts` already parses hours and minutes; add "pm/am" and month/week/day units).

**Tests:** fake-model test that the R1 facts include "Start with the seams, not the services" and the intro; the claim check no longer flags "From last year's monolith-to-microservices migration".

### P1.6 Item clean-up (G2)
**Files:** `prompts/design.md` (v4 draft covers it), `prompts/brief.md` (unchanged), `packages/agent/src/nodes/claimTexts.ts`.

**Do:** the design prompt (P2.2) allows dropping numbering prefixes ("Step 1:", "1.", "#1") when the design numbers the items itself, and capitalising the first letter. In the claim check, treat a text that equals a fact's text without such a prefix, or with only its first letter's case changed, as `supported` by code (no model call).

### P1.7 Brand kit (B1)
**Files:** `workspace/brand.json`, `packages/schema/src/brand.ts`, `prompts/vars.ts`, `brandForPrompt` in `nodes/design.ts`.

**Do:**
- Ask the owner for the real brand name and handle; until then use "Naplinc" / "@naplinc" only if they confirm. Never ship "Your brand" in scored runs.
- Add an optional `jumbo` step to `typeScale` (default 200 px) for one number or a statement of up to 4 words per page.
- Add `themes.accent` (a full-accent background theme: bg = the brand accent, ink = on-accent) so concepts can choose dark, light or accent pages (P2.3). Validate contrast on load as today.

**Measure P1:** rerun R1–R12 (≈ US$0.40), label `v4-p1`. Expect: fewer hidden-gap passes (more fix rounds at first), no timeouts, similar look.

---

## 4. Phase P2: creative freedom

This phase removes the prompt rules that force one layout, adds an art-direction step, and lets the designer look at its own work.

### P2.1 Concepts with an art direction (D1, D3)
**Files:** `prompts/concepts.md` → v4 (draft in `vb4/prompts/concepts.md`), `packages/schema/src/llm/*` (Concept LLM schema), `packages/schema/src/agent.ts` (`Concept`), `nodes/concepts.ts`, `nodes/conceptsDiffer.ts`, `nodes/design.ts` (`conceptForPrompt`), `apps/web/src/chat/ConceptPicker.tsx` (show the direction line).

**Do:** extend each concept with a `direction` object (exact fields in the prompt draft):
- `family`: one of `COMPOSITION_FAMILIES` (P0.4)
- `theme`: `dark | light | accent` (brand themes)
- `type`: the type treatment in one line ("one jumbo number, everything else body size")
- `wireframe`: a rough ASCII wireframe of the page, at most 14 lines × 40 characters
- `boldMove`: the one memorable thing on the page
- `material`: `type | icons | diagram | image | number`, with `imageBrief` (string or null) when `image`
- `avoid`: which generic defaults this concept consciously avoids

In `conceptsDiffer.ts` (`conceptProblems`), require:
- three different `family` values;
- at least two different `theme` values across the three concepts;
- at least one concept whose family is not `grid` or `stacked-rows`;
- no `wireframe` that has stacked identical boxes for every item in all three concepts.

The embedding check stays on idea + headline.

`conceptForPrompt` passes the whole direction to the designer.

**Tests:** schema test; `conceptProblems` unit tests for each rule; a fake-model run where concepts share a family gets one repair call naming the rule.

### P2.2 Design prompt v4: hard rules, an avoid-list, and freedom (D1, D2, D5, S2, G2)
**Files:** `prompts/design.md` → v4 (draft in `vb4/prompts/design.md`), `prompts/vars.ts`, `nodes/design.ts` (`designSystemPrompt`), `prompts/examples.ts`.

**Do:** replace design.md with the draft. It keeps:
- **Hard rules:** canvas and usable area, footer zone and `footerNote`, facts vs framing words, `data-fact`, `data-role`, `data-name`, allow-listed HTML, type scale sizes, minimum size, contrast pairs.
- **The quality floor.**

It removes:
- the craft table with fixed sizes per role;
- the fixed skeleton;
- "fill with flex:1";
- the panel and card recipe;
- the "highlight key words" instruction.

It adds:
- design from the concept's `direction`, `wireframe` first;
- **the avoid-list** (`{{avoidList}}`, filled from `skills/social-post-design` v2 §Avoid), naming the current AI tells. A concept's direction may use one of them only when it says why;
- scale before spreading, with numbers;
- "be bold in one place";
- the item clean-up rule (P1.6);
- the layout plan (kept, shorter).

Examples:
- Stop sending examples by default (`{{examples}}` removed from design.md).
- Keep `prompts/examples/` as test fixtures and for the chat agent's skill only.
- If P2 measurement shows a quality drop on luna without examples, try one example from a **different** family than the concept's, as a quality bar only (a setting `designExamples: 'none' | 'other-family'` in `models.json` node config).

**Tests:** `prompts/assembly.test.ts`: no unfilled placeholder, no example text unless the setting is on, system prompt under 16,000 characters.

### P2.3 Themes per concept (D2)
**Files:** `nodes/design.ts` (`brandForPrompt(brand, theme)` already takes a theme), `nodes/convert.ts` / draft-to-design (page tokens from the concept's theme), `packages/renderer` (no change), `checks` contrast (uses page tokens).

**Do:**
- The concept's `direction.theme` picks the brand theme for that concept's tokens.
- The designer receives that theme's tokens only.
- The saved design records `theme`; the theme picker in the canvas still works.

### P2.4 No restating box, no filler interface (D1)
Covered by the design prompt draft (avoid-list items). Also add a soft check `restatesHeadline`:
- **Trigger:** any text other than the headline whose words overlap the headline's or the core message's by 70% or more (after removing stop words).
- **Output:** a warning, with the part named, sent to the self-critique (P2.6) and the reviewer.

Add a soft check `repeatedLabel`: the same label text (for example "ACCOUNT") used 3 or more times on a page → warning.

### P2.5 Skills v2 aligned with the prompts (K1, D2)
**Files:** `skills/social-post-design/SKILL.md` → v2 (draft in `vb4/skills/social-post-design/SKILL.md`), `skills/design-review/SKILL.md` → v4 (draft in `vb4/skills/design-review/SKILL.md`), `skills/fill.ts` (new placeholder `{{avoidList}}` reads the Avoid section).

**Do:** apply the drafts:
- one source of truth for the avoid-list (the social-post-design skill's "Avoid" section, read by `skills/fill.ts` into `{{avoidList}}` for the concepts, design, rank, review and chat prompts). When a prompt has both `{{designSkill}}` and `{{avoidList}}`, `fill.ts` strips the Avoid section from the skill text so the list appears once;
- fill by scaling;
- headline improvements allowed;
- the reviewer may suggest shortening framing words.

### P2.6 Self-critique: the designer looks at its render (D6)
**Files:** new prompt section `prompts/revise.md` (draft in `vb4/prompts/revise.md`), `nodes/fix.ts` (add `reviseNode`, reuse `fixNode` plumbing), `graph/branch.ts`, `models.json` (`revise` node → strong tier).

**Do:** after the first `check`, the branch calls `revise` once, before any external review. It gets:
- the page HTML and its `layoutPlan`;
- a screenshot with the real footer;
- the concept's direction;
- the measured problems (errors and warnings);
- the avoid-list.

It returns:
- `critique`: what a senior designer would change, at most 6 lines;
- `verdict`: `keep | revise`;
- the revised page when the verdict is `revise`.

Code keeps the revised page only if it has no more errors than the original. Then the branch continues: convert → check → (P4: show the draft).

This replaces fix round 1 on the first draft; the external review moves to the polish stage (P4.3).

**Tests:** branch test with a routed fake model: revise returns `revise` with a page that has fewer errors → kept; one with more errors → discarded and the original kept.

**Measure P2:** rerun R1–R12 (≈ US$0.60), label `v4-p2`, blind score. Also run P2 once with `design` and `revise` on terra (≈ US$0.80 extra) to learn whether luna is the limit. Decide the design tier with the owner from the scores.

---

## 5. Phase P3: visual material

### P3.1 Icons as design, not badges (V1)
**Files:** `prompts/design.md` v4 (draft covers it), `packages/converter/src/placeholders.ts` (icon placeholder size and colour limits), `packages/assets/src/icons.ts` (search quality).

**Do:**
- Allow icons at any size from 32 px to 480 px.
- Allow a single huge icon as the hero, and icon groups (a row or cluster of 3–7) as an illustration.
- Allow an icon with callout labels (the `annotated-object` family).
- Keep one stroke style per page (Tabler's 2 px outline scaled with size).
- Improve icon search for abstract meanings: add synonyms from a small JSON map (`workspace/icons/synonyms.json`, for example "deploy → rocket, upload", "boundary → border, fence, separator") and return the top 3 candidates.
- Let the converter pick the first candidate that is not already used on the page.

**Tests:** converter test that a 320 px icon converts and renders; search tests for 20 abstract terms from R1–R12.

### P3.2 Diagrams in SVG (V2)
**Files:** `prompts/design.md` v4, `packages/schema/src/allowlist.ts` (check `marker`, `path` with arrow markers, `text` limits), `packages/converter` (round trip of diagrams).

**Do:**
- Allow the model to draw diagrams: flows with arrows, cycles, trees, Venn circles, 2×2 matrices, timelines with ticks, simple bar or dot comparisons.
- Keep text in diagrams as real HTML text positioned over the SVG, or SVG `text` for labels of up to 4 words (as today).
- Forbid figurative drawing: people, faces, rooms, devices, scenes. These go to image generation (P3.3).
- Add `marker` and `defs` arrowheads to the allow-list if missing, with tests for the sanitiser and round trip.

**Tests:** round trip of three diagram fixtures (flow, cycle, 2×2) under `PIXEL_DIFF_MAX_PERCENT`.

### P3.3 Generated images (V3)
**Files:**
- `workspace/models.json`: new `image` tier, e.g. `{ "provider": "openai", "model": "<owner-confirmed image model>", "size": "1024x1024", "quality": "medium", "usdPerImage": 0.04 }`
- `packages/agent/src/models/client.ts`: add an `image(ctx, { prompt, size })` method that returns a PNG buffer and a cost entry, traced like other calls
- new node `nodes/makeImages.ts`
- `packages/assets/src/upload.ts`: reuse `processUpload` to store
- `packages/store`: asset meta with `rights: "generated"`, `prompt`
- `brand.json`: new `imageStyle` string
- `prompts/image_brief.md` (draft in `vb4/prompts/image_brief.md`)
- `graph/graph.ts`
- cost caps in `schema/src/constants.ts`

**Do:**
- **When:** when a chosen concept's `direction.material` is `image` and `imageBrief` is set, `makeImages` runs for that concept before its design call (in parallel with the other branches' designs).
- **The image prompt:** a cheap-tier call turns the brief, the brand's `imageStyle` and the theme colours into an image prompt (`image_brief.md`). No text in the image, no real people, no logos.
- **Generation:** generate one image, process it with `processUpload`, store it as a project asset, and pass its asset id to the design call ("Generated image a7: …").
- **Limits:** at most 2 images per run (`MAX_GENERATED_IMAGES = 2`); each counts against the cost cap.
- **Failure:** if generation fails or the cap is reached, the design gets no asset and its prompt says to use type, icons or a diagram instead.
- **Contrast:** the check on images (rendered pixels) already exists and applies.
- **Ask before the first live call** (rule 1): image calls cost more than text calls.

**Tests:** fake image client returning a fixed PNG; graph test that an `image` concept gets an asset id and others do not; cap test.

**Measure P3:** rerun R1–R12 (≈ US$1.00 with images), label `v4-p3`, blind score; record images per run and their cost.

---

## 6. Phase P4: explore, then build; drafts first; polish after the pick

This phase changes the graph. It gives variety (many quick sketches, keep the best three) and speed (show drafts early, polish only the picked one).

### P4.1 Six directions, six sketches (D4)
**Files:**
- `prompts/concepts.md` v4 (the draft asks for `{{conceptCount}}` concepts)
- `nodes/concepts.ts`
- new `nodes/sketch.ts`
- new prompt `prompts/sketch.md` (draft in `vb4/prompts/sketch.md`)
- `graph/graph.ts`
- `graph/types.ts`
- `models.json`: `sketch` → strong tier, effort `low`, `timeoutMs` 60000

**Do:**
- `make_concepts` asks for 6 concepts (single posts; 4 for a carousel cover).
- The differ rules apply to the 6 (at least 4 families).
- A new fan-out `sketch` (LangGraph `Send` per concept) makes one quick low-detail page per concept: the real layout, real text and sizes, no polish, no images (an image area is a flat box labelled "image").
- Convert and measure each sketch with the hard checks only; no review, no fix.
- Save under `concepts/<id>/sketch/`.

### P4.2 Rank and pick three (D4, R2)
**Files:** new prompt `prompts/rank.md` (draft in `vb4/prompts/rank.md`), new `review/rankSketches.ts`, `graph/graph.ts`, `models.json` (`rank` → vision tier; after P5 terra).

**Do:**
- One vision call sees all sketches side by side (low-detail screenshots, labelled A–F) with the brief and each concept's direction.
- It returns a ranking, the three to build (good and different from each other), and for each pick the one improvement to make when building.
- Code enforces different families among the three; if the model picks two of one family, take the next ranked of another family.
- The picks go to the branch fan-out (existing `branch` node); the others are dropped (kept on disk for "three more").
- "Three more" first offers the unpicked sketches' next three before making new concepts.

### P4.3 Drafts first, polish after the pick (S3)
**Files:** `graph/branch.ts`, `graph/graph.ts`, `graph/interrupts.ts` (`pickConceptPayload`, `validateResume`), new node `polish` (reuse the review → fix loop from v3 `branchGraph`), `apps/web/src/chat/ConceptPicker.tsx`, `generationStore.ts`, `runReducer.ts`, `sse.ts`, `schema/src/run.ts` (events).

**Do:** split the v3 branch loop in two:
1. **Before the pick** (per chosen sketch, in parallel):
   - design (full, from the sketch's HTML and the rank's improvement note);
   - convert, check, revise once (P2.6), convert, check;
   - if hard errors remain, one fix round with the measured items (no external review);
   - then `concept_ready`.

   Statuses: `ready`, `ready_with_issues` (hard errors left: pickable, marked), `failed`.
2. **After the pick** (the chosen concept only):
   - `polish`: the external review (P5) and up to 2 fix rounds;
   - for a carousel, `build_carousel` first, then polish on its pages;
   - then `finalize` and `claim_check`.

   Stream `polish_started`, `review_done`, `fix_started`, `polish_done` so the canvas shows "Polishing…" with the current draft.

**UI:**
- The picker shows each concept as soon as it is ready (already streamed), with its family and direction line.
- After "Use this", the canvas shows the draft read-only with a "Polishing… (Stop and keep this)" bar. Stop ends the polish and saves the current best round.
- When polish finishes, the canvas becomes editable and the change card lists what the polish changed.

**Checkpointing:** `polish` is a graph node, so a restart resumes it like other nodes (HANDOVER: runs recover after a restart).

**Tests:**
- graph test with the fake model: three concepts ready before any review call;
- after `pick_concept` resume, review and fix run only for the chosen id;
- Stop keeps the best round;
- e2e: picker shows concept 1 before concept 3 finishes; the polishing bar appears and clears.

**Measure P4:** rerun R1–R12 (≈ US$0.80), label `v4-p4`. Check timing targets (§0.1) and distinctness.

---

## 7. Phase P5: review that judges

### P5.1 Reviewer on terra (R1)
**Files:** `workspace/models.json` (`visual_review`, `design_review`, `rank` → tier `vision` with model `gpt-6.1-terra`, effort `medium`).

Ask the owner before the first live run; estimate from the trace (review input about 9,000 tokens with images).

### P5.2 Comparison instead of absolute scores (R2)
**Files:** `review/designReview.ts`, `prompts/design_review.md` → v3 (draft in `vb4/prompts/design_review.md`).

**Do:**
- Keep the six scores (for history and charts) but anchor them with the avoid-list.
- In the polish review, the reviewer also gets the concept's own first draft (round 0 screenshot) next to the current round, and must say whether the current round is better, the same or worse; a "worse" verdict restores the earlier round (code).
- Ranking (P4.2) does the cross-concept comparison.

### P5.3 Stricter pass rule (R3)
**Files:** `reviewPasses` in `review/designReview.ts`, `graph/branch.ts`.

**Do:** in polish rounds 0 and 1, a P1 finding the designer can fix (not `needsUser`) fails the review; in the last round only P0 and measured errors fail (so the loop ends). Edits keep today's rule plus `stillOpen`.

**Tests:** `reviewPasses` cases per round; branch test that a P1 in round 0 triggers a fix.

**Measure P5:** rerun R1–R12 (≈ US$0.60), label `v4-p5`. Compare average quality of finals and polish time.

---

## 8. Phase P6: chat edits that scale and finish fast

### P6.1 A `scaleRole` operation (E1)
**Files:** `packages/schema/src/ops.ts` (new op), `packages/ops/src/apply.ts`, `inverse.ts`, `packages/agent/src/edit/toOperations.ts`, `tools/applyEdit.ts` (tool schema and description), `packages/ops/src/*.test.ts`.

**Do:**
- New op `{ op: 'scaleRole', pageId?: string, role: 'headline' | 'title' | 'body' | 'label', steps: -2..2 }`:
  - moves every text of that role (on the page, or on all pages) up or down the brand type scale by `steps`;
  - keeps weights;
  - skips locked fields and reports them.
- Inverse restores each text's previous size.
- In `apply_edit` it appears as one operation; the result lists the new size and any new layout errors.

### P6.2 Scale-first editing and verified space use (E1, E3)
**Files:** `prompts/chat_agent.md` → v8 (draft in `vb4/prompts/chat_agent.md`), `agent/reviewGate.ts` (hints).

**Do:** apply the draft:
- for "bigger", "fill", "use the space", "too empty", use `scaleRole` and larger icons or images first, then padding inside modules, and gaps last;
- after any change meant to use space, the gate runs `fill`, `largestGap` and `hollowPanel` (P1.1, P1.2) and an edit that leaves a new gap over 96 px fails.

Update `FIX_HINTS` for `largestGap` and `fill` to name `scaleRole`.

### P6.3 Faster edits (E2)
**Files:** `schema/src/constants.ts` (`AGENT_MAX_POLISH_ROUNDS` 2 → 1 for edits that only change text or colour; keep 2 for layout changes), `agent/reviewGate.ts`, `models.json` (`chat_agent` effort medium stays; try terra in measurement).

**Do:**
- Skip the vision review when the edit's ops are only colour or text-weight changes and checks report no new error (today's rule) and also when the only change is `scaleRole` by one step with no new error.
- Run the review on terra (P5.1), which needs fewer polish rounds.

**Measure P6:** run the three edit scenarios E-space, E-cutoff, E-restyle plus "make the steps bigger" on R1's final (≈ US$0.20). Done when E-space and E-cutoff pass, and edit p50 ≤ 40 s.

---

## 9. Phase P7: carousel and platform

### P7.1 A real cover (CA1, CA3)
**Files:** `prompts/concepts.md` v4 (page plan rules in the draft), `prompts/design_page.md` → v3 (draft in `vb4/prompts/design_page.md`), `nodes/buildCarousel.ts`, `nodes/design.ts` (`cleanFooterNote` per role).

**Do:**
- The cover carries the hook and the promise, never an item.
- Content pages share one layout family, different from the cover's.
- The closing page has the takeaway or a call to action.
- `footerNote` defaults: cover and content pages "Swipe →" (set by code if the model gives none or gives a non-swipe note); closing page the model's call to action.

### P7.2 Content pages that are not hollow (CA2)
Covered by P1.2 (`hollowPanel`) and the design prompt v4 (scale before spreading). Add a carousel-specific rule in `design_page.md` v3: one item per page gets the space of a hero (big number or big title, a diagram, an icon composition), not a panel.

### P7.3 Platforms that differ (PL1)
**Files:** `workspace/platforms.json`, `packages/schema/src/platforms.ts`, `checks/src/composition.ts` (`wordBudget`), `prompts/vars.ts`.

**Do:**
- Add `minBody` (LinkedIn 28, Instagram 34) and `maxItemsPerPage` (LinkedIn 7, Instagram 4) to each platform.
- `wordBudget` becomes an error on Instagram, a warning on LinkedIn.
- `textSize` uses the platform's `minBody`.
- `{{platformNotes}}` includes these numbers.

**Measure P7:** R10, R11 and R2 (≈ US$0.80 with carousels).

---

## 10. Phase P8: production hardening

### P8.1 Model fallback chain (H1)
**Files:** `workspace/models.json` (a tier may list `models: [...]`), `models/client.ts` (`tierFor`, `call`).

**Do:**
- **When:** on `model_not_found`, a deprecation error, or 3 consecutive 5xx from one model, use the next model in the tier's list for the rest of the run.
- **Recording:** record `substitutedFrom` in the trace, `metrics.json` and the cost report.
- **Lists:** luna and terra only (rule 2), e.g. strong: `["gpt-6-luna", "gpt-6.1-terra"]`.

### P8.2 Latency dashboard (H3)
**Files:** `apps/web/src/layout/` Debug panel, server route `GET /api/projects/:id/runs/:runId/metrics`.

**Do:** show the run's `metrics.json` as a small timeline (node bars per branch) and a cost table in the Debug panel. Add a `scripts/latency-report.ts` that aggregates p50/p90 over the last N runs.

### P8.3 Examples and fixtures in CI (H4)
**Files:** `prompts/examples.test.ts`, `packages/checks` tests.

**Do:** convert each `prompts/examples/*.html` and the diagram fixtures, run the hard checks and composition checks through the real measurer, and fail the build on any error. Rename the timeline example's stretched box to "Body" or rely on P1.1 (content bands) so the example passes for the right reason.

### P8.4 Concurrency and rate limits (H5)
**Files:** `models/client.ts` (a semaphore per provider), `schema/src/constants.ts`.

**Do:**
- Bound parallel model calls per run (default 6) and per server (default 12).
- Bound image calls to 2 in parallel.
- Queue the rest.
- Record queue wait in `metrics.json`.
- Handle 429 with `Retry-After`.

### P8.5 Leftovers from the v3 handover (H6)
- **Hook picker:** `BriefReview.tsx` shows `contentShape`, the items and the three `hookOptions`; the user picks or writes a hook, which goes to concepts as the preferred headline (`validateResume` accepts it).
- **`mustInclude`:** shown as exact terms.
- **`verifyFacts` times:** done in P1.5.
- **Library scenario exclusion:** in scenario runs, exclude library items whose `topicTags` match the scenario's (check `library/src/pick.ts`).

### P8.6 Final acceptance run
Run R1–R12 plus S6, S8, S9, S20, S23 and the edit scenarios on the final configuration (≈ US$1.50 with images), label `v4-final`, blind score. **Done when** every target in §0.1 is met, or the owner accepts the gap in writing in `vb4/RESULTS.md`.

---

## 11. Prompt and skill changes at a glance

| File | Action | Draft |
|---|---|---|
| `prompts/concepts.md` | v4: directions, families, `{{conceptCount}}`, carousel cover rule | `vb4/prompts/concepts.md` |
| `prompts/design.md` | v4: hard rules, avoid-list, freedom from direction, icons, diagrams, images, scale first | `vb4/prompts/design.md` |
| `prompts/revise.md` | new: self-critique with screenshot | `vb4/prompts/revise.md` |
| `prompts/sketch.md` | new: quick layout sketch | `vb4/prompts/sketch.md` |
| `prompts/rank.md` | new: rank sketches, pick three | `vb4/prompts/rank.md` |
| `prompts/image_brief.md` | new: image prompt from a concept | `vb4/prompts/image_brief.md` |
| `prompts/design_review.md` | v3: polish review vs round 0, avoid-list anchors | `vb4/prompts/design_review.md` |
| `prompts/design_page.md` | v3: cover vs content layouts, hero space per item | `vb4/prompts/design_page.md` |
| `prompts/chat_agent.md` | v8: `scaleRole`, scale first, verified space use | `vb4/prompts/chat_agent.md` |
| `prompts/facts.md` | v3: list leads, intros, times | `vb4/prompts/facts.md` |
| `prompts/fix.md` | v2: small edit, refers to direction, no "flex:1" advice | `vb4/prompts/fix.md` |
| `prompts/brief.md`, `restyle.md`, `fallback.md`, `claim_check.md`, `library_import.md` | unchanged | – |
| `skills/social-post-design/SKILL.md` | v2: aligned; the single avoid-list | `vb4/skills/social-post-design/SKILL.md` |
| `skills/design-review/SKILL.md` | v4: anchors with the avoid-list; text suggestions allowed | `vb4/skills/design-review/SKILL.md` |
| `prompts/examples/*.html` | no longer sent by default; kept as CI fixtures | – |

New placeholders, filled in `prompts/vars.ts` / `skills/fill.ts`:

| Placeholder | Used in | Value |
|---|---|---|
| `{{conceptCount}}` | concepts | 6 (single), 4 (carousel cover) |
| `{{families}}` | concepts | `COMPOSITION_FAMILIES` with one-line descriptions |
| `{{themes}}` | concepts | brand theme names with their background colour |
| `{{avoidList}}` | concepts, design (and so sketch, revise, fix, design_page, restyle, fallback, which are appended to it), rank, design_review, chat_agent | the "Avoid" section of social-post-design v2 |
| `{{imageAvailable}}` | concepts | "Image generation is available (at most N per run)." or "No image generation in this run." The design call gets generated asset ids in its user message. |
| `{{imageStyle}}` | image_brief | `brand.json` `imageStyle` |

---

## 12. Schema changes at a glance

| Schema | Change |
|---|---|
| `Concept` (LLM and saved) | add `direction { family, theme, type, wireframe, boldMove, material, imageBrief, avoid }` |
| Sketch output (new) | `{ pages: [{ role, html, layoutPlan }], note }` |
| Rank output (new) | `{ ranking: string[], picks: [{ conceptId, improve }], reasons: string, weakest: string }` |
| Revise output (new) | `{ critique: string[], verdict: 'keep'|'revise', pages: DesignLlm['pages'] }` (pages empty on keep) |
| Review output | add `comparedToFirst: 'better'|'same'|'worse'|null` |
| `BranchStatus` | add `ready_with_issues`, `polishing`; remove `ready_after_fix` (polish is after the pick) |
| Run events | add `sketch_ready`, `rank_done`, `polish_started`, `polish_done` |
| Ops | add `scaleRole` |
| `models.json` | per-node `timeoutMs`, `effort`, `designExamples`; tier `models: []` list; `image` tier |
| `brand.json` | `typeScale.jumbo`, `themes.accent`, `imageStyle` |
| `platforms.json` | `minBody`, `maxItemsPerPage` |
| Constants | `COMPOSITION_FAMILIES`, `MAX_GENERATED_IMAGES`, `CONCEPT_COUNT`, `SKETCH_COUNT`, hollow-panel thresholds, parallelism limits |

---

## 13. The generation flow after v4

1. ingest → brief → facts → approve brief (user, with hook picker) → pick library
2. make_concepts: 6 concepts, each with a direction
3. sketch ×6 in parallel (strong tier, low effort, ≈ 10–20 s) → convert → hard checks
4. rank: one vision call picks 3 different good sketches
5. for each pick, in parallel:
   - make image (only if its direction needs one)
   - design (from the sketch)
   - convert → check → revise once → convert → check
   - one fix round if hard errors remain
   - concept_ready (shown at once)
6. pick concept (user)
7. carousel: build_carousel
8. polish: review (terra) → fix, up to 2 rounds, compared with round 0
9. finalize → claim check → saved

Expected time from "Continue" to first concept ≈ 40–60 s; all three ≈ 60–90 s; polish ≈ 40–70 s while the user looks at the draft.

---

## 14. Risks

| Risk | Mitigation |
|---|---|
| Luna cannot use the freedom well; designs get messy | P2 measures luna vs terra on design; the hard checks and revise keep output unbroken; the `designExamples: other-family` setting is a fallback |
| More parallel calls hit rate limits | P8.4 semaphores; sketches at low effort are short |
| Image generation adds cost and latency | Max 2 per run, only for `image` directions, generated in parallel with other designs; can be disabled with `{{imageAvailable}}` |
| Drafts shown before polish may disappoint | The revise step and the hard-error fix run before showing; the picker marks `ready_with_issues` |
| Stricter checks raise fix rounds and cost | They now run on one concept (after the pick), not three |
| Owner time for blind scoring | Sheet designed for under 20 minutes per batch; score only phases that change the look (P2, P3, P4, final) |
