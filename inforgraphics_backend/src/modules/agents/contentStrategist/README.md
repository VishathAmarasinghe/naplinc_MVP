# Content Strategist (Agent 1)

LangChain ReAct agent that produces a **Strategist Handoff Package** for Agent 2.

## Layout

```
contentStrategist/
  agent.ts                 # createAgent + tool wiring
  runContentStrategist.ts  # invoke + fallback
  extractHandoff.ts        # parse finalize tool / assistant JSON
  fallback.ts              # deterministic handoff without LLM
  deps.ts                  # per-run mutable context
  types.ts
  contentStrategist.routes.ts
  prompts/
    contentStrategist.system.md   # system prompt (sync with docs/)
    loadSystemPrompt.ts
  schemas/
    strategistHandoff.schema.ts   # Zod contract
  services/
    colorPresets.service.ts
    fontCombos.service.ts
    iconsClient.service.ts
  tools/                   # one file per tool
    listColorPresets.tool.ts
    selectColorPreset.tool.ts
    listFontCombos.tool.ts
    selectFontCombo.tool.ts
    suggestIcons.tool.ts
    finalizeStrategistHandoff.tool.ts
    index.ts
```

## API

- `POST /api/content-strategist/run` — blocking JSON response
- `POST /api/content-strategist/run/stream` — **SSE** live tool calls + assistant tokens + final handoff
- `POST /api/projects/:id/generate/handoff` — same body, persists project title/brief

### curl — blocking run

```bash
curl -s -X POST http://localhost:4100/api/content-strategist/run \
  -H "Content-Type: application/json" \
  -d '{"topic":"AI layout engines for LinkedIn","audience":"B2B marketers"}' | jq .
```

### curl — live stream (SSE)

```bash
curl -N -X POST http://localhost:4100/api/content-strategist/run/stream \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{"topic":"AI layout engines for LinkedIn","audience":"B2B marketers"}'
```

Pretty-print each event:

```bash
curl -N -X POST http://localhost:4100/api/content-strategist/run/stream \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{"topic":"AI layout engines for LinkedIn","audience":"B2B marketers"}' \
  | while IFS= read -r line; do
      case "$line" in
        data:*)
          echo "$line" | sed 's/^data: //' | jq -c '.type, .toolName?, .text?, .warning?' 2>/dev/null || echo "$line"
          ;;
      esac
    done
```

### SSE event types

| type | Meaning |
|------|---------|
| `run_started` | Run began |
| `assistant_delta` | Streaming model text |
| `tool_call_started` | Tool invoked (+ optional `inputPreview`) |
| `tool_call_completed` | Tool result preview |
| `tool_call_error` | Tool failed |
| `handoff_complete` | Final `StrategistHandoff` JSON |
| `run_finished` | Done (`warning`, `usedFallback`) |
| `error` | Fatal error |

## Environment

- `OPENAI_API_KEY` — required for LLM (otherwise fallback handoff)
- `LLM_MODEL` — default `gpt-4o-mini`
- `ICON_SERVER_BASE_URL` — default `http://localhost:4000`
- `CONTENT_STRATEGIST_RECURSION_LIMIT` — default `28`

Catalog JSON is read from `inforgraphics_frontend/public/` when the monorepo layout is present.
