# agentsV2 — Infographic Pipeline

Multi-agent infographic generation: semantic intent → layout plan → spatial patches → validator → renderer.

## Phases

| Phase | Status |
|-------|--------|
| 1 — Strategy Agent | Done |
| 2 — Layout Planner | Done |
| 3 — Section Compiler + Patch Engine | Done |
| 4 — Validator Engine + Pipeline Hardening | Done |

## LangSmith tracing

Set in `inforgraphics_backend/.env` (see `.env.example`):

```env
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=lsv2_...
LANGSMITH_PROJECT=naplinc-infographics
```

Restart the API (`npm run dev`). On boot you should see `LangSmith: enabled (project: …)`.

Runs appear at [smith.langchain.com](https://smith.langchain.com) under that project. Filter by tag `agents-v2` or metadata `requestId` (matches the SSE `requestId` / pipeline run id).

## API

| Method | Path |
|--------|------|
| GET | `/api/agents-v2/health` |
| POST | `/api/agents-v2/strategy/run` |
| POST | `/api/agents-v2/layout/plan` |
| POST | `/api/agents-v2/pipeline/compile/run/stream` |
| POST | `/api/agents-v2/pipeline/compile/run/stream` |

## Validator Engine

Unified deterministic validation: `validateLayoutDocument({ document, mode: "section" | "full" })`.

Returns structured errors, warnings, and fix suggestions. Section-level retry + auto-recover integrated in compile orchestrator.
