# System changes for the v3 prompts

*Visual builder, branch `vb/05-generation-graph` at `0f14663`. Written 2026-12-19 to go with `prompts/` v3 and `prompts/examples/`.*

The v3 prompts change what the models are asked for. This file lists every code change they depend on, plus the pipeline changes from the review: polish before the user sees a draft, measure fill and balance, show the footer, check framing words. Paths are under `visual-builder/`.

## 0. Order of work

| Phase | Changes | Why first |
|---|---|---|
| 1 | §1 placeholders, §2 schemas, §3 design node assembly, §5 footer | The new prompts cannot run without them |
| 2 | §4 checks, §6 branch with review and fix | This is where most of the quality comes from |
| 3 | §7 claim check, §8 concepts check, §9 review gate, §10 chat agent | Guardrails for framing words; fixes for bugs 4 and 5 |
| 4 | §11 models, §12 platform, §13 library and examples, §14 tests | Measure, then tune |

**Measure each phase separately.** Run the scenario set after phase 1 with the current model, again after phase 2, and only then change models (§11). Otherwise you won't know which change helped.

## 1. Prompt files and placeholders

New files: `prompts/fix.md`, `prompts/fallback.md`, `prompts/claim_check.md`, `prompts/examples/*.html`. Changed: every other prompt (version headers give the change).

`fix.md`, `fallback.md`, `design_page.md` and `restyle.md` are "This task" sections appended to `design.md`, as today.

| Placeholder | Used in | Filled with |
|---|---|---|
| `{{platform}}` | brief, facts, concepts, design | Display name from the run input: "LinkedIn", "Instagram" (§12) |
| `{{platformNotes}}` | design | `platforms.json[platform].designNotes` (§12) |
| `{{typeScale}}`, `{{minBody}}`, `{{voice}}` | design, chat_agent | From `brand.json`, as today. Type step names must be the same as in `design.md`'s type table: caption, body, lead, h3, h2, h1, display, hero. Rename in the prompt if your keys differ |
| `{{blockSection}}` | design | The block catalogue, **only** when the concept's `approach` is `block` or its `visual` names a block. Otherwise one line: "This concept uses no smart block." |
| `{{blockLimits}}` | concepts | One line per block, generated from the block schemas: name, what it shows, max items, max characters per field. For example `timeline: 3–6 steps; step title ≤ 28 chars; step text ≤ 60 chars` |
| `{{examples}}` | design | 2 files from `prompts/examples/`: the one whose `archetype` matches the concept, plus one other. Each wrapped in `<untrusted_source kind="example">` (§13) |
| `{{designSkill}}` | design (new), chat_agent, design_review | `skills/social-post-design/SKILL.md`, now also in the design step |
| `{{reviewSkill}}` | design_review | `skills/design-review/SKILL.md` (update its anchors, §9) |
| `{{context}}` | design_review | Mode, brief, concept and request (§9) |
| `{{round}}`, `{{maxRounds}}` | fix | Current fix round, `MAX_FIX_ROUNDS` |
| `{{skillList}}` | chat_agent | As today |

Add a test that fails when a prompt still holds an unfilled `{{…}}` after assembly.

## 2. Schemas (`packages/schema`)

### Brief v2
Add: `platform`, `contentShape` (enum: list, steps, single-number, comparison, opinion, story, news, framework, other), `items: string[] | null`, `hookOptions: {text: string ≤ 60 chars, basis: string}[3]`.
Change `strategyHints` to the enum `sequence | grouping | ranking | mapping | data | contrast | example | story | metaphor`.
`mustInclude` keeps its shape. Its meaning changes to exact numbers and terms, not whole phrases. `approve_brief` shows it as such (§12).

### Concept v3
Add: `archetype` (enum: timeline, grid, stacked-list, split, big-statement, big-number, map, chart, photo-led), `headline` (≤ 10 words, ≤ 70 chars), `structure: {zone: string, share: number, holds: string}[]` (shares sum to 0.9–1.1), `itemTreatment: string | null`.
Extend the `strategy` enum as for `strategyHints`.

