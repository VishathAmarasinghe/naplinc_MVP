# Visual builder: agent quality review

Dec 20, 2026 · @Vishath Amarasinghe

## Verdict

The agent now reliably makes clean, on-brand, error-free posts, but they are competent templates rather than designs: about 6 out of 10. The v3 changes fixed what was broken (empty pages, overflow, missing items); what holds quality back now is sameness, hollow panels, a lenient reviewer and checks that a stretched box can fool.

The engineering is strong: the graph, the fix loop, the measured checks, the grounding and the traces are better than most production agents. A full three-concept run costs about US$0.02–0.03 and takes 2.5–3.5 minutes. The gap to real design quality is now mostly in four places: what the checks measure, how strictly the review judges, how the design prompt fills space, and what the test set asks for.

| Area | Rating | In one line |
| --- | --- | --- |
| Pipeline engineering (graph, rounds, traces, costs) | Strong | Resumable, parallel, every round saved, cents per run |
| Grounding and claim check | Good | No invented facts seen; a few misses and false flags |
| Layout correctness | Good | No broken layouts in final designs; fill errors gone |
| Visual quality | Fair | Clean but samey; hollow panels; filler boxes |
| Concept variety | Fair | Archetypes differ on paper, look alike on the page |
| Visual review | Weak | Scores cluster at 4; passes pages with known P1 problems |
| Chat edits | Weak | Spreads instead of scaling; one edit made the page worse |
| Test set | Weak | 5 of 7 scenarios are the same three-word idea |
| Speed | Fair | Design calls hit the 60 s timeout; edits take 1–2.5 min |

## What was tested

The review covers `main` at commit `1d7faef` (phases 1–3 of the v3 changes) and the running app at 127.0.0.1:5173. New live runs cost about US$0.06 in total.

1. **Code read:** the generation graph and branch loop, design and fix prompt assembly, model client, composition checks, visual review and pass rule, review gate, chat agent, prompts, skills, `models.json` and the handover notes.
2. **Saved runs, no cost:** 15 concepts from the latest saved scenario runs (S1, S6, S8, S20, S23), with every round’s checks, review scores, findings and renders.
3. **Generation G1 (LinkedIn, single):** realistic notes, “3 lessons from splitting our monolith into microservices”, with two numbers and a personal angle. US$0.027, 2.3 min, two concepts needed one fix round.
4. **Generation G2 (Instagram, single):** “We cut code review wait time from 2 days to 6 hours” plus three changes. US$0.016, 3.6 min, three of six design calls timed out.
5. **Chat edits on G1:** “too much empty space between the three steps, use it better” (US$0.013, about 2.5 min) and “make the three steps bigger so they fill the space” (US$0.006, about 1 min).

The two test projects stay in the workspace as “Review G1” and “Review G2”. Nothing in the repository was changed.

## What the designs look like now

Every final design below passed all checks and the review. They are tidy and readable, and almost all share one layout: headline top left, stacked dark panels, then a box at the bottom that restates the headline.

### Realistic input, LinkedIn (G1)

The best output of the review. Grounded headlines, all three lessons present, sensible reorganisation (concept 1 puts the lessons in the order you would do them). Weak spots: the timeline rows are spread 90 px apart rather than enlarged, concept 2 has a tall card whose middle is empty with “4 months” stranded at its foot, and concept 3’s cards are empty in their lower half.

&#91;image: G1: three concepts for the microservices lessons, LinkedIn\]

### Numbers, Instagram (G2)

The input had a strong number (2 days to 6 hours), and concept 3 made it the headline, but at 96 px: the type scale stops at 120 px, so a hero number cannot be big. The Instagram notes (fewer words, bigger type) barely changed the result: body text is 28 px and the word count matches the LinkedIn posts. List items appear word for word, lower-case first letters included (“one required reviewer instead of two”).

&#91;image: G2: three concepts for the review wait time, Instagram\]

### The saved scenario runs (S1, S8, S20, S23)

The inputs are “Don’t reuse passwords” and “Ship small daily”. With three words to work with, the agent fills panels with placeholder interface: “ACCOUNT ••••” six times, “Password” three times, “BOUNDARY” three times. 9 of the 12 end with a box that repeats the headline (“Don’t reuse passwords.” under “One password. One account.”).

&#91;image: Saved scenario runs: final concepts of S1, S23, S8 and S20\]

### The six-page carousel (S6)

All checks pass, yet every page is one tall panel with two lines in its middle. The cover is step 1, not a hook. Each page prints the input’s “Step 1: …” text beside a “01” that already numbers it.

