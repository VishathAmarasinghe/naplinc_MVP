import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeKnowledgeRetriever,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { integrationContext } from "./integrationContext";
import { prisma } from "./planFixtures";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/knowledgeRetriever.tool.integration.spec.ts
 */
export async function runKnowledgeRetrieverIntegrationSpecs(): Promise<void> {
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

  logSection("K1 topic query");
  const k1 = await executeKnowledgeRetriever(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      query: "strategy hiring leadership content",
      top_k: 8,
      options: { min_similarity: 0.05, include_summary: true },
    },
    deps
  );
  assert(k1.query_embedding_meta.dim > 0, "query embedded");
  console.log("hits:", k1.hits.length, "empty_reason:", k1.empty_reason);

  logSection("K2 wrong plan — no rows");
  const k2 = await executeKnowledgeRetriever(
    {
      workspace_id: workspaceId,
      plan_id: "00000000-0000-4000-8000-000000000099",
      query: "anything",
      top_k: 5,
    },
    deps
  );
  assert(k2.empty_reason === "NO_EMBEDDINGS", "no chunks for fake plan");

  logSection("K3 impossible similarity threshold");
  const k3 = await executeKnowledgeRetriever(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      query: "zzzznonmatchingzzzz",
      top_k: 5,
      options: { min_similarity: 0.999 },
    },
    deps
  );
  if (k3.hits.length === 0) {
    assert(
      k3.empty_reason === "FILTER_OR_THRESHOLD" || k3.empty_reason === "NO_EMBEDDINGS",
      "empty with strict threshold or no data"
    );
  }

  logSection("K4 top_k clamp high");
  const k4 = await executeKnowledgeRetriever(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      query: "the",
      top_k: 500,
    },
    deps
  );
  assert(k4.hits.length <= 50, "top_k capped at 50");
}

if (require.main === module) {
  runKnowledgeRetrieverIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\nknowledgeRetriever integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