### Design output v3 (design, design_page, restyle, fix, fallback)
Per page, add `layoutPlan: string` (≤ 1,200 chars) and `footerNote: string | null` (≤ 5 words, ≤ 32 chars).
Fix adds `changes: string[]` and `notFixed: {id, reason}[]`.
Store `layoutPlan` in the concept folder and the trace. It isn't part of the design JSON.

### Design JSON
- Add `footerNote` to each page.
- `data-role` becomes the `role` field on every text node, single posts included. Values: `headline | title | body | label`. `headline` is new; today's carousel check uses title, body and label.
- The footer is not a node the model writes. The renderer draws it from the brand kit, the facts' sources and `footerNote` (§5).

### Check item
Every item must carry `nodeId`, `nodeName`, `pageId`, `check`, `severity`, `message`, `measured` (px or ratio). Most already do. Make `nodeId` required: the chat agent and the fix step target parts by id (§10).

### Claim check result (new)
`{texts: {partId, verdict: supported|framing|overstated|unsupported, reason, suggestion?}[], missingItems: string[], mustIncludeMissing: string[]}`

### Sanitiser allowlist
The examples use these properties. Confirm each is allowed, or the examples break on conversion:
- **Layout:** `display:flex|grid`, `flex`, `flex-direction`, `align-items`, `align-self`, `justify-content`, `gap`, `grid-template-columns`, `grid-template-rows`, `min-height`, `position:absolute|relative`, `top`, `bottom`, `left`, `right`.
- **Text:** `letter-spacing`, `text-transform`, `text-decoration`.
- **Effects:** `opacity`.
- **Attributes:** `data-role`, `data-fact`, `data-mark`, `data-icon`.

Add `text-wrap: balance` if it isn't there. It's the cheapest fix for single words alone on a line.

## 3. Design node assembly (`packages/agent/src/nodes/design.ts`)

System prompt, in this order:
1. `design.md` with placeholders filled (craft rules first).
2. The **short** allowlist: tag list and CSS property list, one line each, no prose. The sanitiser enforces the details. Today the allowlist plus the catalogue take about 9,000 of the ~12,000 characters and bury the craft rules.
3. `{{blockSection}}`, only when needed (§1).
4. Brand kit: tokens of the run's theme with their on-colour pairs, fonts, type scale, spacing unit, margins, radius.
5. The "This task" section for design_page, restyle, fix or fallback.

User message: the brief (all fields), approved facts in `<untrusted_source>`, the chosen concept (all v3 fields), reference descriptions and screenshots when there is a library, and for fix the current HTML, `layoutPlan`, screenshot, check report and review findings.

**Reasoning effort:** `design`, `fix` and `concepts` need the layout arithmetic. Use `medium` at least on the strong model, or `high` if it stays fast enough (§11).

## 4. Checks (`packages/agent/src/nodes/check.ts`)

The usable area is x 64–1016, y 64–1206. The footer zone is y 1206–1286. Put all thresholds in `packages/schema/src/constants.ts`.

| Check | Rule | Severity |
|---|---|---|
| `groupMargin` | Every named element (not only text) stays inside the usable area. Decoration with `role: decoration` may bleed to the canvas edge | error |
| `groupOverlap` | Top-level groups don't overlap each other or the footer zone | error |
| `fill` | The lowest top-level group ends at y ≥ 1206 − `FILL_MAX_GAP` (96) | error on generation, warning on edits |
| `largestGap` | Largest vertical gap between consecutive top-level groups ≤ 96 px. Exception: archetype `big-statement`, where the space above and below the statement may differ by at most 25% | error |
| `roleConsistency` | Within a page, and across a carousel, every text with the same `role` has the same font size and weight | error |
| `typeRatio` | Headline size ≥ 2.5 × the largest body size | warning |
| `widow` | A headline, title or body text whose last line holds a single word | warning |
| `wordBudget` | Headline ≤ 10 words. Words per page ≤ `platforms.json[platform].maxWords` | warning |
| `mustInclude` | Every `mustInclude` term appears exactly in the page text | error |
| `footerClear` | No element is drawn inside the footer zone | error |