&#91;image: S6 carousel: the cover and the six page thumbnails\]

## Findings, most important first

### 1. The space checks measure boxes, not content, so a stretched box hides any gap

**Seen:** after the edit “use the empty space between the steps”, the agent pushed the three steps to the top. That left a band of about 200 px and a timeline line hanging under step 3, and the panel still said “All checks pass”. The S6 carousel passes with one tall, mostly empty panel per page.

**Why:** `topLevelGroups` in `packages/checks/src/composition.ts` measures the page’s top-level parts and opens only a part named “Body”. A list inside a `flex:1` box named anything else (“Timeline”, “Cards”) fills the page as a box, so `fill` and `largestGap` pass whatever sits inside it. The v3 timeline example names that box “Timeline”, so a model that follows the example defeats the check: my mistake in v3.

**Fix:**

- Measure gaps and fill on what is drawn: text boxes, icons, images and filled shapes, merged per row. Ignore container boxes and drop the dependency on the name “Body”.
- Add a `hollowPanel` check: inside any part with a background, the content occupies at least 55% of its height, and no empty run inside it is taller than 120 px. Error on generation, warning on edits.
- Rename the box in `list-timeline.html` to “Body” until the content-based check lands.

Left: G1 concept 1 as saved. Middle: after “use the empty space between the steps” (a 200 px band, a line hanging under step 3, all checks pass). Right: after “make the steps bigger” (gaps back, text the same size, review passed).

&#91;image: G1 before and after the two chat edits\]

### 2. Pages are filled by stretching, not by scaling

**Seen:** G1’s timeline plan reads “three 152 px rows spaced evenly over 636 px”, which leaves 90 px gaps. G1 concept 2 and 3 and the S6 carousel fill the page with tall cards around two lines of text. Nine of twelve saved designs add a bottom box that restates the headline, which is filler.

**Why:** `design.md` (v3) tells the Body to spread with `justify-content:space-between` or `flex:1` and asks for content “at the top and bottom of the card”. Scaling up is only the fallback (“if the content is short, scale it up”), and spreading is always the cheaper move for the model.

**Fix (prompt, `design.md`):**

- Make scaling the first move, with numbers: the gap between repeated items is at most 64 px, or half an item’s height, whichever is larger. When space is left, go up a type step, enlarge badges and padding, and add the how-to line, in that order, before any spreading.
- A panel holds content over at least 55% of its height; shrink the panel or enlarge its content.
- No box that restates the headline or core message. A closing line is allowed only when it says something the page does not already say.

### 3. The visual review passes almost everything

**Seen:** review scores cluster at 4 (median 4, few 3s, almost no 2s). A saved S1 draft with margin, overlap and five contrast errors scored 5, 5, 4, 4, 4, 4. G1 concept 2 passed while its own finding said “the later card has a large empty middle” (P1), and G1 concept 1 passed with “the large gaps between timeline entries make the sequence feel stretched”.

**Why:** the reviewer runs on `gpt-6-luna` at low effort, gives absolute scores without anything to compare against, and P1 findings never fail a review (`reviewPasses`). In practice the measured checks are the only gate.

**Fix:**

- Move `visual_review` and `design_review` to `gpt-6.1-terra` (luna and terra only, per the owner’s rule) at medium effort. It is the cheapest place to spend: three or five review calls per run.
- On generation, fail a review that has an open P1 the designer can fix, in rounds 0 and 1. Pass it in the last round so the loop still ends.
- Calibrate scoring by comparison: send the three concepts’ screenshots in one call, ask for a ranking and the weakest concept’s two biggest problems, then fix that one. Rankings are far more reliable than absolute 1–5 scores.

### 4. Every design looks like the same template

**Seen:** across 18 final designs, archetypes differ by name (timeline, split, map, grid, big statement) but share one look: headline top left, stacked dark panels with small uppercase labels, a summary box at the bottom. Hero numbers top out at 96 px.

**Why:**

- All four examples are dark panel layouts. The design prompt sends two of them every call, and models copy examples closely.
- The type scale ends at 120 px, so `big-number` and `big-statement` cannot really be big.
- Thin inputs push the model to fill space with panels.

**Fix:**

- Add the missing `big-number` and `map` examples, plus one type-only poster with no panels.
- Send one example, the archetype match, instead of two, and keep each example’s “why it works” note.
- Add a `jumbo` step (180–220 px) to `brand.json` for one number or one short statement per page.
- In `concepts.md`, require at least one of the three concepts to use no panels at all.

