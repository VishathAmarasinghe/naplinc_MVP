# Carousel backend

Backend of the new carousel generator. It started on 2026-12-23 as a copy of the `visual-builder` backend and is developed separately from it: a fix made in one is not in the other. It makes carousels only, in the phases of `docs/carousel-plan.md`.

**Phases 1 to 3 are built: from an idea, notes, a link or a document to a finished carousel that can be changed in chat and exported.**

1. The content agent researches when it needs to, writes the carousel slide by slide and shows it to the user, who changes or approves it.
2. The design agent plans three looks. Each has a **style sheet** (`packages/schema/src/styleSheet.ts`): colours, fonts, sizes, title place, footer, backgrounds, layouts. It draws the cover and the first content slide of each, and the user picks one.
3. The other slides are drawn at the same time, at most three at once. A slide that fails is tried again alone; if it fails again, code sets its words plainly and the user is told.
4. The designer sees all slides in one picture and repairs the ones that do not fit.

The designer works in a loop: it writes goals for a slide, makes a change and says what it should do, looks at the picture, says whether that happened, and decides what is next (`packages/agent/src/team/design/progress.ts`). Before a stage ends, another designer looks at the slides, who knows the goals but not the reasons (`critic.ts`; at most `TEAM_LIMITS.critiques` rounds).

Code holds every slide to the sheet (`packages/checks/src/styleSheet.ts`). The looks may come from templates (`docs/templates.md`).

## Changing a finished carousel in chat

The chat agent (`prompts/chat_agent.md`) works with these tools; every change is a version that can be undone, and what the user edited by hand stays.

| Tool | For |
| --- | --- |
| `apply_edit` | Words and parts of a slide. A change to the footer is copied to the other slides |
| `edit_slides` | Swap, move, delete slides; page numbers and step numbers follow |
| `draw_slide` | Draw one slide again, or add one, by the design agent. The only one that costs a drawing |
| `restyle` | Colours, fonts, sizes, lines, corners of the whole carousel, through the style sheet; done by code |
| `write_post_text` | The text posted beside the carousel |

## Export

`POST /api/projects/:id/export` with `format`: `pdf` (LinkedIn, under 10 MB), `zip` (PNGs for Instagram, with the texts) or `png`. The answer also has `postText` and `altTexts`, a description of each slide for blind readers.

**Keep the design JSON (`packages/schema/src/design.ts`) the same as in `visual-builder`**, so its canvas can open carousels too. One difference so far: `fonts` (the font of each job), with the operations `setPalette` and `setFont`. The visual builder needs them before it can open a carousel that has `fonts`.

Templates, colours and fonts: `docs/templates.md`. Template search in Qdrant: `docs/template-index.md`.

## Commands (run from `carousel_BE/`)

| Command | What it does |
| --- | --- |
| `npm run qdrant` | Start Qdrant in Docker (dashboard: http://localhost:6333/dashboard) |
| `npm run templates:sync` | Bring the template index in line with the templates' statuses |
| `npm run dev` | Start the server on http://127.0.0.1:5520 |
| `npm test` | Unit tests; no OpenAI calls |
| `npm run test:live` | Tests that call OpenAI (cost money) |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run scenarios -- C1 --live` | Run a scenario of `workspace/scenarios` (`C` for all) to the finished carousel and check it. The first look is picked. Costs money |
| `npm run storyline -- "your idea" --live` | Your own idea, only to its storyline. Costs money |
| `npm run sync-assets` | Copy icons and fetch fonts into `workspace/`; run it once after a fresh checkout |
| `npm run templates` | Check the carousel templates, draw their previews, build `templates/catalog.json` |
| `npx tsx scripts/template-check.ts <test workspace> <part> <of>` | Every template on every test carousel: no word lost, no problem unsaid. The workspace comes from `scripts/test-workspace.ts` |

Copy `.env.example` to `.env`. The OpenAI key is read from `../visual-builder/.env` unless `OPENAI_API_KEY` is set. The Langfuse keys are optional; use a separate Langfuse project from the visual builder's, so their traces do not mix.

To look at it with the visual builder's web app, run in `visual-builder/`:
`VB_PORT=5520 VB_WEB_PORT=5175 npm run dev:web`

Its new-project dialog must be on **Carousel**; a single post is refused.

## What a chat message may carry (`POST /api/chat`)

- `platform`: `linkedin`, `instagram` or another of `workspace/platforms.json`
- `slides`: 4 to 10; left out, the agent decides
- `research`: `"off"` for no web search in this run
- `look`: the user's choices, all optional: `templates` (`auto`, `none`, `only`), `template` (a folder name), `colors`, `fonts`, `name`, `handle`, `logo` (id of an uploaded picture)
- `files`: ids of documents uploaded before with `POST /api/projects/:id/sources` (form field `file`; PDF, plain text or Markdown)

Web search is switched off for everyone in `workspace/models.json` (`search.enabled`). A run stops at $1.00.

A finished run leaves in the project folder: `source/storyline.json` and `.md`, `source/facts.json`, `source/source.json`, `source/handover.md`, each search as `source/research-N.json`, `source/style.json` (the style sheet of the picked look; `source/styles/` keeps one per version), `source/slides.json` (what each slide is for) and `source/post.txt` (the post text). All slides in one picture: `concepts/<look>/all-slides.png`.

Background on the two agents, written for the visual builder: `../visual-builder/docs/`.