Measuring a widow: for each text element, walk its text nodes with a `Range` per word, group the word rectangles by `top`, and flag when the last line holds one word.

Top-level groups are the Page's children and the Body's children. For timeline and grid archetypes, measure the Body's items too, so a list that stops halfway down is caught even inside a `flex:1` Body.

Keep the existing checks: cut off, overflow, text overlap, minimum size, contrast on rendered pixels, block data, round trip.

## 5. Footer (`packages/renderer`, `nodes/convert.ts`, `agent/runAgent.ts`)

- **Draw it everywhere.** The footer goes in every render: canvas, previews, the screenshots the reviewer and chat agent see, and export. Today the model and the reviewer judge balance without it.
- **What it shows:** brand on the left. On the right, the page's `footerNote` if set, otherwise the source label when the page states facts. On a single post that has both, put the source line above the footer row, inside the footer zone.
- **Outline:** list it as a locked part "Footer (code)" so the chat agent never sees that area as empty (bug 4).
- **`apply_edit`:** reject any operation whose target is the footer, or whose result puts an element inside the footer zone. Return the error text "footer is managed by code; set footerNote instead". Add `set` on a page's `footerNote`.

## 6. Generation branch: review and fix before the user sees it (`graph/branch.ts`)

Today: `design → convert → check`, and failures show as `needs_fix`. New branch, one per concept, still in parallel:

```mermaid
flowchart LR
  D[design] --> C[convert] --> K[check] --> R[visual_review]
  R -->|passes| OK[ready]
  R -->|fails, round < 2| F[fix] --> C
  R -->|fails after 2 rounds| FB[fallback] --> C2[convert] --> K2[check] --> R2[visual_review]
  R2 -->|passes| OK
  R2 -->|fails| NF[needs_fix]
```

- `visual_review` is `design_review.md` with `{{context}}` set to mode generation, plus the brief's core message, the concept (idea, archetype, headline) and the measured check items. Pass rule: §9.
- `fix` uses `design.md` + `fix.md`. It gets the measured check items, the review findings, the screenshot and the previous `layoutPlan`. `MAX_FIX_ROUNDS = 2`.
- `fallback` uses `design.md` + `fallback.md` with the concept forced to `approach: block`.
- Concept status shown to the user: `ready`, `ready_after_fix`, `fallback` or `needs_fix`, with the round count. Keep every round's HTML, screenshot, report and findings in `concepts/cN/rounds/R/`.
- **Stream events:** add `review_done` and `fix_started` (with round number), so the chat shows "Reviewing concept 2… fixing round 1".
- **Cost:** a branch is at most 1 design + 2 fixes + 1 fallback + 4 reviews. At your measured prices that's cents. The per-run cap still applies: when it's reached, stop fixing and show the best round so far.
- **Same rules for carousels:** `build_carousel` gets the same review-and-fix loop per page, plus the cross-page `roleConsistency` check after all pages.

## 7. Claim check (new node, `nodes/claimCheck.ts`)

Framing words are now allowed, so code must review them.
- **When:** after `finalize` and before any export, and again after every chat edit that changed text.
- **Prompt:** `claim_check.md` on the cheap tier. Input is every text node (id, name, text, `role`, fact ids), the approved facts with quotes, `items` and `mustInclude`.
- **Export gate:** `overstated` or `unsupported` texts block export until the user edits them or accepts each one. Show framing texts in the export dialog as "words written by the agent", so they're seen.
- **Code first:** before the model call, any number in a text without a fact link → `unsupported`. Any number in a linked text that's missing from its fact's quote → `overstated`.

## 8. Concepts check (`nodes/conceptsDiffer.ts`)

