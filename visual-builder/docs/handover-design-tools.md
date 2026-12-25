# Handover: visual builder design tools and templates

*Written 2026-12-25 for the next session. Read this first, then `design-tools-and-templates-plan.md` (the approved plan) and `template-index.md`.*

> **Phase 2a is built, tested and on `main` (2026-12-25).** What was built, the choices made and the test results are in `handover-phase-2a.md`. **Phase 2b is built, tested and on `main`**: `handover-phase-2b.md`. **Phase 2c (charts and tables) is built, tested and on `main`**: `handover-phase-2c.md`.

## Where to work

| Work | Folder (inside `Web Apps/`) | Branch |
| --- | --- | --- |
| **Visual builder** (this) | `naplinc-vb-design-tools/visual-builder` | `vb/design-tools`, pushed and merged into `main` up to 2b |
| **Carousel maker** | `naplinc Main App` | `carousel/phase-3` |

Both are the same Git project: the first folder is a worktree of the second. Each session stays in its own folder. The worktree holds only `visual-builder`, `carousel_BE`, `scripts` and the files at the top level. Read the carousel editor (`carousel_maker_frontend`) with `git show main:carousel_maker_frontend/...`. Take carousel code only from committed state.

## What is done

1. **Shared design base.** `schema` (in part), `ops`, `renderer`, `converter` and `measure` come from `carousel_BE` at 1328729, with 83 fonts, palettes, patterns and decorations. All 577 saved designs (817 pages) draw exactly as before.
2. **72 post templates** in `templates/`, all `ready_to_publish`. See them all in `templates/overview.jpg`. At least 5 per style; all 42 structures of `skills/middle-types` are used. Layouts and drawings are our own; the words are ours, with Naplinc / @naplinc as author, which a user's name replaces.
3. **Search index** in Qdrant, collection `post_templates`, 72 entries, kept in line with `status` in `info.json`. First measure: 29 of 30 searches right in the first three (goal 27). The one miss had an unclear description; it was rewritten.
4. **Server:** `GET /api/templates`, `POST /api/templates/sync`, `POST /api/templates/search`.
5. **Gallery, part 1** (built 2026-12-25, waits for the owner's look). Icon strip and Templates panel (`apps/web/src/layout/SidePanel.tsx`, `apps/web/src/templates/`). Filters for style and amount of text, search by words on Enter, large preview, "Start with this". Server: `apps/server/src/routes/useTemplate.ts` (`GET /api/templates/gallery`, `POST /api/templates/gallery/search`, `GET /api/templates/:slug/picture`, `POST /api/templates/:slug/start`). The same wording is embedded once per server run; without the index the words themselves are compared.
6. **Start page** (built 2026-12-25 from the owner's approved prototype, `docs/prototypes/start-page.html`; waits for the owner's look). `apps/web/src/start/`: a box for the idea (makes a post named after it and sends it to the two agents), recent works with pictures, templates. The app always opens here; an open post has its own address (`#/p/<id>`), so reload keeps it and Back leads home. Server: `routes/recent.ts` (`GET /api/projects/recent`, `GET /api/projects/:id/picture`). The top bar has the Naplinc mark. **New work is a single post only:** the carousel choice is gone from the app; old carousels still open and the server still accepts them.

7. **New editor screen, phase 2a** (built 2026-12-25, on `main`). The whole canvas engine of the carousel editor for one page (`apps/web/src/editor/`), a bar over the post, the settings of the selected part at the left, a chat of 340px that can be dragged and closed. The Inspector and "Free move" are gone.

Commits: d9b1702 (base and templates), a694abc (merge of main), 3d6a56e (index).

## What is not done

- The agents do not use templates, and do not know the blocks `chart` and `table` (phase 4).
- In six data templates the chart follows its numbers (`"live": true` in their layout). In the other data templates the drawing does not; the gallery says which it is.
- Phase 1 rest: `checks`, `store`, `assets` and part of `schema` are still the visual builder's own versions.
- Each template has one layout; the plan allowed up to three (few or many points).
- `carousel_BE` changed `ops` and `schema` again after 1328729 (in 1456b7e); those changes are not taken over.
- The numbers in the data templates are samples. The photo recap and the funnel do not say so on the page.
- Photo templates show drawn figures where a photo belongs.

## Next: phase 2, design tools in the screen (no paid runs)

The owner changed the plan on 2026-12-25 (plan sections 4 and 7): no Brand panel; no Inspector column, its settings go to the left panel and a floating bar above the post; the chat starts at 340px; shapes, charts, tables, photo frames and grids are added. Three steps, and the owner looks after each: **2a** (done) the new screen with the whole canvas engine of the carousel editor, **2b** (done) look and adding, **2c** charts and tables. Plan section 4.5 is a checklist of 41 things the carousel editor can do; every one must work here (owner: "make sure we need all movings and things we had in carousel").

## Later, in phase 4: "Refer to a template" on the start page

The owner approved it in the prototype: a button in the start box opens a wide window with all templates; the post is then made like the chosen one. It is left out of the app until the agents can use a template (phase 4: new prompts, which the owner reads first, then a paid test with the price said before).

## The gallery, part 2 (plan section 5.5 and phase 3c), no paid runs

Only after the owner has looked at part 1: "take only its look", "take its layout too" with before and after, and starting with pasted text. That needs `fill.ts` and `match.ts` from `carousel_BE/packages/templates`, adapted to posts.

After that: agents (phase 4, paid), chat and cleaning up (phase 5).

## Running it

The visual builder may already run from the main folder on ports 8787 and 5173. Use other ports here (tried, works). From `visual-builder/`, in two terminals:

```sh
VB_PORT=8788 npx tsx --env-file="../../naplinc Main App/visual-builder/.env" apps/server/src/index.ts
VB_PORT=8788 VB_WEB_PORT=5174 npx vite --config apps/web/vite.config.ts
```

- This folder has no `.env`; the commands above read the one in the main folder. For the scripts, set `OPENAI_ENV_FILE` to that file.
- This folder has its own `workspace/`: the owner's saved posts are in the main folder's.
- Qdrant is the container `naplinc-carousel-qdrant` on port 6333, shared with the carousel maker.
- **A running server syncs the index when a template is saved.** A changed description is then embedded again, which costs a tiny amount.

| Command | What it does |
| --- | --- |
| `npm run templates` | Check all templates, draw previews (free) |
| `npm run templates:sync -- --dry-run` | What the index would change (free) |
| `npm run templates:measure -- --free` | Try the search without OpenAI |
| `npx tsx scripts/compare-renders.ts <main visual-builder folder> <part> <of>` | Prove that saved designs still look the same; run it in parts |
| `npx tsc -p tsconfig.json --noEmit` and `npx vitest run` | Types and tests |

The browser tests: `E2E_SLOT=1 npx playwright test chat canvas …` gives a run its own ports and workspace, so parts can run beside each other and beside the app. Two at once is the most this computer takes (8 cores); four made unit tests time out.

Run the unit tests in parts: `packages/agent`; the shared packages; `apps scripts` and the rest. Under load a few picture and Qdrant tests hit the 5-second limit; run them again alone before calling them broken.

The tests `drag-all`, `resize-all` and `export-same` try every part of all 72 templates. With `E2E_REAL_POSTS="<main visual-builder folder>/workspace"` they also take 20 of the owner's saved posts, and `working` takes six old carousels. They work on copies; nothing is written there. In zsh, a list of tests kept in a variable is taken as one name: use `bash`.

**Adding a template:** copy a folder in `templates/`, delete the `id` line and set `status` to `draft`. Colours and fonts only in `theme`; every replaceable text needs a `data-name` and a place in `slots` with its `max`. Then `npm run templates`, and publish by status.

## Rules from the owner

- Ask before every paid run and say what it costs. Budget for the whole plan: $2.50; so far well under one cent.
- Only the luna models, never sol or terra.
- Fix agent quality in prompts and skills first, with little new code. The owner reads new prompts before the first paid run.
- Commit and push only when asked.
- Samples and Canva give style, structure and density only. No copies.
- Leave the carousel's work, its uncommitted files and its `carousel_templates` collection alone.
- Write to the owner in simple, short English, and show the result before going on to the next phase.
