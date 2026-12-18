import type { PrismaClient } from "@prisma/client";
import type { ChunkEmbeddingWriterInput, ChunkEmbeddingWriterOutput } from "../contracts";
import type { Agent2Deps } from "../deps";

/**
 * Embed chunk texts and persist JSON embeddings (spec §3.8). pgvector column can be added later.
 */
export async function executeChunkEmbeddingWriter(
  input: ChunkEmbeddingWriterInput,
  deps: Pick<Agent2Deps, "prisma" | "embedTexts" | "embeddingModel" | "embeddingVersion">
): Promise<ChunkEmbeddingWriterOutput> {
  const batchSize = input.options?.batch_size ?? 32;
  const skip = input.options?.skip_if_version_matches ?? true;
  const updated: ChunkEmbeddingWriterOutput["updated"] = [];
  const skipped: ChunkEmbeddingWriterOutput["skipped"] = [];
  const failed: ChunkEmbeddingWriterOutput["failed"] = [];

  const rows = await deps.prisma.planKnowledgeChunk.findMany({
    where: {
      id: { in: input.chunk_ids },
      planId: input.plan_id,
      workspaceId: input.workspace_id,
    },
    select: {
      id: true,
      text: true,
      embeddingVersion: true,
      embedding: true,
    },
  });

  const byId = new Map(rows.map((r) => [r.id, r]));

  for (const id of input.chunk_ids) {
    const row = byId.get(id);
    if (!row) {
      skipped.push({ chunk_id: id, reason: "not_found" });
      continue;
    }
    if (skip && row.embeddingVersion === deps.embeddingVersion && row.embedding != null) {
      skipped.push({ chunk_id: id, reason: "already_version" });
      continue;
    }
  }

  const toEmbed = input.chunk_ids.filter((id) => {
    const row = byId.get(id);
    if (!row) return false;
    if (skip && row.embeddingVersion === deps.embeddingVersion && row.embedding != null) return false;
    return true;
  });

  for (let i = 0; i < toEmbed.length; i += batchSize) {
    const batch = toEmbed.slice(i, i + batchSize);
    const texts = batch.map((id) => String(byId.get(id)?.text || ""));
    try {
      const vectors = await deps.embedTexts(texts);
      for (let j = 0; j < batch.length; j++) {
        const id = batch[j]!;
        const emb = vectors[j];
        if (!emb?.length) {
          failed.push({ chunk_id: id, code: "EMPTY_EMBED", message: "No vector" });
          continue;
        }
        await deps.prisma.planKnowledgeChunk.update({
          where: { id },
          data: {
            embedding: emb as unknown as object,
            embeddingModel: deps.embeddingModel,
            embeddingDim: emb.length,
            embeddingVersion: deps.embeddingVersion,
          },
        });
        updated.push({ chunk_id: id, dim: emb.length });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      for (const id of batch) failed.push({ chunk_id: id, code: "EMBED_FAILED", message: msg });
    }
  }

  return {
    updated,
    skipped,
    failed,
    embedding_model: deps.embeddingModel,
    embedding_version: deps.embeddingVersion,
  };
}
