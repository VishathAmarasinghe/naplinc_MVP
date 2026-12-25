# Visual builder: design tools and templates, the plan in 5 phases

> **Approved by the owner on 2026-12-25**, with the recommendations of section 11 and one change: **60 or more templates instead of 24**.
>
> **Result so far (branch `vb/design-tools`, 2026-12-25):**
> - Phase 1, the parts templates need: schema, operations, renderer, converter and measuring are taken over from carousel_BE at 1328729, with 83 fonts. All 577 saved designs (817 pages) look exactly the same as before: `npx tsx scripts/compare-renders.ts <older visual-builder folder>`. Still open from phase 1: checks, store and assets.
> - Phase 3, the templates: 72 post templates in `templates/`, each with `info.json`, HTML and previews. `npm run templates` checks them and writes `catalog.json`. All are published (`ready_to_publish`).
> - The samples T1-T23 and the Canva page gave style, structure and density only. Every layout and drawing is our own.
> - The search index is built: collection `post_templates`, 72 entries, 29 of 30 test searches right in the first three (docs/template-index.md).
> - Not built yet: gallery in the app, design panels, and the agents using the templates.
> - Section 5 planned several layouts per template. So far each template has one.


*Written 2026-12-25 from a reading of `visual-builder/`, `carousel_BE/` and the carousel editor, with free tests on the saved posts. **Status: approved, see the box above.***

## 1. The goal

The carousel maker now has templates with a search index, palettes, fonts, backgrounds, decorations and a brand kit. The visual builder gets the same for **single posts and infographics**, in its own screen and its own look.

Three ways to a post, and you can switch between them at any time:

1. **AI makes it**, as today, but with templates, 60 palettes and 83 fonts to choose from.
2. **You pick a template** and it is filled with your words.
3. **You change it yourself**: colours, fonts, background and brand with one click.

**We call it done when**
- three drafts of one post look like three different designs, and ten posts in a row do not look like one family;
- the right template is in the first 3 search results for 90% of 30 test searches;
- a template on a post loses no word, and cuts off or covers nothing without saying so;
- every saved post still opens and looks exactly as before.

## 2. What I found

### 2.1 Why this matters most for posts
I put 18 posts of the last runs side by side. **All 18 use one of three themes (navy, cream, yellow) and one font (Outfit).** Your samples in `design-samples/` differ in colour, type, density and structure.

The code makes it so: `design_agent.md` allows two fonts, and code refuses any theme that is not one of the three in `brand.json`. Better prompts alone cannot fix this.

### 2.2 The rest

| Found | What it means |
|---|---|
| The visual builder's code has not changed since `carousel_BE` was cloned from it on 2026-12-23 | The shared parts can be **taken over**, with almost no merging |
| All **577** saved designs are valid in the newer carousel format | Old posts keep working |
| In 514 saved single posts, 93% of the colours already follow the theme, 5% are fixed codes that equal a theme colour, 2% are free | One click on a palette will work on old posts too |
| 485 of the 514 posts contain parts placed with plain CSS (`left`, `top`). The canvas's "Free move" loses against that | **Moving fails on such parts.** The carousel editor has solved this |
| Theme and Background are at the bottom of a 256px column, and only show when nothing is selected | No room for palettes or a gallery |
| The chat takes 40% of the width | Little room for the post |
| An old "library" feature (`packages/library`) was built for references. It is empty | Templates replace it |
| The classic engine is still there (about 1,400 lines in its steps alone) | Every change to colours and fonts would have to be made twice |
| Qdrant already runs on this computer | We add a second collection, no second server |

## 3. What we take and what is new

| Part | Decision |
|---|---|
| Design format, operations, renderer, measuring, palettes, font catalogue, patterns, gradients, textures, decorations | **Take over** from `carousel_BE`, committed state only |
| Template check, previews, catalogue, Qdrant, sync, search | **Take over**, then adapt from slides to one page |
| Brand kit | **Take over** without the parts for first, middle and last slide |
| Moving, resizing and snapping on the canvas | **Take over** from the carousel editor, adapted to one page |
| Screen | **New, in the visual builder's own look** (section 4) |
| Templates | **New.** A post is not a slide: the whole message stands on one page |
| Linked parts, "over the edge", every second slide, swipe sign, page numbers | **Leave out.** They only make sense with several slides |

The two projects stay separate, as you decided on 2026-12-23. A later fix in one has to be copied to the other by hand.

