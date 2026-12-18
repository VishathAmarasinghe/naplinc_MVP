import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeChunkScorer,
  executeSemanticChunker,
  executeStructureExtractor,
} from "../index";
import { assert, logSection } from "./testAssert";

const DOC = `# AI Strategy

We discuss machine learning and hiring for technical teams.

## Hiring

Focus on culture fit and async communication patterns.
`;

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/chunkScorer.tool.integration.spec.ts
 */
export async function runChunkScorerIntegrationSpecs(): Promise<void> {
  const st = executeStructureExtractor({ text: DOC });
  const chunks = executeSemanticChunker({ text: DOC, sections: st.sections });
  const deps = createDefaultAgent2Deps();

  logSection("R1 embedding_intent + user_context (OpenAI)");
  const r1 = await executeChunkScorer(
    {
      chunks: chunks.chunks,
      text: DOC,
      user_context: { topic: "AI Strategy", goal: "LinkedIn", query: "hiring" },
    },
    deps
  );
  assert(r1.selected_chunk_ids.length >= 1, "selection non-empty");
  assert(r1.scores.length === chunks.chunks.length, "score per chunk");
  if (r1.selection_reason.includes("mode=embedding_intent")) {
    assert(
      r1.scores.every((s) => typeof s.signals.embedding_similarity === "number"),
      "embedding signals present"
    );
  }

  logSection("R2 topPercent (embedding)");
  const r2 = await executeChunkScorer(
    {
      chunks: chunks.chunks,
      text: DOC,
      user_context: { topic: "x", goal: "y" },
      options: { topPercent: 0.5 },
    },
    deps
  );
  assert(r2.selected_chunk_ids.length >= 1, "still selects some");

  logSection("R3 empty chunks edge");
  const r3 = await executeChunkScorer({
    chunks: [],
    text: "",
    user_context: {},
  });
  assert(r3.selected_chunk_ids.length === 0, "no chunks => no selection");

  logSection("R4 heuristic_only (no embedding API)");
  const r4 = await executeChunkScorer({
    chunks: chunks.chunks,
    text: DOC,
    user_context: { topic: "AI Strategy", query: "hiring" },
    options: { mode: "heuristic_only" },
    deps,
  });
  assert(r4.selection_reason.includes("heuristic_only"), "keyword mode");
  assert(r4.selected_chunk_ids.length >= 1, "heuristic selects");
}

if (require.main === module) {
  runChunkScorerIntegrationSpecs()
    .then(() => console.log("\nchunkScorer integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
