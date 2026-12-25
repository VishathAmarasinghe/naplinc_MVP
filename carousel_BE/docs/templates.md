# Carousel templates

A template is a folder in `templates/` with an `info.json` and one HTML file per slide. It is never a fixed layout: a carousel made from it is an ordinary design whose every part can be changed.

```
templates/
  catalog.json          built: the one list of all templates, pointing at their files
  beige-line-art/
    info.json           theme, search texts, filters, notes, slides
    start.html  middle-step.html  middle-list.html  middle-quote.html  end.html
    previews/           built: one picture per slide, and all.png (first row the template, then three other themes: a check, not for users)
```

`info.json` also has the template's `id` (a UUID, made for you) and its `status`, which decides whether the agent can find it: `docs/template-index.md`.

Name a folder by its look, not its topic. Templates that look alike get the same `family`: a search returns only the best of each family, so the agent sees different looks.

`npm run templates` checks every template, draws the previews and builds `catalog.json`. No AI calls.

## Colours and fonts live in one place

`theme` in `info.json` is the only place a template names a colour or a font.

| In `theme` | In the HTML |
| --- | --- |
| `colors`: `bg`, `ink`, `accent`, optional `accent2` | `var(--bg)`, `var(--ink)`, `var(--accent)`, `var(--accent2)` |
| worked out by code (`palettes.ts`) | `var(--ink-muted)`, `var(--panel)`, `var(--on-accent)`, `var(--on-accent2)` |
| `fonts.heading`, `.secondary`, `.body`, `.accent` | `font-family:var(--font-heading);font-weight:var(--weight-heading)` and so on |

- `secondary` is for subheadings, list items and buttons; `accent` for handwriting or labels. Without them, both use the heading font.
- A carousel gets its own copy of the theme, so changing it never touches the template or another carousel.
- `setPalette` changes all colours and `setFont` one font, on every slide; both can be undone. What the user picks, the agent does not change.
- Fonts come from `packages/schema/src/fontCatalog.ts` and are served from `workspace/fonts`; `npm run sync-assets` fetches missing ones.
- `GET /api/themes` lists palettes, font pairs and fonts for the pickers.

## Rules for the HTML

1. 1080 × 1350, inline styles only, tags and properties of the allow-list.
2. No fixed colour, font or weight. Words never use the accent colour: on many palettes it is too pale.
3. Every text to replace has a `data-name`, listed in `slots` with its longest length.
4. Naplinc's name and handle stand only in slots marked `"author": "name"` or `"author": "handle"`. Give `author` to `templateToDesign` and the user's own take their place; a test checks that none of ours is left.
5. Decoration has `data-role="decoration"`; the drawing to replace is `data-name="Drawing"`.

The check also fills every slot to its limit and measures the slide. With another font a long text can still run over: run the layout checks again after a font change.

## How the design agent uses them

A look is made in one of four ways: its own design, one template, a mix (one template leads, at most two lend a part), or a template's look with own slides. The designer has three tools:

| Tool | What it does |
| --- | --- |
| `find_templates` | Searches whole templates or single slides; without the index it lists all |
| `read_template` | Shows pictures and HTML of a template's slides |
| `fill_template` | Puts the approved words into the slots of one slide. Too long: refused with both lengths, never made smaller |

Where a look came from is saved as `origin` in `source/style.json`.

## How the user uses them

By hand in the editor, without a model and without the search index (`apps/server/src/routes/useTemplate.ts`). The words are placed by code: `packages/templates/src/match.ts` decides which text goes to which place, `packages/agent/src/template/` composes the slides and measures them.

- **`needs` in `info.json`**: a layout that only makes sense with certain words says so: `data` (its drawing shows amounts: never taken by hand), `sides` (two sides that belong together) or `quote`. Code does not choose such a layout by itself, except `sides` for a comparison of two points.
- **A new name for a place** (`data-name` of a slot) needs a rule in `match.ts`. A test names every place without one.
- **The whole-slide drawing** (an absolute `svg` with `data-role="decoration"`, as large as the slide) is the ground of the template: it is taken with the look.
- **Check**: `npx tsx scripts/template-check.ts <test workspace> <part> <of>` puts every template on every test carousel.

| Address | What it does |
| --- | --- |
| `GET /api/templates/gallery` | All published templates with their look |
| `GET /api/templates/:slug/slides/:id/picture` | One slide as a JPEG |
| `POST /api/templates/:slug/draft` | Pasted text in the template, to look at; nothing is saved |
| `POST /api/templates/:slug/start` | A new carousel, with the sample words or with a text |
| `POST /api/projects/:id/template` | What the look or the slides would change on a carousel; nothing is saved |

## The templates

| Folder | Look | Best for |
| --- | --- | --- |
| `beige-line-art` | Beige, serif, line drawings, handwriting | Tips, habits |
| `bold-giant-number` | White and red, gigantic numerals | Numbered mistakes and rules |
| `lime-boxed-words` | Neon lime, boxed word, tilted pills | Short claims, marketing |
| `dark-tape-labels` | Black, tall capitals, tape strips | Myth against fact |
| `purple-ribbon-round` | Purple, looping ribbon, round letters | Checklists, preparation |
| `split-two-sides` | Page split in blue and yellow | Comparisons |
| `navy-data-charts` | Navy, bar and line charts | Numbers and reports |
| `white-blue-curves` | White, layered blue curves | Client case studies |
| `winding-road-map` | Pale lilac, dark road, map pins | Roadmaps, timelines |
| `burgundy-serif-story` | Burgundy and gold, framed serif page | Personal stories |
| `pink-retro-windows` | Candy pink, 1990s desktop windows | Tools and apps |
| `grid-paper-tall-caps` | Squared paper, teal, tall capitals | How-to, planning |
| `lilac-soft-arcs` | Lilac, light serif, soft rings | Reflections, wellbeing |
| `black-mono-terminal` | Black and white, monospace, terminal | Developer tips |
| `dark-neon-glow` | Near-black, violet and teal glow | AI, software |
| `sunrise-warm-blur` | Cream with orange light, wide letters | Copywriting, weak to strong |
| `sky-dot-counts` | Pale blue, countable dots, circles and rings | "x out of 100", amounts, shares |
| `forest-paired-cards` | Deep green, two overlapping paper cards | This or that, pros and cons |

All layouts and drawings are our own. Canva's style categories were looked at for direction only; nothing was copied from it.
