/**
 * Lightweight assertions for Agent2 tools (no Jest). Run: npx ts-node ... or wire into CI.
 */
import { executeSourceNormalize } from "./tools/sourceNormalize.tool";
import { executeStructureExtractor } from "./tools/structureExtractor.tool";
import { executeSemanticChunker } from "./tools/semanticChunker.tool";
import { executeChunkScorer } from "./tools/chunkScorer.tool";

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

export async function runAgent2PureToolSpecs(): Promise<void> {
  const n = executeSourceNormalize({
    notes: "Hello world",
    urls: ["https://example.com"],
    uploadedFileIds: ["asset-1"],
  });
  assert(n.sources.length >= 2, "source normalize should yield notes + url + file");
  assert(n.errors.length === 0, "no url errors for example.com");

  const long = "# Title A\n\nbody one\n\n## Title B\n\nbody two here with more text.";
  const st = executeStructureExtractor({ text: long });
  assert(st.sections.length >= 1, "structure sections");

  const ch = executeSemanticChunker({
    text: long,
    sections: st.sections,
  });
  assert(ch.chunks.length >= 1, "semantic chunks");

  const sc = await executeChunkScorer(
    {
      chunks: ch.chunks,
      text: long,
      user_context: { topic: "Title", goal: "test" },
      options: { mode: "heuristic_only" },
    }
  );
  assert(sc.selected_chunk_ids.length >= 1, "scorer selects");
}

if (require.main === module) {
  runAgent2PureToolSpecs()
    .then(() => console.log("agent2 tool specs: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
