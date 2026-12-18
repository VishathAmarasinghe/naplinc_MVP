import "./loadEnv";
import { createDefaultAgent2Deps, executeDeepReader } from "../index";
import { integrationContext } from "./integrationContext";
import {
  prisma,
  fetchFirstDocumentIdWithChunks,
  fetchFirstChunkMetadataForDocument,
} from "./planFixtures";
import { assert, logSection } from "./testAssert";

function getSectionId(meta: unknown): string | null {
  if (!meta || typeof meta !== "object") return null;
  const m = meta as Record<string, unknown>;
  if (typeof m.section_id === "string") return m.section_id;
  if (typeof m.sectionId === "string") return m.sectionId;
  return null;
}

function getSectionTitle(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const m = meta as Record<string, unknown>;
  return typeof m.section_title === "string" ? m.section_title : "";
}

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/deepReader.tool.integration.spec.ts
 */
export async function runDeepReaderIntegrationSpecs(): Promise<void> {
  const deps = createDefaultAgent2Deps();
  const { workspaceId, planId } = integrationContext;

  logSection("DR0 fixture document");
  const documentId = await fetchFirstDocumentIdWithChunks(prisma, planId, workspaceId);
  if (!documentId) {
    console.warn("[skip] No documents with chunks — cannot run deepReader DB tests.");
    return;
  }

  const firstChunk = await fetchFirstChunkMetadataForDocument(prisma, documentId);
  assert(firstChunk !== null, "chunk exists");

  logSection("DR1 selector — prefer section_id");
  const sid = getSectionId(firstChunk.metadataJson);
  if (sid) {
    const dr = await executeDeepReader(
      {
        workspace_id: workspaceId,
        plan_id: planId,
        document_id: documentId,
        selector: { type: "section_id", section_id: sid },
        options: { max_chars: 12000, append_chunk_summaries: false },
      },
      deps
    );
    assert(dr.success === true, "section_id path");
    if (dr.success) assert(dr.text.length > 0, "non-empty text");
  }

  logSection("DR1b selector — title_contains when title metadata exists");
  const title = getSectionTitle(firstChunk.metadataJson);
  if (!sid && title.length >= 3) {
    const sub = title.slice(0, Math.min(12, title.length));
    const drb = await executeDeepReader(
      {
        workspace_id: workspaceId,
        plan_id: planId,
        document_id: documentId,
        selector: { type: "title_contains", substring: sub, case_insensitive: true },
        options: { max_chars: 12000 },
      },
      deps
    );
    if (!drb.success) {
      console.warn("title_contains did not resolve:", drb);
    }
  }

  logSection("DR2 wrong document id");
  const dr2 = await executeDeepReader(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      document_id: "00000000-0000-4000-8000-000000000077",
      selector: { type: "section_id", section_id: "x" },
    },
    deps
  );
  assert(dr2.success === false && dr2.code === "NO_CHUNKS", "no chunks");

  logSection("DR3 bogus section on real document");
  const dr3 = await executeDeepReader(
    {
      workspace_id: workspaceId,
      plan_id: planId,
      document_id: documentId,
      selector: { type: "section_id", section_id: "__nonexistent_section_id__" },
    },
    deps
  );
  assert(dr3.success === false && dr3.code === "SECTION_NOT_FOUND", "missing section");
}

if (require.main === module) {
  runDeepReaderIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\ndeepReader integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