## 4. The screen

The same way of working as the carousel editor: a strip of icons, one panel beside it. The look stays the visual builder's: shadcn, neutral colours, the chat on the right, the Inspector for the selected part.

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│ Visual builder │ Project ▾  [New post]                          ↶ ↷  ✓  [Export]    │
├──────┬──────────────┬──────────────────────────────┬──────────────┬────────────────┤
│ Tem- │ TEMPLATES    │                              │ INSPECTOR    │ CHAT           │
│ plate│ [style ▾]    │      ┌────────────────┐      │ only while a │ You: …         │
│ Col- │ ┌───┐ ┌───┐  │      │                │      │ part is      │ Designer:      │
│ ours │ │   │ │   │  │      │     POST       │      │ selected     │  found 3       │
│ Fonts│ └───┘ └───┘  │      │                │      │              │  templates…    │
│ Back-│ ┌───┐ ┌───┐  │      │                │      │ Size, colour │                │
│ ground│ │   │ │   │ │      │                │      │ font, spacing│ [Draft 1 2 3]  │
│ Brand│ └───┘ └───┘  │      └────────────────┘      │              │                │
│ Add  │              │                              │              │ [Ask for a …]  │
└──────┴──────────────┴──────────────────────────────┴──────────────┴────────────────┘
```

- **Left, new:** Templates, Colours, Fonts, Background, Brand, Add (pictures, icons, decorations). One panel at a time; a second click closes it. Selecting a part never switches it.
- **Inspector:** stays, and shows only while a part is selected. Theme and Background move out of it to the left.
- **Chat:** starts at 380px instead of 40%, and can be dragged wider. Below 1280px the left panel lies over the canvas.
- **Pointing** at a palette, font pair, pattern or template shows it on the post. **Clicking** applies it, as one undo step.
- **Hard to read:** the panel lists such texts after each change, with one click to repair them.
- **No project open:** the empty canvas shows the template gallery instead of "Create or choose a project".

## 5. Templates for posts

### 5.1 What differs from a carousel template

| | Carousel | Post |
|---|---|---|
| Files | One HTML per slide: start, middle, end | **1 to 3 layouts of the same look**, for few or many points |
| What must fit | Number of slides | **Number of points and amount of text** |
| In the index | One entry per template and one per slide | **One entry per template** |
| Closing | "Swipe", page numbers | Source line, call to action, name |

```
visual-builder/templates/
  catalog.json            built, never edited
  split-two-sides/
    info.json             theme, search texts, filters, notes, layouts
    few.html  many.html   3 points · 4 to 6 points
    previews/             built
