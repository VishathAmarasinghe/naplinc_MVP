# Carousel backend

Backend of the new carousel generator. It started on 2026-12-23 as a copy of the `visual-builder` backend and is developed separately from it: a fix made in one is not in the other. It makes carousels only, in the phases of `docs/carousel-plan.md`.

**Phases 1 and 2 are built: from an idea, notes, a link or a document to a finished carousel.**

1. The content agent researches when it needs to, writes the carousel slide by slide and shows it to the user, who changes or approves it.
2. The design agent plans three looks. Each has a **style sheet** (`packages/schema/src/styleSheet.ts`): colours, fonts, sizes, title place, footer, backgrounds, layouts. It draws the cover and the first content slide of each, and the user picks one.
3. The other slides are drawn at the same time, at most three at once. A slide that fails is tried again alone; if it fails again, code sets its words plainly and the user is told.
4. The designer sees all slides in one picture and repairs the ones that do not fit.

Code holds every slide to the sheet (`packages/checks/src/styleSheet.ts`). Templates, chat editing for carousels and PDF export are phase 3.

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

Copy `.env.example` to `.env`. The OpenAI key is read from `../visual-builder/.env` unless `OPENAI_API_KEY` is set. The Langfuse keys are optional; use a separate Langfuse project from the visual builder's, so their traces do not mix.

To look at it with the visual builder's web app, run in `visual-builder/`:
`VB_PORT=5520 VB_WEB_PORT=5175 npm run dev:web`

Its new-project dialog must be on **Carousel**; a single post is refused.

## What a chat message may carry (`POST /api/chat`)

- `platform`: `linkedin`, `instagram` or another of `workspace/platforms.json`
- `slides`: 4 to 10; left out, the agent decides
- `research`: `"off"` for no web search in this run
- `files`: ids of documents uploaded before with `POST /api/projects/:id/sources` (form field `file`; PDF, plain text or Markdown)

Web search is switched off for everyone in `workspace/models.json` (`search.enabled`). A run stops at $1.00.

A finished run leaves in the project folder: `source/storyline.json` and `.md`, `source/facts.json`, `source/source.json`, `source/handover.md`, each search as `source/research-N.json`, and `source/style.json` (the style sheet of the picked look). All slides in one picture: `concepts/<look>/all-slides.png`.

Background on the two agents, written for the visual builder: `../visual-builder/docs/`.
