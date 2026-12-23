# Layout Planner (Phase 2)

4-stage hybrid pipeline: **Input Processor → Light LLM Spatial Reasoning → Rule Engine → Blueprint Generator**.

Consumes `SemanticLayoutSpec` + `IntentRoute` and outputs `SpatialBlueprint` with root zones, nested bands, visual weight, and scan flow. No components, cards, or text nodes.

## API

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/agents-v2/layout/plan` | Plan layout from spec |
| POST | `/api/agents-v2/layout/plan/stream` | SSE with `layout.zone.draft` + `layout.plan.ready` |
| POST | `/api/agents-v2/pipeline/plan/run` | Brief → spec → blueprint |
| POST | `/api/agents-v2/pipeline/plan/run/stream` | Full pipeline SSE |

## Env

- `LAYOUT_PLANNER_MODEL` (default `gpt-4o-mini`)
- `LAYOUT_PLANNER_RECURSION_LIMIT` (default `12`)

## Tests

```bash
npm run test:agents-v2
```
