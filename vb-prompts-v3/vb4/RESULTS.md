# vb4 results

Each phase is measured with the P0 evaluation (`visual-builder/docs/evaluation.md`) and compared with `v3-baseline`.

## v3-baseline (2026-12-20)

**Setup:** R1–R12, live, every tier on gpt-6-luna; v3 prompts at `1d7faef` plus the uncommitted v3 weak-spot fixes. Batch cost US$0.32. The owner scored all 36 concepts blind.

**Files:** `visual-builder/workspace/reports/2026-12-20-v3-baseline/` (`report.md`, `score-report.md`, `sheet.html`, `scores.json`, `key.json`).

| Measure | v3-baseline | v4 target |
|---|---|---|
| Average quality (1–5) | **2.92** | ≥ 4.0 |
| Would post as is | 22% (8 of 36) | – |
| Inputs with a postable concept | 7 of 12 (58%) | ≥ 70% |
| Composition families per run | 2.67 | ≥ 2.5 |
| First concept from Continue, p50 / p90 | 47.1 s / 66.7 s | ≤ 45 s / 75 s |
| All concepts from Continue, p50 / p90 | 78.5 s / 132.5 s | ≤ 75 s / 110 s |
| Cost per run, p50 / p90 | $0.020 / $0.048 | ≤ $0.20 |
| Model timeouts | 0 of 201 calls | 0 |
| Concepts ready on the first draft | 20 of 36 | – |
| Scenarios passing every automatic check | 5 of 12 | – |

### What the scores say

- **No carousel is postable.** R10 and R11 average 2.3, with 0 of 6 postable. The cover is step 1 rather than a hook; content pages use only the top half or tall hollow cards; text is small for Instagram. These are CA1–CA3 and PL1, fixed in P7 and P1.2.
- **The fix loop does not raise quality.** Concepts that went through review and fix (`ready_after_fix`) average 3.00; first-draft passes (`ready`) average 2.90. The reviewer passes what a person marks down: R1, R5, R7 (P5).
- **Families per run already meet the target (2.67).** Each run uses different compositions, but each family is built the same way: dark panels and cards. Distinctness by family label is not enough on its own. P2's avoid-list and the per-concept theme have to change the look, not only the layout.
- **Numbers are never heroes.** R2 "6 hours", R5 "61%" and R7 "38%"/"12,000" are all set small. R5 and R7, the number-led inputs, are the weakest single posts (2.0 and 2.3).
- **The best singles:** each scored 4 and was marked postable:
  - one type-poster: R6 c3, the question set large;
  - plain, well-set lists: R1, R3, R4, R9, R12;
  - one clean comparison: R8 c1.

### Recurring problems in the owner's notes (36 notes)

| Problem | Notes | Plan change |
|---|---|---|
| Hollow or half-empty panels, floating text, empty bands | 20 | P1.1 content bands, P1.2 `hollowPanel`, P2.2 scale before spreading |
| A closing box that repeats the headline or message | 10 | P2.4 `restatesHeadline`, avoid-list (P2.2/P2.5) |
| Text too small (body, Instagram) | 9 | P2.2 scale first, P7.3 `minBody` per platform |
| Generic look (usual dark panels, 01–03 markers) | 6 | P2.2 avoid-list, P2.3 themes per concept |
| Hero number set small | 5 | P1.7 `jumbo` step, P2.1 `hero-number` direction |
| Cramped narrow columns | 4 | P2.2, P2.6 self-critique |
| Items start lower case | 4 | P1.6 item clean-up |

### Automatic check findings worth knowing

- **The claim check fails 7 of 12 scenarios**, but about half of the flags are the checker being too strict:
  - a call to action: "Save for your next 1:1";
  - page markers: "STOP 1 OF 4";
  - a time that is in the input word for word: "Friday at 5pm", which P1.5 fixes.

  Real ones remain: R5 has no source line, and R5 and R7 rephrase the input loosely.
- **R6's `numbersSubsetOf` fail is the criterion's fault:** the list marker "03" was missing from the allowed numbers.
- **No timeouts** (the G2 review run had 3 of 6). The first concept is near target; the slowest 10% for all concepts is 22 s over target, carried by the carousels and R7.

## P1: built 2026-12-20, measured live (`v4-p1`)

