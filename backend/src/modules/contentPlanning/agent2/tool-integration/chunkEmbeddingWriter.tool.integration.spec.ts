import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeChunkEmbeddingWriter,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { integrationContext } from "./integrationContext";
import {
  fetchChunkIdsForPlan,
  countChunksWithEmbedding,
  prisma,
} from "./planFixtures";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/chunkEmbeddingWriter.tool.integration.spec.ts
 *
 * Writes embeddings to DB — uses OpenAI + DATABASE_URL.
 */
export async function runChunkEmbeddingWriterIntegrationSpecs(): Promise<void> {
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

  const { workspaceId, planId } = integrationContext;

  logSection("E0 prerequisite — chunks exist");
  const chunkIds = await fetchChunkIdsForPlan(prisma, planId, workspaceId, 5);
  if (!chunkIds.length) {
    console.warn("[skip] No plan_knowledge_chunks for this plan/workspace — ingest documents first.");
    return;
  }

  logSection("E1 embed subset");
  const subset = chunkIds.slice(0, Math.min(3, chunkIds.length));
  const out1 = await executeChunkEmbeddingWriter(
    {
      plan_id: planId,
      workspace_id: workspaceId,
      chunk_ids: subset,
      options: { skip_if_version_matches: false },
    },
    deps
  );
  assert(out1.updated.length > 0 || out1.skipped.length > 0 || out1.failed.length > 0, "some outcome");
  assert(out1.embedding_model.length > 0, "embedding_model set");

  logSection("E2 idempotent skip");
  const out2 = await executeChunkEmbeddingWriter(
    {
      plan_id: planId,
      workspace_id: workspaceId,
      chunk_ids: subset,
      options: { skip_if_version_matches: true },
    },
    deps
  );
  assert(
    out2.skipped.some((s) => s.reason === "already_version") || out2.updated.length > 0,
    "second run skips or updates"
  );

  logSection("E3 wrong plan id — chunks skipped not_found");
  const fakePlan = "00000000-0000-4000-8000-000000000001";
  const out3 = await executeChunkEmbeddingWriter(
    {
      plan_id: fakePlan,
      workspace_id: workspaceId,
      chunk_ids: subset,
      options: { skip_if_version_matches: false },
    },
    deps
  );
  assert(out3.skipped.every((s) => s.reason === "not_found"), "wrong plan => not_found");

  logSection("E4 random uuid");
  const out4 = await executeChunkEmbeddingWriter(
    {
      plan_id: planId,
      workspace_id: workspaceId,
      chunk_ids: ["00000000-0000-4000-8000-000000000002"],
      options: { skip_if_version_matches: false },
    },
    deps
  );
  assert(out4.skipped.some((s) => s.reason === "not_found"), "random id skipped");

  const withEmb = await countChunksWithEmbedding(prisma, planId, workspaceId);
  console.log(`chunks with embedding in plan: ${withEmb}`);
}

if (require.main === module) {
  runChunkEmbeddingWriterIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\nchunkEmbeddingWriter integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
