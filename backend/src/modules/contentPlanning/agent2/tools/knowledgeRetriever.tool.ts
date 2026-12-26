import type { KnowledgeRetrieverInput, KnowledgeRetrieverOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { asNumberArray, cosineSimilarity } from "../lib/vectorMath";

/**
 * Vector retrieval using stored JSON embeddings + cosine similarity (spec §3.9).
 */
export async function executeKnowledgeRetriever(
  input: KnowledgeRetrieverInput,
  deps: Pick<Agent2Deps, "prisma" | "embedTexts" | "embeddingModel" | "embeddingVersion">
): Promise<KnowledgeRetrieverOutput> {
  const query = String(input.query || "").trim() || "content";
  const topK = Math.max(1, Math.min(50, input.top_k));
  const minSim = input.options?.min_similarity ?? 0.05;
  const includeSummary = input.options?.include_summary ?? true;

  const queryVectors = await deps.embedTexts([query]);
  const queryEmbedding = queryVectors[0] ?? [];
  if (!queryEmbedding.length) {
    return {
      hits: [],
      query_embedding_meta: {
        model: deps.embeddingModel,
        dim: 0,
        version: deps.embeddingVersion,
      },
      empty_reason: "QUERY_EMBED_FAILED",
    };
  }

  const chunks = await deps.prisma.planKnowledgeChunk.findMany({
    where: {
      workspaceId: input.workspace_id,
      planId: input.plan_id,
      ...(input.filters?.document_ids?.length
        ? { documentId: { in: input.filters.document_ids } }
        : {}),
    },
    include: {
      document: { select: { id: true, sourceType: true, sourceLabel: true } },
      summaries: includeSummary
        ? {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { summary: true },
          }
        : false,
    },
    take: 2000,
  });

  if (!chunks.length) {
    return {
      hits: [],
      query_embedding_meta: {
        model: deps.embeddingModel,
        dim: queryEmbedding.length,
        version: deps.embeddingVersion,
      },
      empty_reason: "NO_EMBEDDINGS",
    };
  }

  // Vectors of another embedding model cannot be compared with the query's.
  const withEmb = chunks.filter((row) => row.embedding != null && row.embeddingModel === deps.embeddingModel);

  const ranked = withEmb
    .map((row) => {
      const emb = asNumberArray(row.embedding as unknown);
      const similarity = emb ? cosineSimilarity(queryEmbedding, emb) : -1;
      const meta = (row.metadataJson || {}) as Record<string, unknown>;
      const section_id =
        typeof meta.section_id === "string"
          ? meta.section_id
          : typeof meta.sectionId === "string"
            ? meta.sectionId
            : null;
      return {
        row,
        similarity,
        section_id,
      };
    })
    .filter((x) => Number.isFinite(x.similarity) && x.similarity >= minSim)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  const hits = ranked.map((x, i) => {
    const sum =
      includeSummary && Array.isArray((x.row as any).summaries) && (x.row as any).summaries[0]
        ? String((x.row as any).summaries[0].summary || "")
        : null;
    return {
      rank: i + 1,
      chunk_id: x.row.id,
      document_id: x.row.documentId,
      similarity: x.similarity,
      distance: 1 - x.similarity,
      text: x.row.text.slice(0, 4000),
      section_id: x.section_id,
      source_type: x.row.document?.sourceType ?? null,
      source_label: x.row.document?.sourceLabel ?? null,
      chunk_summary: sum,
      metadata_preview:
        typeof x.row.metadataJson === "object" && x.row.metadataJson !== null
          ? (x.row.metadataJson as Record<string, unknown>)
          : {},
    };
  });

  return {
    hits,
    query_embedding_meta: {
      model: deps.embeddingModel,
      dim: queryEmbedding.length,
      version: deps.embeddingVersion,
    },
    empty_reason: hits.length ? null : "FILTER_OR_THRESHOLD",
  };
}
