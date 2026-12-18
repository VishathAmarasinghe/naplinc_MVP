# Agent2 tool integration specs

Runnable checks against **real** `DATABASE_URL`, **`OPENAI_API_KEY`** (for LLM + embedding tools), and default workspace/plan/asset IDs (overridable via env).

## Defaults (override with env)

| Env | Default |
|-----|---------|
| `AGENT2_TEST_WORKSPACE_ID` | `80dde395-28a5-4ab6-8a06-9a25da80be32` |
| `AGENT2_TEST_PLAN_ID` | `8b48a590-1d26-4ab9-8c76-8fc00d1e476e` |
| `AGENT2_TEST_ASSET_ID` | `5b21e90c-745a-4428-a8fe-6510bc02d600` |

## Run from `backend/`

```bash
cd backend
npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/<file>.ts
```

### One file per tool

| File | Tool |
|------|------|
| `sourceNormalize.tool.integration.spec.ts` | `executeSourceNormalize` |
| `documentLoader.tool.integration.spec.ts` | `executeDocumentLoader` |
| `structureExtractor.tool.integration.spec.ts` | `executeStructureExtractor` |
| `semanticChunker.tool.integration.spec.ts` | `executeSemanticChunker` |
| `chunkScorer.tool.integration.spec.ts` | `executeChunkScorer` |
| `chunkEmbeddingWriter.tool.integration.spec.ts` | `executeChunkEmbeddingWriter` (writes DB) |
| `chunkSummarizer.tool.integration.spec.ts` | `executeChunkSummarizer` |
| `sectionAggregator.tool.integration.spec.ts` | `executeSectionAggregator` |
| `globalSynthesizer.tool.integration.spec.ts` | `executeGlobalSynthesizer` |
| `knowledgeRetriever.tool.integration.spec.ts` | `executeKnowledgeRetriever` |
| `documentOverview.tool.integration.spec.ts` | `executeDocumentOverview` |
| `deepReader.tool.integration.spec.ts` | `executeDeepReader` |
| `formatDecision.tool.integration.spec.ts` | `executeFormatDecision` |

### Run everything (slow)

```bash
npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/runAll.tool.integration.spec.ts
```

## npm shortcuts

See `package.json` scripts: `test:agent2:integration`, `test:agent2:integration:*`.

## Notes

- `.spec.ts` files are excluded from `tsc` build but are valid for `ts-node`.
- `chunkEmbeddingWriter` **updates** `plan_knowledge_chunks.embedding` — run on a dev DB.
- If a plan has no chunks, DB-heavy tests log `[skip]` or warn and continue where possible.
- Broader manual scenarios: `TOOL_TESTING_GUIDE.md` (parent `agent2/` folder).
