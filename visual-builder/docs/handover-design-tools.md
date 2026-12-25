# Handover: visual builder design tools and templates

*Written 2026-12-25 for the next session. Read this first, then `design-tools-and-templates-plan.md` (the approved plan) and `template-index.md`.*

## Where to work

| Work | Folder (inside `Web Apps/`) | Branch |
| --- | --- | --- |
| **Visual builder** (this) | `naplinc-vb-design-tools/visual-builder` | `vb/design-tools`, pushed to GitHub, not merged into `main` |
| **Carousel maker** | `naplinc Main App` | `carousel/phase-3` |

Both are the same Git project: the first folder is a worktree of the second. Each session stays in its own folder. The worktree holds only `visual-builder`, `carousel_BE`, `scripts` and the files at the top level. Read the carousel editor (`carousel_maker_frontend`) with `git show main:carousel_maker_frontend/...`. Take carousel code only from committed state.

## What is done

1. **Shared design base.** `schema` (in part), `ops`, `renderer`, `converter` and `measure` come from `carousel_BE` at 1328729, with 83 fonts, palettes, patterns and decorations. All 577 saved designs (817 pages) draw exactly as before.
2. **72 post templates** in `templates/`, all `ready_to_publish`. See them all in `templates/overview.jpg`. At least 5 per style; all 42 structures of `skills/middle-types` are used. Layouts and drawings are our own; the words are ours, with Naplinc / @naplinc as author, which a user's name replaces.
3. **Search index** in Qdrant, collection `post_templates`, 72 entries, kept in line with `status` in `info.json`. First measure: 29 of 30 searches right in the first three (goal 27). The one miss had an unclear description; it was rewritten.
4. **Server:** `GET /api/templates`, `POST /api/templates/sync`, `POST /api/templates/search`.

Commits: d9b1702 (base and templates), a694abc (merge of main), 3d6a56e (index).

## What is not done

- **The app shows none of this yet.** No gallery, no design panels, and the agents do not use templates.
- Phase 1 rest: `checks`, `store`, `assets` and part of `schema` are still the visual builder's own versions.
- Each template has one layout; the plan allowed up to three (few or many points).
- `carousel_BE` changed `ops` and `schema` again after 1328729 (in 1456b7e); those changes are not taken over.
- The numbers in the data templates are samples. The photo recap and the funnel do not say so on the page.
- Photo templates show drawn figures where a photo belongs.

## Next: the gallery (plan section 5.5 and phase 3c), no paid runs

The owner said yes to starting it. Suggested order:

1. **Server:** gallery list and pictures, and "new post from a template". Model: `carousel_BE/apps/server/src/routes/useTemplate.ts`. `templateToDesign()` in `packages/templates` already makes an editable post; always pass `author`.
2. **App:** a gallery with style and density filters and search by words. Model: `carousel_maker_frontend/components/carousel/template-gallery.tsx`. Same kind of UI as the carousel editor (icon strip and one panel, plan section 4), built with this app's shadcn/ui. Text search asks OpenAI for one small embedding each time; filters are free.
3. **Show the owner**, then "take only its look" and "take its layout too", with before and after. That needs `fill.ts` and `match.ts` from `carousel_BE/packages/templates`, adapted to posts.

After that: design panels (phase 2), agents (phase 4, paid), chat and cleaning up (phase 5).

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

Run the tests in three parts at once: `packages/agent`; the shared packages; `apps scripts` and the rest. Under load a few picture tests hit the 5-second limit; run them again alone before calling them broken.

**Adding a template:** copy a folder in `templates/`, delete the `id` line and set `status` to `draft`. Colours and fonts only in `theme`; every replaceable text needs a `data-name` and a place in `slots` with its `max`. Then `npm run templates`, and publish by status.

## Rules from the owner

- Ask before every paid run and say what it costs. Budget for the whole plan: $2.50; so far well under one cent.
- Only the luna models, never sol or terra.
- Fix agent quality in prompts and skills first, with little new code. The owner reads new prompts before the first paid run.
- Commit and push only when asked.
- Samples and Canva give style, structure and density only. No copies.
- Leave the carousel's work, its uncommitted files and its `carousel_templates` collection alone.
- Write to the owner in simple, short English, and show the result before going on to the next phase.