### 5. The chat agent spreads instead of scaling, and passes its own regressions

**Seen:** asked to use the empty space, the agent moved the steps up and left a 200 px gap (15 operations, 2 polish rounds, one issue still open). Asked to make the steps bigger, it enlarged the number circles and set a 96 px gap, leaving the text the same size, which brought back the original sparse layout. The review passed it.

**Why:** changing a text size means changing every text of that role on the page (`roleConsistency`), which takes many operations for a cheap model, so it reaches for gaps. The gap check (finding 1) does not see the result.

**Fix:**

- Add an op `scaleRole {role, steps}` that moves every text of a role up or down the type scale in one call and re-measures.
- Tell the agent: for “bigger”, “fill” or “use the space”, use `scaleRole` first and gaps last.
- Finding 1’s content-based check stops a gap-only answer from passing.

### 6. The test set does not measure quality

**Seen:** five of seven scenarios use the input “Don’t reuse passwords”, and one uses “Ship small daily”. The UI only starts a generation for more than three words, so S1 cannot even be typed into the app as is.

**Why it matters:** three words give the agent nothing to design with, so every concept is filler, and pass rates say little about how posts made from real notes will look.

**Fix:** a set of 10–12 realistic inputs, such as G1 and G2 here: lessons from experience, a list of 3 and of 7 tips, one strong number, an opinion, a news link, a 5-page carousel from notes, and the edit scenarios. Then score them blind against a fixed rubric.

### 7. Grounding misses one kind of line, and the claim check pays for it

**Seen:**

- G1’s facts kept the support sentence of lesson 1 but not the lesson itself (“Start with the seams, not the services”), and dropped the intro line. The claim check then flagged “From last year’s monolith-to-microservices migration” as unsupported, though it is in the input.
- Items reach the page word for word, so a carousel prints “Step 1: Pick a manager…” beside “01”, and G2 starts lines with lower-case letters.

**Fix:**

- In `facts.md`: every list item’s lead sentence is a fact, and so is the intro sentence that frames the list.
- In `design.md`: drop numbering prefixes such as “Step 1:” when the design numbers the items, and capitalise the first letter of an item. Both are wording, not facts, so the claim check stays valid.

### 8. The carousel cover is not a cover

**Seen:** in S6 the cover shows step 1 with the same layout as every content page. Its footer says “Save the sequence”, while the next pages say “Swipe →”.

**Fix:**

- In `concepts.md`, the page plan’s cover carries the hook and the promise (“6 steps to a team password manager”), never an item.
- In `design_page.md`, the cover has its own layout and the content pages share another.
- `footerNote` on the cover is a swipe cue.

### 9. Design calls time out

**Seen:** in G2, three of six design calls hit the 60 s timeout and were retried. That run took 3.6 minutes against 2.3 for G1, and the handover notes the same.

**Why:** the design system prompt is 27,600 characters (two examples are 11,000 of them), and the output is long HTML at medium reasoning effort.

**Fix:**

- Raise `MODEL_TIMEOUT_MS` for `design`, `fix` and `fallback` to about 150 s, and keep 60 s elsewhere.
- Send one example instead of two.
- Order the system prompt with the unchanging parts first (rules, allow-list, brand kit), so the three parallel branches hit the prompt cache.

### 10. The skills disagree with the v3 prompts

`skills/social-post-design/SKILL.md` (v1, from 18 December) is sent with the design prompt, but it says to leave out “a coloured word in the title just for decoration”. The design prompt and its examples highlight headline words in the accent colour. The skill also says “a full page reads as cramped”, while the prompt asks to fill the page.

The reviewer marked G1 concept 1 down (P1) for shortening the concept’s headline, which `design.md` explicitly allows. And `design-review/SKILL.md` forbids suggesting any text change, even though the fix step may shorten framing words.

**Fix:** a v2 of both skills aligned with the v3 prompts: one accent phrase allowed, fill by scaling, headline improvements allowed, framing wording may be suggested.

### 11. The platform hardly changes the output

The Instagram run matched the LinkedIn runs in word count and type size. `maxWords` (45) is only a warning.

**Fix:** give each platform in `platforms.json` its own minimum body size (Instagram 34 px) and maximum item count, and make the word budget an error for Instagram.

### 12. Every post says “Your brand”

`workspace/brand.json` still has the placeholder name. It shows on every post, and the reviewer counts it as unfinished. Set a real name and handle before scoring.

## What works and should stay