```

Kept from the carousels: one place for colours and fonts, `data-name` on every text, a length limit per place, `author` places, the four statuses (`draft`, `ready_to_publish`, `reindex`, `removed`), and all drawings our own.

### 5.2 What `info.json` says

The four search texts stay: `fits`, `style`, `useCases`, `feel`. These fields are new or different:

| Field | Example | Why |
|---|---|---|
| `filters.points` | `{ "min": 3, "max": 6 }` | A comparison of 6 points does not fit a layout for 3. Checked by code |
| `filters.density` | `short`, `normal`, `detailed` | A quote and a guide with 10 points need different pages |
| `filters.contentShapes` | `["comparison"]` | **The same list the content agent already uses**, plus `data`, so nothing is translated |
| `metadata.structure` | `[13, 14]` | The number in our moodboard of 42 structures (`skills/middle-types`). Shows gaps in the set |
| `metadata.postTypes` | `["comparison"]` | The designer already plans by these five types |

**Example of the four texts** (`split-two-sides`):
- `fits`: "Sets two options against each other on the same three to six questions and ends with which one to choose. Each side has a name and one short line per question."
- `style`: "Bold, minimal. The page is split into two strong colour fields with matching rows on both sides and a round marker on the dividing line. Heavy headline above, small labels, no pictures."
- `useCases`: "Software comparisons, hiring choices, old way against new way, pricing plans, method against method."
- `feel`: "Clear and fair, like a colleague who tested both. Suits busy readers who want a decision."

### 5.3 The index

`info.json` → checks → `catalog.json` → compared with Qdrant → only the difference is changed. This is the carousel's sync, with its own collection **`post_templates`** on the same Qdrant server.

- **Search:** code first removes templates that cannot hold the points, density or content shape. The rest are scored 40% `fits`, 30% `style`, 15% `useCases`, 15% `feel`. The best 3 come back, at most one per look family.
- **Index down:** the agents make three designs of their own and the run goes on. The gallery never needs the index.
- **Cost:** under one cent for the whole set. Only changed texts are embedded again.

**These weights were never measured, also not for the carousels.** So we test before the agents use them:
1. 30 searches, written as the agent would write them. The right templates are noted **before** running. In 5 of them nothing fits.
2. Target: a right one in the first 3 in 90%, first in 70%. For the 5, the best score must stay below the "weak" mark.
3. Compared with simply giving the agent the full list of descriptions.

My honest expectation: with 24 templates the plain list may do as well, and the index pays off as the set grows. If so, you get the numbers and decide.

### 5.4 The set: 8 first, then 24

The first 8 cover the main content shapes. Five share their look with a carousel template, so a person's posts and carousels can match.

| # | Look | Structure | Points | Shared with carousel |
|---|---|---|---|---|
| 1 | `split-two-sides` | Comparison in two columns | 3–6 | yes |
| 2 | `navy-data-charts` | Bars with one takeaway | 3–6 | yes |
| 3 | `bold-giant-number` | One huge number | 1–2 | yes |
| 4 | `winding-road-map` | Steps along a road | 3–6 | yes |
| 5 | `burgundy-serif-story` | Quote and person | 1 | yes |
| 6 | `paper-cheat-sheet` | Panels in a grid, detailed | 6–12 | no |
| 7 | `midnight-tech-rows` | Rows with icon, text and a result | 4–6 | no |
| 8 | `phone-screen-scene` | A chat or search screen that makes the point | 1–3 | no |

**Then 16 more:** centre with branches, layers, cycle, funnel, staircase, timeline, myth against fact, checklist, icon grid, labelled object, three numbers, trend line, share as a ring, two-way map, big sentence, announcement with a photo.

You look at the 8 before I draw the 16. `design-samples/` gives direction only; nothing is copied from it.

### 5.5 Using a template by hand

| Way | What happens |
|---|---|
| **Start with it** | New post with sample words, or with pasted text |
| **Take only its look** | Colours, fonts, background, drawing. Your layout stays |
| **Take its layout too** | Your words go into its places. You see before and after, and every text that did not simply fit. Nothing changes until you accept |

No model, no cost. For posts made by the agents, the saved words already say what is a headline, point, detail or source, so the matching should be surer than for carousels.

## 6. How the agents use it

```mermaid
flowchart LR
  A[You approve<br/>the words] --> B[Designer searches<br/>templates]
  B --> C[Plans 3 directions]
  C --> D1[Own design]
  C --> D2[Template, filled<br/>and customised]
  C --> D3[Template look,<br/>own layout, or a mix]
  D1 & D2 & D3 --> E[Draw, look, improve]
  E --> F[You pick, it is polished]
