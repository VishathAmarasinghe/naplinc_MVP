# Body Composer (Agent 2 — Phase R2)

Designs **body HTML/CSS** from a **ContentPlan** using real template fragments (`preview_*` tools), then outputs **`PostDesignSpec`** and composed iframe document.

## API

- `POST /api/body-composer/run` — `{ contentPlan }` → `{ postDesign, document, usedFallback }`
- `POST /api/body-composer/run/stream` — SSE tool events + `composition.document.ready`

## Pipeline

`agents-v2` full compile (`POST /api/agents-v2/pipeline/compile/run/stream`) uses **PostDesign** by default:

1. Content Strategist → `ContentPlan`
2. Body Composer → `PostDesignSpec` + `compose_post_document`
3. SSE `composition.document.ready` → frontend `htmlCanvasSessionStore.setHtmlCss`

Legacy grid compile was removed in Phase R4. All pipelines use post-design → iframe HTML.

## Tests

```bash
npm run test:body-composer
```

Prompt: `prompts/bodyComposer.system.md`
