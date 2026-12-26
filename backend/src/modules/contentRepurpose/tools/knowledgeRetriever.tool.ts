import type {
  RepurposeKnowledgeRetrieverInput,
  RepurposeKnowledgeRetrieverOutput,
} from "../contracts";
import type { RepurposeDeps } from "../deps";
import { asNumberArray, cosineSimilarity } from "../../contentPlanning/agent2/lib/vectorMath";

function parseSummaryJson(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const s = (raw as { summary?: string }).summary;
  return typeof s === "string" && s.trim() ? s.trim() : null;
}

/**
 * Vector retrieval over ContentRepurposeChunk — never returns embedding vectors.
 */
export async function executeRepurposeKnowledgeRetriever(
  input: RepurposeKnowledgeRetrieverInput,
  deps: Pick<RepurposeDeps, "prisma" | "embedTexts" | "embeddingModel" | "embeddingVersion">
): Promise<RepurposeKnowledgeRetrieverOutput> {
  const query = String(input.query || "").trim() || "content";
  const topK = Math.max(1, Math.min(50, input.top_k ?? 8));
  const minSim = input.options?.min_similarity ?? 0.05;
  const includeSummary = input.options?.include_summary !== false;
  const maxText = input.options?.max_text_chars ?? 4000;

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

  const chunks = await deps.prisma.contentRepurposeChunk.findMany({
    where: {
      workspaceId: input.workspace_id,
      sessionId: input.session_id,
      ...(input.file_id ? { fileId: input.file_id } : {}),
    },
    include: {
      file: { select: { id: true, filename: true } },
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
      empty_reason: "NO_CHUNKS",
    };
  }

  // Vectors of another embedding model cannot be compared with the query's.
  const withEmb = chunks.filter((row) => row.embedding != null && row.embeddingModel === deps.embeddingModel);
  const ranked = withEmb
    .map((row) => {
      const emb = asNumberArray(row.embedding as unknown);
      const similarity = emb ? cosineSimilarity(queryEmbedding, emb) : -1;
      return { row, similarity };
    })
    .filter((x) => Number.isFinite(x.similarity) && x.similarity >= minSim)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  const hits = ranked.map((x, i) => {
    const body = (x.row.contextualizedText || x.row.text).slice(0, maxText);
    const sum = includeSummary ? parseSummaryJson(x.row.summaryJson) : null;
    const meta =
      typeof x.row.metadataJson === "object" && x.row.metadataJson !== null
        ? (x.row.metadataJson as Record<string, unknown>)
        : {};
    return {
      rank: i + 1,
      chunk_id: x.row.id,
      file_id: x.row.fileId,
      filename: x.row.file?.filename ?? "",
      chunk_index: x.row.chunkIndex,
      similarity: x.similarity,
      distance: 1 - x.similarity,
      text: body,
      section_key: x.row.sectionKey,
      chunk_summary: sum,
      metadata_preview: meta,
    };
  });

  return {
    hits,
    query_embedding_meta: {
      model: deps.embeddingModel,
      dim: queryEmbedding.length,
      version: deps.embeddingVersion,
    },
    empty_reason: hits.length ? null : withEmb.length ? "FILTER_OR_THRESHOLD" : "NO_EMBEDDINGS",
  };
}
