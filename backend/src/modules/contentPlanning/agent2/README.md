# Content planning Agent2 tools

Implements the tool contracts in `docs/CONTENT_PLANNING_TOOLS_IMPLEMENTATION_SPEC.md`, one file per tool under `tools/`.

**Behavior (inputs, steps, outputs, DB/LLM):** see `AGENT2_TOOLS_REFERENCE.md`.

## Tools

| File | Execute function |
|------|------------------|
| `sourceNormalize.tool.ts` | `executeSourceNormalize` |
| `documentLoader.tool.ts` | `executeDocumentLoader` (needs Prisma for uploads) |
| `structureExtractor.tool.ts` | `executeStructureExtractor` |
| `semanticChunker.tool.ts` | `executeSemanticChunker` |
| `chunkScorer.tool.ts` | `executeChunkScorer` (async; pass `createDefaultAgent2Deps()` for OpenAI **embedding** intent vs user context, or `options.mode: heuristic_only`) |
| `chunkEmbeddingWriter.tool.ts` | `executeChunkEmbeddingWriter` |
| `chunkSummarizer.tool.ts` | `executeChunkSummarizer` |
| `sectionAggregator.tool.ts` | `executeSectionAggregator` |
| `globalSynthesizer.tool.ts` | `executeGlobalSynthesizer` |
| `knowledgeRetriever.tool.ts` | `executeKnowledgeRetriever` |
| `documentOverview.tool.ts` | `executeDocumentOverview` |
| `deepReader.tool.ts` | `executeDeepReader` |
| `formatDecision.tool.ts` | `executeFormatDecision` |

## Testing without the full app

- **Pure tools** (no DB/API): run `npx ts-node src/modules/contentPlanning/agent2/runAllToolSpecs.ts` from `backend/` (or compile and run).
- **LLM / DB tools**: inject `createDefaultAgent2Deps()` from `llm.ts` and call the executor with a real `planId` / seeded chunks.
- **Per-tool integration specs** (real DB + OpenAI, runnable separately): see `tool-integration/README.md` and `npm run test:agent2:integration` (run all) or `test:agent2:integration:*` in `backend/package.json`.

## Persistence

- Chunk embeddings: existing `plan_knowledge_chunks.embedding` JSON + metadata columns (same as legacy planner).
- Chunk summaries: `plan_knowledge_chunk_summaries` (Prisma `PlanKnowledgeChunkSummary`).
- Document model JSON: `plan_knowledge_documents.documentModelJson`.

Apply schema with `npx prisma migrate dev` or `prisma db push` after pulling.

## Dependencies

Use `createDefaultAgent2Deps()` for OpenAI embeddings + chat + Prisma. Requires `OPENAI_API_KEY` for LLM tools and embedding writer.

## Document Intelligence agent (LangChain)

- **`runDocumentIntelligencePipeline`** (`documentIntelligence.pipeline.ts`) — sequential pipeline only (no graph); call directly from services/tests.
- **`createDocumentIntelligenceAgent`** (`documentIntelligence.agent.ts`) — LangChain `createAgent` + `tool()` with one tool that runs that pipeline; ReAct-style tool calling over `ChatOpenAI`.
- **`createDocumentIntelligenceRunTool`** (`documentIntelligence.tools.ts`) — `DynamicTool` JSON wrapper if you bind tools manually.

Higher-level **LangGraph orchestration** (multi-agent routing) can wrap these later without changing the agent API.
