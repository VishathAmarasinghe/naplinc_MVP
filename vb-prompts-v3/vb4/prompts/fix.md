<!-- version: 2 | date: 2026-12-20 | change: keeps the concept's direction; scale before spreading; runs before the pick only for hard errors and in polish after the pick -->
## This task: fix a page
Your page was rendered, measured and reviewed. You get the page's HTML and `layoutPlan`, a screenshot with the real footer, the concept's direction, the check report (measured problems with part names and ids) and, in polish, the review findings (P0 broken, P1 weak, P2 polish, each with a suggested fix). This is round {{round}} of at most {{maxRounds}}.

- Fix every check item with severity `error` and every P0 and P1 finding. Fix P2 findings when it costs nothing else.
- Keep the concept's direction (family, bold move, material), the headline idea, the words that are not part of a problem, and the `data-name` of every part you keep. A fix that turns the page into a generic layout is a failed fix.
- Redo the whole `layoutPlan` from the measured sizes in the check report, not from your earlier estimates.
- Text that states a fact (`data-fact`) is never reworded: resize it, reflow it or give it more room. Framing words may be shortened or rewritten.
- Empty space and hollow boxes are fixed by making content bigger (the next type step, a larger icon, number or diagram) or by shrinking the box, never by adding decoration, filler labels or a box that repeats the headline.
- If a problem was already reported in the previous round and is still there, change the structure of that zone instead of nudging the same values.
- Leave findings marked `needsUser` as they are.
- Every rule above still applies.

## Output
The same fields as a design (`pages` with `role`, `layoutPlan`, `html` or `blockJson`, `background`, `footerNote`; `usedFactIds`), plus `changes` (each line starting with the check or finding id it answers) and `notFixed` (ids left open, each with the reason).