All seven items are built and tested, but not committed. tsc is clean, vitest passes 892 of 892 and Playwright 46 of 46. The design decisions are in the ledger (`.superpowers/sdd/PLAN/progress.md`, "Ruling:" lines).

**Replay of the new space checks** on 50 saved designs (`scripts/replay-checks.ts`, no model calls): 36 are flagged.
- fill: 18
- largestGap: 133 errors, 3 warnings
- hollowPanel: 107

This includes the E-space edit (a 266 px run hidden by the stretched Timeline), G1 c1's 161 px runs between stops, and S6's step cards, which are 22–29% covered. Expect more fix rounds in the P1 run, because `design.md` still says to stretch with flex:1 until P2.2.


### v4-p1 live run (2026-12-20, brand "Naplinc"; blind scores pending)

| Measure | v3-baseline | v4-p1 |
|---|---|---|
| Scenarios passing every criterion | 5 of 12 | 4 of 12 |
| Scenarios failing the claim check | 8 | 3 |
| Ready on the first draft | 20 of 36 | 12 of 36 |
| Ended as needs_fix / fallback | 1 / 1 | 12 / 3 |
| Fix calls / fallback calls | 19 / 1 | 53 / 22 |
| First concept p50 / p90 | 47.1 s / 66.7 s | 60.2 s / 144.3 s |
| All concepts p50 / p90 | 78.5 s / 132.5 s | 188.9 s / 219.9 s |
| Cost of the batch | $0.32 | $0.57 (fix steps: $0.27) |
| Model timeouts | 0 | 3, all in claim_check at its 60 s limit, each recovered on retry |

What it says:
- **The new checks catch what the owner's notes named.** The remaining errors are real: R11 c1 p2 ends at y 537, and R6 c2 has a 280 px run hidden by a stretched panel. But the design and fix steps cannot repair them yet. They spread content instead of scaling it, as `design.md` v3 tells them to. Result: about 3× the fix calls, 12 concepts left needs_fix, and a slower and costlier run. The plan expected "more fix rounds at first"; P2.2 (scale before spreading) is the fix.
- **The fallback did not drop content; the criterion misread it.** The two new itemsPresent fails (R3 c2, R4 c3) are fallback concepts, so smart blocks. The scenario criteria read only text parts, not block data, and the blocks hold every item. Fixed after the run: the criteria read block data as the claim check does. Re-evaluated on the saved designs, both pass (3 of 3 and 7 of 7 items). R3 and R4 still fail on other criteria. The same blindness let numbers in blocks escape `numbersSubsetOf`.
- **The claim check got fairer.** Fails went from 8 to 3 (P1.5 and P1.6). Left: a headline flagged as a claim (R4), a quote-like line (R9), and the page marker "02–03 / 04" (R11).
- **The timeouts were not in the steps P1.3 tuned.** claim_check stayed on the 60 s default; a carousel's claim check (R11, 34 texts) is the slowest. Fixed after the run: claim_check now has 90 s (not yet measured live).
- **Prompt cache:** 27 of 36 design calls hit the cache, and 66% of design input tokens were cached (73% in the baseline, which had two examples and longer prompts).
- **"Similar look":** see the blind scores below.

### v4-p1 blind scores (owner, 36 of 36)

| Measure | v3-baseline | v4-p1 | Target |
|---|---|---|---|
| Average quality (1–5) | 2.92 | **3.19** | ≥ 4.0 |
| Would post as is | 22% | **39%** | |
| Inputs with a postable concept | 7 of 12 | **10 of 12** | ≥ 7 of 10 |
| Families per run | 2.67 | 2.42 | ≥ 2.5 |
| Quality 2 / 3 / 4 | – | 8 / 13 / 15 | |

**The checks now agree with the scorer.** Average quality by a concept's final status:

| Status | v3-baseline | v4-p1 |
|---|---|---|
| ready | 2.90 (3 of 20 postable) | **3.75 (9 of 12 postable)** |
| ready_after_fix | 3.00 (5 of 15) | 3.22 (3 of 9) |
| needs_fix | 2.00 (0 of 1) | 2.75 (2 of 12) |
| fallback | – | 2.67 (0 of 3) |

In the baseline, "ready" meant nothing. Now a concept that passes the checks is usually postable, and one that fails them usually is not. The design and fix steps just can't make the failing ones pass yet (P2.2).

