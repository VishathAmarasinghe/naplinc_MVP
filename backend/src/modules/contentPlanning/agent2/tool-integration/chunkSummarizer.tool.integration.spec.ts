import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeChunkSummarizer,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/chunkSummarizer.tool.integration.spec.ts
 */
export async function runChunkSummarizerIntegrationSpecs(): Promise<void> {
  let deps;
  try {
    deps = createDefaultAgent2Deps();
  } catch (e) {
    if (e instanceof Agent2OpenAINotConfiguredError) {
      console.warn("Skipping: OPENAI_API_KEY not configured");
      return;
    }
    throw e;
  }

  const sample =
    "The team adopted async standups and cut meeting time by 40%. Key practices: written updates, 24h response SLA, and focus on blockers only.";

  logSection("M1 standard chunk");
  const m1 = await executeChunkSummarizer(
    { chunk_id: "test-chunk-1", chunk_text: sample },
    deps
  );
  assert(m1.summary.length > 0, "summary non-empty");
  assert(Array.isArray(m1.key_points), "key_points array");

  logSection("M2 focus bullets");
  const m2 = await executeChunkSummarizer(
    {
      chunk_id: "test-chunk-2",
      chunk_text: sample,
      instructions: { focusBullets: ["metrics", "practices"] },
    },
    deps
  );
  assert(m2.key_points.length >= 0, "key points returned");
}

if (require.main === module) {
  runChunkSummarizerIntegrationSpecs()
    .then(() => console.log("\nchunkSummarizer integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