```

- **Always at least one design of its own.** You can say "no templates", "only templates", or name one.
- **Colours:** each direction gets its own palette: your brand's, one of the 60, the template's, or four colours of its own. The rule "at least two of the three themes" becomes "three different colour worlds".
- **Fonts:** four jobs (heading, secondary, body, accent) from a short list that suits the mood. The rule "Outfit and JetBrains Mono" goes.
- **Backgrounds:** the 22 patterns, 5 textures and richer gradients, at most one pattern per page.
- **Not twice:** templates and palettes of your last posts are avoided.
- **What you chose by hand is locked** for the agents, unless you ask for the change in chat.
- **Text too long for a place:** the designer asks the content agent for shorter words, as it can today. The type is never made smaller.
- **Density:** a choice beside the message box, Short, Normal or Detailed. The content agent writes for it. Today its rule "one idea" turns a dense guide into a simple post.

## 7. The phases

Every phase ends with something you can look at. Everything except the two paid tests runs without a model or with the fake one.

### Phase 1: the common base
- An own branch `vb/design-tools` in its own work folder. `carousel_BE` has unfinished work in this one; we only take its committed state.
- Take over the format, operations, renderer, palettes, fonts, patterns and decorations. The 83 font folders come with `npm run sync-assets`.
- Move colours to palettes and fonts to four jobs. `night`, `light` and `accent` stay as your brand's palettes.

**Done when** all 577 saved designs open and their pictures are the same as before, and all tests pass. *You see no difference yet.*

### Phase 2: design tools in the screen
- Icon strip and panels: Colours, Fonts, Background, Brand, Add. Inspector and chat as in section 4.
- Moving, resizing and snapping that work on what the agents draw.
- "Hard to read" list with repair, own palettes, "Surprise me".
- "Classic" and "Carousel" disappear from the screen. Old carousel projects still open.

**Done when** every palette and background on 20 real posts stays readable or warns; every visible part can be moved and lands within 1px; the export equals the canvas; one undo brings each change back. **You look at it here.**

### Phase 3: templates and the index
- **3a:** format, checks, previews, the first 8 templates. *You look at them.*
- **3b:** index, sync, search, and the measurement of 5.3.
- **3c:** gallery, start, take the look, take the layout, pasted text.
- **3d:** the other 16.

**Done when** the search meets its target or you have the numbers; every template on 20 real posts loses no word and lists every problem.

### Phase 4: the agents use all of it
- Tools `find_templates`, `read_template`, `fill_template`; where a direction came from is saved with it.
- `design_agent.md`, `content_agent.md` and `art-direction` rewritten. The rules for colours, fonts and directions in code change with them. **You read the new texts before the first paid run.**
- Paid test: first S1, R5 and T5, then T1 to T7, the same inputs as before, so we can compare.

**Done when** you score the new posts higher than the old ones. For the 21 designs of T1 to T7 I report how many different palettes, fonts and structures were used, how often each way was chosen, cost and time.

### Phase 5: chat and cleaning up
- "Make it warmer", "use a grid background", "try the cheat sheet template": the chat uses the same operations as the panels. By then the carousel's version of this should be finished, and we can take it over.
- `restyle` becomes: same words, new look. `chat_agent.md` still says that code draws the footer; that is wrong for posts by the two agents and gets corrected.
- Remove the classic engine, its prompts and `packages/library`. Bring the docs in line with the code.

**Done when** ten typical requests do what was asked and nothing else, and a search finds no trace of the old engine.

## 8. Cost

| | Based on | Limit |
|---|---|---|
| Phases 1 to 3 | Only embeddings, under one cent | $0.05 |
| Phase 4, small round (S1, R5, T5) | Measured before: $0.35 and $0.42 | $0.55 |
| Phase 4, full round (T1 to T7) | Measured before: $1.09 | $1.45 |
| Phase 5, ten chat requests | Not measured yet, a guess | $0.45 |
| **Together** | | **$2.50** |

Luna only, and I ask before every paid run. A post may cost a little more than today ($0.12 to $0.20), because the designer looks at template pictures. The OpenAI account ran out of credits on 2026-12-24; phase 3b needs a few cents on it, phase 4 the rest.

## 9. Risks

| Risk | What we do |
|---|---|
| Every post becomes a filled template | At least one own design each time; we count how often each way is chosen |
| More choice makes the designer less sure, not better | The small round first. If it is worse, we change the prompts before the full round |
| Old posts look different after phase 1 | Pictures of all 577 are compared before and after |
| Real words are longer than the sample words | Limits per place, 1 to 3 layouts per look, checked with real posts |
| The two projects drift apart | Accepted with the decision of 2026-12-23. Each file taken over is listed with its commit |
| Strip, panel, Inspector and chat leave the post too small | On a 1440px screen with everything open, about 450px remain for it. Inspector and panel close, and then it is over 700px |

## 10. Not in this plan

Square and wide formats, other alphabets than Latin, login and several users, a second designer who reviews the first (the carousel has one; worth deciding after the paid test), and one shared brand for both apps.

## 11. Decisions for the owner

| # | Question | My recommendation |
|---|---|---|
| 1 | Classic engine and carousels in the visual builder? | Hide them in phase 2, delete the code in phase 5. Carousels have their own app |
| 2 | How dense may a post be? | Up to 12 points and about 150 words at 22px or larger. Sheets like T5 and T7 need much smaller type and are hard to read on a phone |
| 3 | Take over moving and resizing from the carousel editor? | Yes, in phase 2. Hand editing is not dependable without it |
| 4 | 24 templates at once? | 8 first, you look, then 16 |
| 5 | Same Qdrant server? | Yes, with its own collection |
| 6 | Order: tools for you first, or for the agents first? | You first (1, 2, 3, 4, 5). It costs nothing, and the agents then use tools that are already tested |
| 7 | Budget | At most $2.50, asked before each run |
