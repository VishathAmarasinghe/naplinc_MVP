# Strategy Agent — Single SSE Full-Flow Test

Use this endpoint to test **prompt → multi-turn chat → locked blueprint → final spec** in **one** Server-Sent Events stream (Postman, curl, or any SSE client).

## Endpoint

| | |
|--|--|
| **Method** | `POST` |
| **URL** | `http://localhost:4100/api/agents-v2/strategy/session/run/stream` |
| **Query (optional)** | `compile=true` — after strategy, run post-design compile on the same stream |
| | `debugTokens=true` |
| **Headers** | `Content-Type: application/json` |
| **Body** | JSON (see below) |

## Request body

```json
{
  "topic": "Remote work vs office work",
  "audience": "LinkedIn HR leaders",
  "tone": "professional",
  "bullets": ["flexibility", "collaboration", "cost"],
  "canvasPreset": "linkedin_1_1",
  "messages": [
    "I want a LinkedIn infographic comparing remote work and office work",
    "Audience is HR leaders. Use a comparison section and keep it punchy with 4 sections max.",
    "Looks good. Finalize the blueprint."
  ],
  "autoFinalize": true
}
```

| Field | Required | Description |
|-------|----------|-------------|
| `messages` | **Yes** | User chat lines in order (1+). Simulates the full interview. |
| `topic` | No | Brief topic (defaults from first message if omitted). |
| `audience`, `tone`, `bullets`, `canvasPreset` | No | Passed into session brief. |
| `autoFinalize` | No | Default `true`. If still draft after all turns, lock via finalize. |

## Event sequence (strategy only)

1. `strategy.flow.started` — session created, `turnCount`
2. `strategy.session.started`
3. Per turn:
   - `strategy.turn.started` — `turnIndex`, `userMessage`
   - `run_started` / `intent.routed` (first turn only)
   - `assistant_delta` — streaming assistant text
   - `tool_call_*`, `blueprint.section.draft`, `blueprint.updated`
   - `strategy.turn.complete`
   - (on approve) `blueprint.locked`, `strategy.ready_to_generate`
4. `strategy.interview.complete` — **final** `blueprint`, `spec`, `brief`, `locked`
5. `strategy.flow.complete` — `phase: "interview"`

With `?compile=true`, compile events follow (`content.planned`, `post_design.ready`, `composition.document.ready`, `run_finished`, then `strategy.flow.complete` with `phase: "compile"`).

## Postman

1. New request → **POST** → URL above.
2. Body → **raw** → **JSON** (example above).
3. Send and wait (may take 1–3 minutes with LLM).
4. In the response body, search for:
   - `strategy.interview.complete` — full strategy output
   - `blueprint.locked` — lock confirmation

Increase Postman request timeout if the stream times out.

## curl

```bash
curl -N -X POST "http://localhost:4100/api/agents-v2/strategy/session/run/stream" \
  -H "Content-Type: application/json" \
  -d '{
    "topic": "AI skills for founders",
    "canvasPreset": "linkedin_1_1",
    "messages": [
      "I want an infographic about AI skills every founder needs",
      "Recommend a LinkedIn structure with stats and a short process section",
      "Finalize please"
    ]
  }'
```

Strategy + compile:

```bash
curl -N -X POST "http://localhost:4100/api/agents-v2/strategy/session/run/stream?compile=true" \
  -H "Content-Type: application/json" \
  -d '{ "topic": "Solar panels", "messages": ["Infographic for homeowners", "Educational with steps", "Finalize"] }'
```

## Prerequisites

- API running: `npm run dev` in `inforgraphics_backend`
- `OPENAI_API_KEY` set (otherwise fallback blueprint is used)

## Terminal CLI (no API server)

Run the same strategy logic directly from the shell:

```bash
cd inforgraphics_backend
npm run strategy:cli
```

One prompt to start (the LLM decides whether to ask questions or propose structure). Commands: `/finalize`, `/status`, `/quit`. Batch mode:

```bash
npm run strategy:cli -- --no-auto-finalize \
  -t "AI skills for founders" \
  -m "I want an infographic about AI skills every founder needs" \
  -m "Educate founders on LinkedIn, 5 skills as grid cards, punchy hook" \
  -m "Finalize the blueprint" \
  --out ./strategy-result.json
```

## Related endpoints (multi-request)

| Endpoint | Use |
|----------|-----|
| `POST .../session/start` | JSON only — get `sessionId` |
| `POST .../session/:id/message/stream` | One chat turn per request |
| `POST .../session/:id/finalize` | JSON final blueprint/spec |
| `POST .../strategy/run/stream` | One-shot strategy (no chat) |