- **Layout planning works.** Every design call wrote a `layoutPlan` with real height arithmetic (“Header y64–394 (330px) … Timeline y426–1062 (636px)”). Overflow and missing items are rare on first drafts.
- **The fix loop earns its cost.** In G1 two of three concepts failed round 0 on role consistency and passed after one fix. The saved runs show the same: first drafts with errors, finals without.
- **Grounding holds.** No invented number or claim appeared in any of the 18 finals; facts carry exact quotes; the claim check reads every text before export.
- **The footer is safe.** It is drawn by code, edits to it are refused, and it is in every screenshot.
- **The run records are excellent.** Every round’s HTML, checks, review and render are saved, and every model call is in the trace with tokens, cost and time. This review was possible without touching the code.
- **Cost is not a constraint.** US$0.016–0.027 per three-concept run and under US$0.015 per edit on luna, so moving the reviewer to terra or adding a ranking call is affordable.

## Recommended next steps

Build the realistic test set first, so every later change is measured on posts that look like real use. Then fix what the checks and the review can see, and only then tune the look.

| Order | Change | Findings | Where |
| --- | --- | --- | --- |
| 1 | Realistic scenario set (10–12 inputs) with blind scoring; real brand name | 6, 12 | `workspace/scenarios/`, `brand.json` |
| 2 | Content-based fill and gap checks; `hollowPanel` check; rename the timeline example’s box | 1 | `packages/checks/src/composition.ts`, `prompts/examples/` |
| 3 | Reviewer on terra at medium effort; open P1 fails rounds 0–1; three-concept ranking | 3 | `models.json`, `review/designReview.ts`, `graph/branch.ts` |
| 4 | Scale-first rules and no restating box in `design.md`; skills v2 aligned | 2, 10 | `prompts/design.md`, `skills/` |
| 5 | `scaleRole` op and a scale-first rule for the chat agent | 5 | `packages/ops`, `prompts/chat_agent.md` |
| 6 | One example per call; `big-number`, `map` and type-only examples; `jumbo` type step; one concept without panels | 4 | `prompts/examples/`, `brand.json`, `concepts.md` |
| 7 | Timeouts per node; prompt order for caching | 9 | `schema/src/constants.ts`, `nodes/design.ts` |
| 8 | Facts for list leads and intros; item clean-up; carousel cover; platform minimums | 7, 8, 11 | `facts.md`, `design.md`, `concepts.md`, `platforms.json` |

Rerun the set after steps 3, 5 and 8 and compare against the scores from step 1. The phase 4 work already planned in the handover (hook picker, `big-number` and `map` examples, examples in CI, new scenarios) fits into steps 1, 6 and 8.

## Appendix: runs and data

Scores are hierarchy, focus, balance, typography, spacing, polish. P = review passed, F = failed.

| Run | Concept | Archetype / strategy | Round 0 errors | Review per round |
| --- | --- | --- | --- | --- |
| G1 | c1 | timeline / sequence | none | P 544444 |
| G1 | c2 | split / contrast | roleConsistency ×2 | F 444434, P 454344 |
| G1 | c3 | grid / grouping | roleConsistency | F 444334, P 444443 |
| G2 | c1 | map / mapping | none | P 444443 |
| G2 | c2 | split / grouping | none | P 444344 |
| G2 | c3 | big-statement / contrast | none | P 444443 |
| S1 (05:12) | c1 | split / contrast | none | F 443333, P 454444 |
| S1 (05:12) | c2 | map / metaphor | none | P 445444 |
| S1 (05:12) | c3 | timeline / story | none | P 454344 |
| S8 (04:48) | c2 | big-statement / metaphor | overlap ×3, squashed | F 443434, F 444234, P 454444 |
| S1 (04:46) | c1 | split / contrast | margin, overlap, contrast ×5 | F 554444, P 555454 |

| Run | Model calls | Cost (US$) | Time | Notes |
| --- | --- | --- | --- | --- |
| G1 generation | 15 | 0.0265 | 2.3 min | design 31 s max, fix 36 s max |
| G1 save + claim check | 1 | 0.0006 | seconds | one false flag (finding 7) |
| G1 edit: use the space | agent + 2 reviews | 0.0133 | about 2.5 min | 2 polish rounds, 1 issue left open |
| G1 edit: make steps bigger | agent + review | 0.0057 | about 1 min | spacing only; review passed |
| G2 generation | 13 | 0.0161 | 3.6 min | 3 of 6 design calls timed out at 60 s |

Design system prompt: 27,632 characters (rules, two examples, allow-list, brand kit, design skill); user message about 2,700.
