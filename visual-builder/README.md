# Visual builder (R&D prototype)

Local agentic visual builder for LinkedIn single posts and carousels. TypeScript end to end.

## Commands (run from `visual-builder/`)

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Hono server (127.0.0.1:8787) and the Vite web app (5173) |
| `npm test` | Unit tests (Vitest); excludes `*.live.test.ts` |
| `npm run test:live` | Tests that call OpenAI (cost money) |
| `npm run test:e2e` | Playwright browser tests |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run scenarios` | Scenario runner |
| `npm run import-library` | Import reference library items |
| `npm run sync-assets` | Copy icons and fonts into `workspace/` |

Copy `.env.example` to `.env` and set `OPENAI_API_KEY` and `VB_WORKSPACE` (default `./workspace`).

See `specs/README.md` for the build specs and `docs/architecture.md` for the design.
