# Measuring the generator

How to tell whether a change made the posts better, faster or cheaper (vb4 plan, phase P0). Three parts: a realistic scenario set, a blind score sheet, and run metrics written by every run.

## 1. Run the scenarios

```bash
npx tsx --env-file=.env scripts/run-scenario.ts R --live --label v3-baseline --max-usd 0.80
```

- `R` runs every `workspace/scenarios/R<n>.json` in number order (R1–R12: ten single posts, two carousels, LinkedIn and Instagram, real material). You can also name ids (`R1 R10`, `R1,R2`) or run the regression set (`S6 S8 S9 S20 S23`).
- `--live` calls OpenAI and **costs money**: ask the owner first. Without it, `VB_FAKE_MODEL=<script.json>` runs on a scripted fake model (`packages/agent/fixtures/fake-scenarios.json`).
- `--label` names the batch. With a label, or with more than one scenario, the run writes `workspace/reports/<date>-<label>/`:
  - `report.json`: per scenario its criteria, cost, runs with their `metrics.json`, and per concept its status, rounds and renders;
  - `report.md`: a table of scenarios, then p50/p90 time to first and to all concepts, cost per run, timeouts, first-draft passes, and every failed criterion;
  - `renders/<scenario>/<run>-<concept>-p<n>.png`: every page of every concept.
- `--max-usd` starts no further scenario once the batch has spent that much (each run also has its own cost cap).
- `--models <file>` runs on another models file than `workspace/models.json` (a path, or a file name in the workspace). `models.terra-design.json` draws with terra and keeps luna for the rest; its drawing calls cost about 10 times more.
- `--engine classic|team` picks the system. `team` (the two agents, `docs/two-agent-plan.md`) runs up to the approved words until its design agent is built: it prints the hand-over, checks the words instead of the scenario's own criteria, and refuses carousels. The report records the engine and the models file.
- A live run refuses the template brand name ("Your brand" / "@yourname" in `workspace/brand.json`). Scored posts must show the real brand. `--allow-placeholder-brand` overrides this.

Criteria on the R set, all checked by code: `conceptCount`, `noCheckErrors`, `itemsPresent` (every brief item on every design, by its lead sentence or most of its words), `claimCheck` (the saved design's claim check: nothing unsupported or overstated, no item or term missing), `numbersSubsetOf` (no number that is not in the input), `pageCount` for carousels, `sourceLabelIncludes` on R5, and `costMax`. The criteria read a smart block's words and numbers from its data, as the claim check does; a fallback concept is a block. They say whether the output is broken, not whether it is good: that is the score sheet's job.

## 2. Score blind

```bash
npx tsx scripts/score-sheet.ts workspace/reports/2026-12-20-v3-baseline
```

Open `sheet.html` from that folder in a browser. Each concept is shown with every page, in a shuffled order, under a random id: no label, scenario, run, prompt version or status. For each one enter:

- quality 1–5 (1 broken, 2 weak, 3 fine but generic, 4 good, 5 would post proudly);
- would post as is: yes or no;
- composition family (`COMPOSITION_FAMILIES` in `packages/schema/src/constants.ts`; the page explains each one);
- a note, if useful.

Keys work on the selected card: `1`–`5`, `y`/`n`, `f` (family), `j`/`k` (next, previous), `o` (enlarge; arrows move between pages). Scores save in the browser as you go. When done, press **Download scores.json** and put the file beside `sheet.html`. Do not open `key.json` while scoring: it maps the ids back.

To compare two versions blind, build one sheet from both reports: they are mixed together.

```bash
npx tsx scripts/score-sheet.ts workspace/reports/2026-12-20-v3-baseline workspace/reports/2026-12-28-v4-p2
```

## 3. Read the result

```bash
npx tsx scripts/score-report.ts <sheet folder> [--scores ~/Downloads/scores.json]
```

It prints, and writes to `score-report.md`, one column per label: average quality, share postable, inputs with at least one postable concept, composition families per run, time to first and to all concepts (p50/p90), cost per run, generated images with their cost, timeouts. Each row is marked against the v4 targets, followed by a table per scenario.

## Re-check saved designs (no model calls)

```bash
npx tsx scripts/replay-checks.ts [project or run filters] [--checks fill,largestGap,hollowPanel] [--out report.txt]
```

It re-measures every saved concept final and every chat-agent version with the current checks. Concept finals run in generation mode with their concept's archetype; chat edits run in edit mode. Use it to see what a check change would flag before you spend money on a live run. Its runtime has no model, so it cannot spend.

## Run metrics

Every generation run writes `projects/<id>/runs/<runId>/metrics.json` (schema `RunMetricsSchema` in `packages/schema/src/metrics.ts`) at each stop: when it waits on the user, when it ends, fails or is cancelled, and when a restart recovers it. Chat edits write one too. It holds:

- wall and active time and the waits on the user;
- time from Continue to the first and to all concepts, time at the picker, time after the pick;
- time per node and branch;
- per concept: status, rounds, check errors per round, review scores per round;
- model calls per node: attempts, retries, timeouts, repair calls, calls that hit the prompt cache (`cachedCalls`), tokens (cached input too) and cost;
- `images`: generated pictures made, not made (refused, over the limit or the cost cap) and what the image model cost.

"From Continue" starts when the approved brief moves on to the library step. In batch runs there is no click, so it is the same step with no wait. The numbers come from `runs/<runId>/timeline.jsonl`, a timed log of the run's steps written as it streams, together with `trace.jsonl` and the saved rounds. The Debug panel's `events.jsonl` is separate and unchanged.
