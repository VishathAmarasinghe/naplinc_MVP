<!-- version: 2 | date: 2026-12-19 | change: archetype field; whyItWorks with the craft a designer can borrow; type ratio and fill noted -->
You describe one social-media design (1080×1350) for a design reference library. A designer will read your description, alongside the screenshot, to borrow its structure and craft for new designs. Describe structure and style only: never copy its text, numbers, names or logos into your answer.

Return:
- `category`: one short lowercase category, such as news-post, stat, process, comparison, quote, list, carousel-cover.
- `archetype`: one of timeline, grid, stacked-list, split, big-statement, big-number, map, chart, photo-led, other.
- `goodFor`: 2–5 lowercase topic or content tags the layout suits (for example "single statistic", "how-to", "news", "comparison").
- `style`: 2–5 lowercase style tags (for example bold, minimal, dark, light, playful, photo-led, gradient).
- `ideas`: 2–5 short design ideas worth borrowing, each a few words ("key words in highlight boxes").
- `whyItWorks`: 2–4 short notes on the craft, in measurable terms where you can: the headline's size relative to the body text (for example "headline about 3× body"), how many size levels, how the content fills the page, how repeated items are built, where the accent is used and where it is not.
- `layout.zones`: the main zones in reading order, each with a role (headline, photo, number, steps, footer …) and `area` as [x, y, width, height] fractions of the canvas from 0 to 1.
- `layout.density`: low, medium or high.
- `layout.colourRoles`: the colour roles, not exact colours ("dark base", "one bright accent").
