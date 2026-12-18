import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import prisma from "../../../../shared/database/prisma";

export async function fetchChunkIdsForPlan(
  prismaClient: PrismaClient,
  planId: string,
  workspaceId: string,
  take: number
): Promise<string[]> {
  const rows = await prismaClient.planKnowledgeChunk.findMany({
    where: { planId, workspaceId },
    select: { id: true },
    take,
    orderBy: { chunkIndex: "asc" },
  });
  return rows.map((r) => r.id);
}

export async function fetchFirstDocumentIdWithChunks(
  prismaClient: PrismaClient,
  planId: string,
  workspaceId: string
): Promise<string | null> {
  const doc = await prismaClient.planKnowledgeDocument.findFirst({
    where: {
      planId,
      workspaceId,
      chunks: { some: {} },
    },
    select: { id: true },
  });
  return doc?.id ?? null;
}

export async function fetchFirstChunkMetadataForDocument(
  prismaClient: PrismaClient,
  documentId: string
): Promise<{ id: string; metadataJson: unknown; text: string } | null> {
  return prismaClient.planKnowledgeChunk.findFirst({
    where: { documentId },
    orderBy: { chunkIndex: "asc" },
    select: { id: true, metadataJson: true, text: true },
  });
}

export async function countChunksWithEmbedding(
  prismaClient: PrismaClient,
  planId: string,
  workspaceId: string
): Promise<number> {
  return prismaClient.planKnowledgeChunk.count({
    where: { planId, workspaceId, embedding: { not: Prisma.DbNull } },
  });
}

export { prisma };
