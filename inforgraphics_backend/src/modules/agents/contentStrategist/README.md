# Content Strategist (Agent 1)

LangChain ReAct agent that produces a **ContentPlan** (schema v2) for Agent 2 body composition.

## Output

- **`ContentPlan`** — copy + `layoutIntent` + optional `templateHints` per section (header / body / footer bands)
- **`StrategistHandoff`** — legacy bridge for grid layout compiler until Phase R2

## API

- `POST /api/content-strategist/run` — blocking JSON (`contentPlan` + `handoff`)
- `POST /api/content-strategist/run/stream` — SSE live tool calls + tokens
- `POST /api/projects/:id/generate` — persists `contentPlan` on project

### SSE event types

| type | Meaning |
|------|---------|
| `run_started` | Run began |
| `assistant_delta` | Streaming model text |
| `tool_call_started` / `tool_call_completed` | Catalog / routing tools |
| `content.planned` | Valid `finalize_content_plan` (section counts) |
| `handoff_complete` | Final `contentPlan` + bridged `handoff` |
| `run_finished` | Done (`warning`, `usedFallback`) |
| `error` | Fatal error |

## Tests

```bash
npm run test:content-plan
npm run test:catalog-tools
```

System prompt: `prompts/contentStrategist.system.md` (keep in sync with `docs/infographics/agents/AGENT1_CONTENT_STRATEGIST_PROMPT.md`).