From the owner's notes:
- **The jumbo step works:** R2 c2 ("6 hours", "clearly better than the baseline") and R7 c1 ("first real hero number").
- **Carousels are still the weakest:** R11 averages 2.0, R10 2.7. The note on R11 c1 says "the new fill checks do not seem to run on carousel pages", but they did. R11 c1 p2 failed fill (content ends at y 537) and p3 failed largestGap (289 px). All three R11 concepts ended needs_fix, and needs_fix concepts are still shown in the picker. The fix rounds could not repair them.
- **Problems no check sees yet:**
  - wrong grouping or a label that contradicts its row (R4 c3, R1 c2);
  - the intro sentence used as a kicker or takeaway (R1 c1, R3 c1);
  - "faster" overstating a 38% time cut (R7 c1: the claim check passed it);
  - decorative empty circles (R6 c3, R10 c1, R11 c1);
  - gaps of about 90 px, just under the 96 px limit (R7 c3, R12 c3).
- **Families per run fell slightly**, from 2.67 to 2.42; timeline-path, split and stacked-rows dominate. That is P2.1 and P2.3's job.

**P1 verdict:** quality and postable share went up (2.92 → 3.19, 22% → 39%, inputs 7 → 10 of 12). Time and cost went up too (all concepts p50 79 → 189 s, $0.32 → $0.57), because the fix step cannot repair what the checks now find. Next: P2 (creative freedom; P2.2 rewrites the design prompt to scale before spreading).

## P2: built 2026-12-20, measured live (`v4-p2`)

P2 added an art direction per concept (family, brand theme, type, wireframe, bold move, material), the v4 design prompt (`prompts/design.md` v6: hard rules, avoid-list, scale before spreading, no examples), a theme per concept, two soft checks (restatesHeadline, repeatedLabel), one avoid-list in the design skill, and a self-critique step (`revise`) after the first check that takes the place of fix round 1.

### v4-p2 live run (2026-12-20, luna on every step)

| Measure | v4-p1 | v4-p2 |
|---|---|---|
| Cost of the batch | $0.5693 | $0.5504 |
| Scenarios passing every criterion | 4 of 12 | 1 of 12 |
| Concepts ready on the first draft | 12 of 36 | 5 of 36 |
| needs_fix at the end | 12 | 25 |
| Fallback attempts | 3 | 12 |
| Model calls: fix / fallback / revise | 53 / 22 / – | 38 / 51 / 36 |
| First concept p50 / p90 | 60.2 / 144.3 s | 116.7 / 126.4 s |
| All concepts p50 / p90 | 188.9 / 219.9 s | 162.3 / 261.9 s |

- **Concepts:** every run's three concepts passed the new rules on the first call (no repair). Themes were spread evenly (night 12, light 12, accent 12).
- **Self-critique:** the verdict was "revise" on all 36 pages, never "keep". Code kept 29 revisions and discarded 7 that had more errors. Across the 36 concepts, measured errors went from 120 after the first draft to 54 after revise (3.3 → 1.5 per concept).
- The first drafts from the v6 design prompt carry far more errors than P1's (mostly gaps over 96 px, content ending high, hollow panels). With only one fix round left after revise, more concepts end in needs_fix or the fallback.

### v4-p2 blind scores (owner, 36 of 36)

| Measure | v3-baseline | v4-p1 | v4-p2 | Target |
|---|---|---|---|---|
| Average quality (1–5) | 2.92 | 3.19 | **2.81** | ≥ 4.0 |
| Would post as is | 22% | 39% | **25%** | |
| Inputs with a postable concept | 7 of 12 | 10 of 12 | **6 of 12** | ≥ 7 of 10 |
| Families per run (as scored) | 2.67 | 2.42 | **2.33** | ≥ 2.5 |
| Quality 1 / 2 / 3 / 4 | – | 0 / 8 / 13 / 15 | 1 / 14 / 12 / 9 | |

Average quality by final status, revise outcome and theme:

| Status | v4-p1 | v4-p2 |
|---|---|---|
| ready | 3.75 (12) | 3.20 (5) |
| ready_after_fix | 3.22 (9) | 3.25 (4) |
| needs_fix | 2.75 (12) | 2.64 (25) |
| fallback | 2.67 (3) | 3.00 (2) |

