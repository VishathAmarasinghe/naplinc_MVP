import "./loadEnv";
import { createDefaultAgent2Deps, executeDocumentOverview } from "../index";
import { integrationContext } from "./integrationContext";
import { prisma } from "./planFixtures";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/documentOverview.tool.integration.spec.ts
 */
export async function runDocumentOverviewIntegrationSpecs(): Promise<void> {
  const deps = createDefaultAgent2Deps();

  const { workspaceId, planId } = integrationContext;

  logSection("O1 full overview");
  const o1 = await executeDocumentOverview(
    { workspace_id: workspaceId, plan_id: planId, options: { max_documents: 50 } },
    deps
  );
  assert(Array.isArray(o1.documents), "documents array");
  for (const d of o1.documents) {
    assert(d.document_id.length > 0, "document_id");
    assert(d.embedding_stats.chunk_total >= 0, "chunk_total");
  }
  console.log("document count:", o1.documents.length, "truncated:", o1.documents_truncated);

  logSection("O2 max_documents cap");
  const o2 = await executeDocumentOverview(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      options: { max_documents: 1, include_strategic_signals: true, include_embedding_stats: true },
    },
    deps
  );
  assert(o2.documents.length <= 1, "at most one doc");
  if (o1.documents.length > 1) {
    assert(o2.documents_truncated === true, "truncation flag when more exist");
  }

  logSection("O3 empty plan id edge");
  const o3 = await executeDocumentOverview(
    {
      workspace_id: workspaceId,
      plan_id: "00000000-0000-4000-8000-000000000088",
      options: { max_documents: 10 },
    },
    deps
  );
  assert(o3.documents.length === 0, "unknown plan likely empty");
}

if (require.main === module) {
  runDocumentOverviewIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\ndocumentOverview integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
