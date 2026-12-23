# Carousel backend

Backend of the new carousel generator. It started on 2026-12-23 as a copy of the `visual-builder` backend and is developed separately from it: a fix made in one is not in the other. It still behaves like the visual builder; the carousel changes come next.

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
| `npm run scenarios` | Scenario runner |
| `npm run sync-assets` | Copy icons and fetch fonts into `workspace/`; run it once after a fresh checkout |
| `npm run templates` | Check the carousel templates, draw their previews, build `templates/catalog.json` |

Copy `.env.example` to `.env`. The OpenAI key is read from `../visual-builder/.env` unless `OPENAI_API_KEY` is set. The Langfuse keys are optional; use a separate Langfuse project from the visual builder's, so their traces do not mix.

To look at it with the visual builder's web app, run in `visual-builder/`:
`VB_PORT=5520 VB_WEB_PORT=5175 npm run dev:web`

The files in `docs/` were copied from the visual builder and describe the code as it was then.