- Revision kept: 2.97 (29); revision discarded (the first draft went on): 2.14 (7).
- Theme: light 3.17, night 2.75, accent 2.50 (12 each).
- By scenario, v4-p2 is lower than v4-p1 on 10 of 12 inputs, level on R12 (3.7) and R6 (3.3). The carousels are the worst: R10 2.0 (P1 2.7) and R11 1.7 (P1 2.0).

### Recurring problems in the owner's notes (36 notes)

- **Half-empty layouts:** tall hollow boxes, an empty right column or lower third, small diagrams with 40% of the page empty (R2 c2, R5 c1, R6 c3, R7 c2, R7 c3, R10, R11). The "scale before you spread" rule did not make content bigger; the fixed sizes were removed and the model went smaller.
- **One skeleton across inputs:** "icon rows + side panel + dark banner" was used four times (R5 c3, R8 c1, R8 c3, R9 c3): the family names differ but the layout is the same.
- **Carousel covers cram every item**, then the inner pages repeat them, half empty (R10 c1–c2, R11 c1–c3).
- **Content errors:** items merged or dropped (R4 c3, R8 c1, R8 c3), positive facts drawn with X icons (R7 c2), invented labels or advice banners (R3, R4 c3, R5 c3, R8 c3), the author's main feature left out (R7 c1, R7 c3).
- **What worked:** headlines got stronger ("The queue changed. The hours didn't.", "One line. Three gaps.", "Blameless ≠ actionless"); the light and yellow themes were welcomed; some real ideas (a giant C per item, a commit message drawn as its parts, an empty ROADMAP column).

**P2 verdict:** worse than P1 on quality (3.19 → 2.81) and postable share (39% → 25%); time to the first concept doubled (60 → 117 s). The art direction and themes work (more varied, better headlines), but the v6 design prompt, without fixed sizes or a skeleton, makes emptier and messier pages that the self-critique and one fix round cannot repair. Before P3, the options to weigh are:
- restore P1's sizing and fill rules in design.md and keep the direction;
- keep the critique, but stop counting it as fix round 1;
- try terra on design + revise (≈ US$0.80).

## P3: visual material (built, measured and scored 2026-12-21)

Built on top of P2. Before the batch, P1's sizing, height arithmetic and gap rules were put back in design.md (v8), with P2's direction kept.

