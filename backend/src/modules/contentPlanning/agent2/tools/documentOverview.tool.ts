import type { DocumentOverviewInput, DocumentOverviewOutput } from "../contracts";
import type { Agent2Deps } from "../deps";

type DocModelJson = {
  global_summary?: string;
  themes?: string[];
  strategic_signals?: string[];
  content_value?: string;
  sections?: { title?: string }[];
};

function parseDocModel(raw: unknown): DocModelJson {
  if (!raw || typeof raw !== "object") return {};
  return raw as DocModelJson;
}

/**
 * Catalog persisted document intelligence (spec §3.10).
 */
export async function executeDocumentOverview(
  input: DocumentOverviewInput,
  deps: Pick<Agent2Deps, "prisma">
): Promise<DocumentOverviewOutput> {
  const max = input.options?.max_documents ?? 50;
  const docs = await deps.prisma.planKnowledgeDocument.findMany({
    where: { workspaceId: input.workspace_id, planId: input.plan_id },
    take: max + 1,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      assetId: true,
      sourceType: true,
      sourceLabel: true,
      sourceUrl: true,
      documentModelJson: true,
    },
  });

  const truncated = docs.length > max;
  const slice = docs.slice(0, max);

  const out: DocumentOverviewOutput["documents"] = [];

  for (const d of slice) {
    const chunks = await deps.prisma.planKnowledgeChunk.findMany({
      where: { documentId: d.id },
      select: { embedding: true },
    });
    const chunk_total = chunks.length;
    const embedding_ready_chunks = chunks.filter((c) => c.embedding != null).length;

    const model = parseDocModel(d.documentModelJson);
    const cv =
      model.content_value === "low" || model.content_value === "medium" || model.content_value === "high"
        ? model.content_value
        : null;

    out.push({
      document_id: d.id,
      asset_id: d.assetId,
      source_type: String(d.sourceType),
      source_label: d.sourceLabel,
      source_url: d.sourceUrl,
      global_summary: model.global_summary ?? "",
      themes: Array.isArray(model.themes) ? model.themes.map(String) : [],
      content_value: cv,
      strategic_signals: input.options?.include_strategic_signals !== false
        ? Array.isArray(model.strategic_signals)
          ? model.strategic_signals.map(String)
          : []
        : [],
      embedding_stats: input.options?.include_embedding_stats !== false
        ? { chunk_total, embedding_ready_chunks }
        : { chunk_total: 0, embedding_ready_chunks: 0 },
      section_headings: Array.isArray(model.sections)
        ? model.sections.map((s) => String(s.title || "")).filter(Boolean)
        : [],
    });
  }

  return { documents: out, documents_truncated: truncated };
}
