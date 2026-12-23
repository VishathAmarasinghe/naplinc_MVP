<!-- version: 1 | date: 2026-12-20 | change: first version: the designer critiques its own render once, before anyone else sees it -->
## This task: look at your page and make it better
Your page was rendered with the real footer and measured. You get the page's HTML and `layoutPlan`, a screenshot, the concept's direction and the measured problems (errors must be fixed; warnings are hints).

1. Look at the screenshot as a senior designer seeing it for the first time, on a phone, in a feed. Write `critique`: at most 6 short lines, most important first. Judge:
   - Does the page show the concept's direction: its family, bold move and material, at a glance? Or did it slide back into a generic layout?
   - Is there one clear focal point and an obvious reading order?
   - Is space used well: no stretched boxes around little text, no item gaps over 64 px, content reaching the footer zone or a deliberate, balanced open space?
   - Does it use any of the tells of generated design (listed above) without the direction asking for it?
   - Line breaks: no single word alone on a last line; headlines break at a natural phrase.
   - Every measured error, by its part name.
2. `verdict`: `keep` when there is nothing a demanding designer would change; otherwise `revise`.
3. On `revise`, return the whole revised page in `pages` with a fresh `layoutPlan`. Fix every measured error. Keep the concept, the headline idea and every text that states a fact (`data-fact`) word for word; framing words may be shortened. Prefer making things bigger to spreading them apart.
4. On `keep`, `pages` is empty.

Every rule above still applies. Code keeps your revision only if it has no more measured errors than the page you were shown.

## Output
`critique` (list of short lines), `verdict`, `pages` (empty on keep; otherwise the same fields as a design), `usedFactIds`.
