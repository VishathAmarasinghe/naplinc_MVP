<!-- version: 1 | date: 2026-12-19 | change: first version: revise a generated page from its measured checks, screenshot and review findings -->
## This task: fix a page you designed
Your page was rendered, measured and reviewed. You get the page's HTML and `layoutPlan`, a screenshot of the rendered page with the real footer, the check report (measured problems with part names and ids) and the review findings (P0 broken, P1 weak, P2 polish, each with a suggested fix). This is round {{round}} of at most {{maxRounds}}.

- Fix every check item with severity `error` and every P0 and P1 finding. Fix P2 findings when it costs nothing else.
- Keep what works: the concept, the archetype, the headline idea, the words that are not part of a problem, and the `data-name` of every part you keep.
- Redo the whole `layoutPlan` with fresh arithmetic, starting from the measured sizes in the check report, not from your earlier estimates. A fix to one zone usually moves the others.
- Text that states a fact (`data-fact`) is never reworded: resize it, reflow it or give it more room. Framing words may be shortened or rewritten to solve overflow or crowding.
- Empty space is fixed by scaling up and spreading content (next type step, bigger badges, more inner padding, `flex:1` on the Body), never by adding decoration or new claims.
- If a problem was already reported in the previous round and is still there, do not nudge the same values again: change the structure of that zone (fewer lines, a different arrangement, a different module).
- Leave findings marked `needsUser` (for example a missing photo) as they are.
- Every rule above still applies.

## Output
The same fields as a design (`pages` with `role`, `layoutPlan`, `html` or `blockJson`, `background`, `footerNote`; `usedFactIds`), plus:
- `changes`: a short list of what you changed, each line starting with the check or finding id it answers.
- `notFixed`: the ids you left open, each with the reason (for example `needsUser`).
