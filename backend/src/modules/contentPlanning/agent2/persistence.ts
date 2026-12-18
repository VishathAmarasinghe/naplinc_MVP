import type { PrismaClient } from "@prisma/client";
import type { GlobalSynthesizerOutput } from "./contracts";

/** Insert one chunk summary row (spec §7 — plan_knowledge_chunk_summaries). */
export async function persistChunkSummary(
  prisma: PrismaClient,
  params: {
    chunkId: string;
    planId: string;
    workspaceId: string;
    summary: string;
    keyPoints: string[];
    promptVersion?: string;
    model?: string | null;
    latencyMs?: number | null;
  }
) {
  return prisma.planKnowledgeChunkSummary.create({
    data: {
      chunkId: params.chunkId,
      planId: params.planId,
      workspaceId: params.workspaceId,
      summary: params.summary,
      keyPointsJson: params.keyPoints,
      promptVersion: params.promptVersion ?? "v1",
      model: params.model ?? undefined,
      latencyMs: params.latencyMs ?? undefined,
    },
  });
}

/** Store global synthesizer JSON on the knowledge document row. */
export async function persistDocumentModelJson(
  prisma: PrismaClient,
  documentId: string,
  model: GlobalSynthesizerOutput
) {
  return prisma.planKnowledgeDocument.update({
    where: { id: documentId },
    data: {
      documentModelJson: model as object,
    },
  });
}
