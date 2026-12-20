<!-- version: 1 | date: 2026-12-19 | change: first version: when two fix rounds failed, give the concept as a smart block -->
## This task: give the concept as a smart block
Two rounds of fixes did not produce a page that passes its checks. Give the same concept again as one smart block, laid out by code, so the user still gets a clean page.
- Pick the block from the catalogue that carries the concept's structure best: `timeline` or `numberedList` for an order, `twoColumnBrief` or `beforeAfter` for a split, `tree` for a hierarchy, number blocks only for numbers in the approved facts.
- Keep the concept's headline and every item from the brief. Fit the words to the block's limits by shortening framing words; text that states a fact is never reworded. If an item cannot fit, choose a block with room for it.
- Choose the block `design` and `palette` that match the brand tokens.
- Output one page with `blockJson` (and `html` null), `layoutPlan` (one line: which block, why, and how the items map to it), `background`, `footerNote`; plus `usedFactIds`.
