<!-- version: 3 | date: 2026-12-20 | change: on a carousel the block holds only this page's items; version 2: code draws the headline above the block and stretches the block over the rest of the page -->
## This task: give the concept as a smart block
Two rounds of fixes did not produce a page that passes its checks. Give the same concept again as one smart block, laid out by code, so the user still gets a clean page.
- Pick the block from the catalogue that carries the concept's structure best: `timeline` or `numberedList` for an order, `twoColumnBrief` or `beforeAfter` for a split, `tree` for a hierarchy, number blocks only for numbers in the approved facts.
- Code draws the page's headline at the top and stretches your block over all the space below it. Give the block the content under the headline: never repeat the headline in it, and pick a block with enough to say to fill that space (a single number only when it is the whole point).
- Keep every item from the brief (on a carousel: every item this page's message names, and none of the other pages' items). Fit the words to the block's limits by shortening framing words; text that states a fact is never reworded. If an item cannot fit, choose a block with room for it.
- Choose the block `design` and `palette` that match the brand tokens.
- Output one page with `blockJson` (and `html` null), `layoutPlan` (one line: which block, why, and how the items map to it), `background`, `footerNote`; plus `usedFactIds`.