- **Hard rules:** three different `strategy` values and three different `archetype` values. `structure` shares sum to 0.9–1.1. `headline` ≤ 10 words. Every brief item is accounted for (concept `pages` cover all items on carousels).
- **Similarity:** keep the embedding check as a second guard, but on `idea + headline` rather than `idea + visual`.
- **"Three more":** pass the earlier concepts' archetypes and strategies, and require at least two new archetypes.
- **Block limits:** if `approach` is `block`, validate the planned items against the block schema's limits now, not after design. One repair call names the limit.

## 9. Review gate (`agent/reviewGate.ts`, `review/designReview.ts`)

- **Runs on generation too** (§6). Same prompt, different `{{context}}`.
- **New pass rule (`reviewPasses`):**
  - every score ≥ 3 and average ≥ 3.5;
  - no P0 finding without `needsUser`;
  - no measured `error` check item **of any age** that the screenshot shows;
  - on an edit that targeted a check item, that item's id is gone from a fresh `check_layout`.

  The old rule ("no new layout error") is what let the visible cut-off pass (bug 5).
- **`{{context}}`**, generation: `Mode: generation. Core message: … Concept: idea …, archetype …, headline … Measured problems: …`. Edit: `Mode: edit. The user asked: "…". Problems the request is about: [ids]. Measured problems now: …`.
- **Skill anchors** (`skills/design-review/SKILL.md`), add to the existing anchors:
  - **balance:** 2 = "an empty band over 15% of the page or content stops early".
  - **polish:** 2 = "looks like a template or uses drawn clip-art".
  - **focus:** 2 = "the page could belong to any topic".
- **Model:** vision on the strong tier, effort low to medium. A weak reviewer is the most expensive saving in the system (§11).

## 10. Chat agent (`agent/runAgent.ts`)

- **Ids in check items:** check and review items reach the agent with `nodeId`. `check_layout` results list problems as `id · name · problem · measured`.
- **Verifying fixes:** when the user's request names a problem, or the user clicks "fix" on a warning, store the problem's check id. The gate confirms it's gone (§9). The prompt now asks the agent to confirm too.
- **Footer:** reject footer operations; add the `footerNote` operation (§5).
- **Role consistency:** `apply_edit` reports a `roleConsistency` warning when a change leaves one text of a role at a different size, so the agent fixes the rest in the same step.
- **Effort and steps:** reasoning medium for the agent (it picked the wrong part at low). Keep 8 steps. Polish rounds stay at 2 × 4 steps.
- **Bug: "Use this" saved a different concept.** Key the pick by concept id, never by array index. Before saving, compare the hash of the saved design with the previewed one.
- **Bug: Auto-fit shrank the headline but didn't clear the warning.** Auto-fit must target the element named in the warning, re-run the check for that element, and report the result. It should go down one type step at a time and never touch fact text wording.

## 11. Models (`workspace/models.json`)

Per-step overrides and a fallback chain:

```json
{
  "tiers": {
    "strong": { "models": ["gpt-6.2-sol", "gpt-6-luna"], "effort": "medium" },
    "cheap":  { "models": ["gpt-6-luna"], "effort": "low" },
    "vision": { "models": ["gpt-6.2-sol", "gpt-6-luna"], "effort": "low" }
  },
  "steps": {
    "brief": "cheap", "facts": "cheap", "claim_check": "cheap", "library_import": "cheap",
    "concepts": "strong", "design": "strong", "design_page": "strong", "fix": "strong",
    "fallback": "strong", "restyle": "strong",
    "visual_review": "vision", "design_review": "vision",
    "chat_agent": { "tier": "cheap", "effort": "medium" }
  }
}
```

- **Fallback chain:** on "model not found", deprecation or repeated 5xx, use the next model in the tier's list. Record the substitution in the trace and in the run's cost report, so a silent downgrade shows.
- **Cost:** with the strong model on design, fix and review, expect roughly $0.15–0.40 per three-concept run, still under the $1 cap. Measure on the scenario set rather than trusting this estimate.
- **Order:** do this **after** phases 1–2, so the gain from prompts and pipeline is measured separately from the gain from the model.

