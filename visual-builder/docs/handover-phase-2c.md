# Handover: phase 2c, charts and tables

*Written 2026-12-25. Read `handover-design-tools.md` first (folders, how to run, owner's rules).*

## State in short

- **Built, tested, approved by the owner and merged to `main`** (2026-12-25). No paid runs were made.

| "Done when" (plan section 7) | Result, 2026-12-25 |
| --- | --- |
| A changed number changes the chart | Yes, for all 12 kinds (unit test) and while typing in the editor (`charts` browser test) |
| Right with the smallest, largest and zero values and long labels | Unit test for every kind, also with no numbers and at 240 and 1000 px wide. Pictures of every kind and style were looked at |
| The export equals the canvas | Yes for the cases tried: several number columns as a pie, a changed table, the template Ranked Bars |
| Changed templates pass the check | 72 of 72 templates pass |
| The owner has seen them before and after | Yes, approved on 2026-12-25 |

## What the user gets

- **Charts** in the strip: columns, rows, grouped columns, line, several lines, area, pie, donut, progress ring, progress bars, gauge, people. **Tables**: plain, coloured header, striped rows, comparison, schedule, price list.
- Numbers and cells are typed in a small table at the left; the page follows each key. Enter and the arrows move between cells. Cells can be pasted from Excel or Google Sheets.
- All kinds share the same numbers, so the kind can change without typing again. A kind that cannot draw them is grey and says why.
- Limits: 8 columns or bars, 6 parts in a pie, 4 lines of 12 points, tables of 6 columns and 10 rows, words never under 22px. The panel says when one is reached.
- "Bar chart" and "Ring" are no longer under Elements → Infographics. Posts that have them keep them, and they can still be edited.

## Where it is

| Part | Where |
| --- | --- |
| The two blocks | `packages/blocks/src/blocks/{chart,table}.ts` |
| Data, kinds and limits, number formats, colours, examples | `packages/blocks/src/charts/`, `packages/blocks/src/tables/` |
| Panels and the bar | `apps/web/src/panels/{ChartsPanel,ChartPanel,TablePanel,CellGrid,drawn}.tsx`, `gridOps.ts`; `editor/ui/part-bar.tsx` |
| Height of a chart by its handle | `editor/sizer.ts` |

## Choices to know

- **The agents do not know the new blocks.** Prompts and answer formats use `BLOCK_NAMES` (10). `HAND_BLOCK_NAMES` are `chart` and `table`; `ALL_BLOCK_NAMES` is what a design may hold. Phase 4 joins them.
- A block can say that its data does not suit its design (`fits`), and which words a reader sees (`texts`, for the check of claims).
- Each chart takes the width it was given on the page (`BlockEnv.width`). Without one it reckons with 860 px.

## Templates

Six have a real chart now: Gauge Number, Ranked Bars, Ring Share, Rising Line, Stat Tiles, Counted People. Their layout has `"live": true`; the check refuses a chart without it. Their search texts are unchanged, so nothing was embedded again. In Rising Line the tag "We changed here" is a part of its own and has to be moved by hand. In Counted People the headline names the share too.

`templates/overview.jpg` still shows the six as they were before.