- **P3.1 icons:** 32–480 px; synonym map (`workspace/icons/synonyms.json`); three candidates per meaning, no icon used for two meanings on a page when another fits.
- **P3.2 diagrams:** SVG arrow markers; flow, cycle and 2×2 fixtures convert under 0.1% pixel difference with no false check error. Two wrong check results fixed on the way: straight connectors counted as "squashed" (seen in P2's R10 and R11), and words over an SVG shape judged against the page colour. On the 36 saved P2 finals the gap checks give 44 errors (42 before), and the same 13 designs have one.
- **P3.3 generated images:** built; first live pictures on 2026-12-21 (about $0.035 and 11 s each). The owner chose `gpt-image-2.6-flare` on 2026-12-21 (over 2.6 Sunburst and Nano Banana 3); it is on in `workspace/models.json`.

- **Does the post need a picture?** (owner's request) The concepts call decides this first and gives a reason; when the answer is no, code lets no concept use one.

### Batch v4-p3 (12 inputs, 36 concepts, $0.58)

| Measure | v4-p1 | v4-p2 | v4-p3 |
|---|---|---|---|
| Inputs that pass every criterion | 4 of 12 | 1 of 12 | 5 of 12 |
| Ready on the first draft | 12 | 5 | 17 |
| Ready after a fix | 9 | 4 | 6 |
| Fallback / needs_fix (final) | 3 / 12 | 2 / 25 | 1 / 12 |
| Measured errors, first check | 90 | 48 | 14 |
| Measured errors, final | 56 | 55 | 21 |
| Model review average (not the owner's score) | 3.84 | 3.21 | 3.54 |
| First concept, p50 | 60 s | 117 s | 100 s |
| Cost of the batch | $0.57 | $0.55 | $0.58 |

P2 and P3 count first-check errors after the self-critique, P1 without one, so that row compares only P2 with P3. The SVG rule also changed between P2 and P3 (replay: 42 → 44 gap errors on P2's finals, so it does not explain the drop). One run per input.

- 19 of the 21 final errors are in the two carousels (R10, R11): half-empty inner pages. That is phase P7.
- Pictures: 2 of 12 inputs (R6, R11), both concepts needs_fix. R6 was a generic office scene, which the decision should have refused.

### Found in the batch and fixed afterwards (not in the numbers above)

- **The converter dropped the place of every picture, icon and block** (`position`, `left`, `top`, margins). Pictures were drawn at the page's corner: over the headline in R11, off-centre in R6. The round trip could not see it, because its baseline used the same code. Rebuilt from the saved HTML, all 4 picture pages are now placed as the model asked.
- **Words hidden by or unreadable on a picture** are now an error, read from the pixels of the letters. It finds the bad R11 cover and passes R6 and the 4 rebuilt pages.
- The smart-block fallback no longer keeps a picture behind it (R11's final cover).
- Icon names a block invents (`tabler:layers` in R10) are replaced by the best real icon.
- concepts.md v6: stories about meetings, teams or incidents get no picture. image_brief.md v2 keeps the headline's area plain. design.md v9 says how a picture spans the page.

### Live recheck of the picture fixes (R6 and R11, 2026-12-21, $0.16)

- R6: the agent said no picture; 3 of 3 ready on the final check, 0 errors, all criteria pass (reviews 4.0, 3.83, 3.83).
- R11: one picture, placed where the model put it (beside the text, under the headline), no words covered. The words-on-picture check stayed quiet, rightly. It has caught a bad page only on saved or rebuilt designs, not in a live run.
- R11 still fails: 13 errors, all three concepts needs_fix. The cover is good; the inner pages are half empty (P7). The drawn stretch is not one of the four in the text.

### Owner's blind scores, v4-p3 (36 of 36)

| Measure | v4-p1 | v4-p2 | v4-p3 | Target |
|---|---|---|---|---|
| Average quality | 3.19 | 2.81 | 3.03 | 4.0 |
| Postable as is | 39% | 25% | 44% | |
| Inputs with a postable concept | 10 of 12 | 6 of 12 | 8 of 12 | 7 of 10 |
| Families per run | 2.42 | | 2.58 | 2.5 |
| Single posts, average quality | 3.37 | 3.00 | 3.17 | |
| Carousels (R10, R11), postable | 1 of 6 | 0 of 6 | 0 of 6 | |

By status: ready 3.35 (17), ready_after_fix 3.00 (6), needs_fix 2.67 (12), fallback 2.00 (1). Carousels average 2.33.

What the notes say:
- **Carousels:** covers that give every item away, inner pages two-thirds empty, pages that repeat the cover (R10, R11). Phase P7.
- **The meaning is wrong or missing, on pages that pass every check:** a number without its direction ("38% · Average pipeline time" for 38% shorter, R7 c1 and c2), the news or the punchline left out (R7 c1, R9 c1), an order that reverses the story (R6 c3), a claim the input does not make (R7 c3), a number without its subject (R2 c3, R5 c1). No phase before P5 looks for this.
- **Drawings that mean nothing:** a brush curve, growing circles, one fork for two stretches (R2 c2, R3 c1, R11 c2).
- **What worked:** the headlines, R12 (4.0, all postable), R1 and R9 (3.7).

**P3 verdict:** better than P2 on every quality measure; the best postable share so far; average quality still below P1 and well below the target.

## P7: carousel and platform (built 2026-12-21, before P4, not measured)

Causes found in the saved carousels (v4-p2, v4-p3, recheck):
- Inner pages could not grow: the role check compared their text sizes with the cover's (29 errors such as "44px; other body texts are 34px").
- The covers that list every item were mostly drawn by the smart-block fallback, which needs items to show.
- design.md told every page, the cover included, to show every item; the fix and self-critique calls had no carousel rules.

Built:
- `prompts/carousel.md`, in every carousel call; design_page v4, design v10, concepts v7 (no item on the cover, a page per item, a closing page only when there is room), brief v+1 (pages = items + 2 unless the user chose).
- Check `coverItems`: two or more items on the cover is an error. On 21 saved carousel covers it flags 8, all of them covers that list the items.
- Role sizes compared among content pages only. A second fix round instead of the block fallback. "Swipe →" written by code; no drawn page numbers (a change from the plan, which wanted "2/6" on each page: drawn numbers caused gap errors, and the platforms show the count).
- Platforms: smallest body text (LinkedIn 28, Instagram 34), items a page (7, 4), word budget an error on Instagram.

**To measure:** R10, R11 and R2.