## 12. Platform and brief approval

- **Run input:** add `platform` (default `linkedin`) and show a picker next to format.
- **`workspace/platforms.json`:**
  ```json
  {
    "linkedin":  { "name": "LinkedIn",  "maxWords": 70, "designNotes": "Readers are professionals scrolling a feed. An insight or a useful structure wins; a little more text is fine when it is well organised." },
    "instagram": { "name": "Instagram", "maxWords": 45, "designNotes": "The image must work at a glance on a phone. Fewer words, bigger type, one strong visual idea; detail belongs in the caption." }
  }
  ```
- **`approve_brief` UI:** show `contentShape`, the items, and the three `hookOptions`. The user can pick a hook or write their own, and it goes to concepts as the preferred headline. Show `mustInclude` as exact terms.
- **`verifyFacts.ts`:** treat times and durations ("2pm", "1 hour") as numbers that must match their quote.

## 13. Examples and library

- **`prompts/examples/`:** four examples, one per archetype: timeline, grid, split, big-statement. Each file starts with a comment holding `archetype`, `content shape`, `strategy` and `why it works`. Read the archetype from the comment to choose examples (§1). Add one example per archetype you use often, especially `big-number` and `map`. The examples are on topics outside the scenario set **on purpose**.
- **Examples in CI:** each example must pass the full check suite through your own renderer. If a renderer or allowlist change breaks an example, the build fails.
- **Seed the library** with your best generated designs as `kind: reference` with `rights: own` and their HTML.
- **Keep scenario topics out of references:** in scenario runs, exclude library items whose `topicTags` match the scenario, or results will be inflated by copying.
- **`library_import.md`:** now returns `archetype` and `whyItWorks`. Add both to the library item schema and pass `whyItWorks` to the designer with the reference.

## 14. Tests and acceptance

### Scenarios to add (`workspace/scenarios/`)
| Id | Input | What it tests |
|---|---|---|
| S1 (rerun) | "4 simple habits for better sleep…" | Fill, a reorganising concept, framing words |
| S-list3 | 3 short tips | Short content scaled up, not left empty |
| S-list7 | 7 tips | Dense list: grid or two-column list, no overflow |
| S-number | One statistic from a link | `big-number` and `data`, fact link on the number |
| S-opinion | A one-paragraph opinion | `big-statement`, no invented support |
| S-news | A news link | Source line in the footer, claim check |
| S-carousel | 5-page carousel from notes | Shared content-page layout, role consistency across pages |
| E-space | Edit: "use the empty space at the bottom" | Footer untouched, content grows (bug 4) |
| E-cutoff | Edit: "fix the cut-off text" on a page with a named cut-off | Right part fixed, check confirms (bug 5) |
| E-restyle | Restyle a finished post | Words unchanged, fill kept |

### Measure for every run of the set (prompt v2 vs v3, then model A vs B)
- **First-draft pass rate:** concepts that pass checks and review before any fix.
- **Final pass rate:** after fix and fallback, plus the share that needed a fallback.
- **Fill:** median `contentBottom` and `largestGap` on first drafts.
- **Review:** average review scores.
- **Blind human score** (1–5 "would post as is") on 20 inputs. Your go decision used ≥ 14 of 20 postable.
- **Claim check:** count of `unsupported` and `overstated` texts per run. The target at export is 0.
- **Cost and time per run,** split by step.

### Done when
- S1 and the new list scenarios show no first-round `fill` or `largestGap` error after phase 2.
- E-space and E-cutoff pass.
- Blind scores improve over v2 before the model change, and again after it.

## 15. Optional experiment: HTML outside JSON

The design returns up to about 8,000 characters of HTML inside a JSON string. Escaping long HTML in JSON tends to cause errors and can lower quality. Worth one A/B test on the scenario set:
- **A:** today's structured output.
- **B:** JSON with small fields only, plus each page's HTML in a tagged block after it (`<page index="1">…</page>`), parsed and validated by code.

Keep whichever passes more first drafts at equal cost.
