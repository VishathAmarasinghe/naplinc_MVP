import { DynamicTool } from "@langchain/core/tools";
import prisma from "../../shared/database/prisma";

type KnowledgeToolContext = {
  workspaceId: string;
  planId: string;
  runId: string;
};

function textScore(text: string, queryTerms: string[]): number {
  const normalized = text.toLowerCase();
  let hits = 0;
  for (const term of queryTerms) {
    if (term && normalized.includes(term)) hits += 1;
  }
  return queryTerms.length ? hits / queryTerms.length : 0;
}

async function queryPlanKnowledge(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const query = String(args.query || "").trim();
  const topK = Math.max(1, Math.min(50, Number(args.topK || 10)));
  const sourceTypes = Array.isArray(args.sourceTypes)
    ? args.sourceTypes.map((x) => String(x).toUpperCase())
    : null;
  const rows = await (prisma as any).planKnowledgeChunk.findMany({
    where: {
      planId: ctx.planId,
      workspaceId: ctx.workspaceId,
      ...(sourceTypes && sourceTypes.length
        ? { document: { sourceType: { in: sourceTypes } } }
        : {}),
    },
    include: {
      document: {
        select: {
          id: true,
          sourceType: true,
          sourceLabel: true,
          sourceUrl: true,
        },
      },
    },
    take: 500,
  });
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const ranked = rows
    .map((row: any) => {
      const score = textScore(String(row.text || ""), terms);
      return {
        chunkId: row.id,
        documentId: row.documentId,
        score,
        sourceType: row.document?.sourceType ?? null,
        sourceLabel: row.document?.sourceLabel ?? null,
        sourceUrl: row.document?.sourceUrl ?? null,
        textPreview: String(row.text || "").replace(/\s+/g, " ").slice(0, 240),
      };
    })
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, topK);
  return { query, topK, chunks: ranked };
}

async function getDocumentById(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const row = await (prisma as any).planKnowledgeDocument.findFirst({
    where: { id: documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: {
      id: true,
      sourceType: true,
      sourceLabel: true,
      sourceUrl: true,
      metadataJson: true,
      rawText: true,
      createdAt: true,
    },
  });
  if (!row) throw new Error("Document not found for plan scope");
  return {
    id: row.id,
    sourceType: row.sourceType,
    sourceLabel: row.sourceLabel,
    sourceUrl: row.sourceUrl,
    metadata: row.metadataJson ?? {},
    textPreview: String(row.rawText || "").slice(0, 1200),
    createdAt: row.createdAt,
  };
}

async function getChunkContext(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const chunkId = String(args.chunkId || "").trim();
  const windowSize = Math.max(1, Math.min(3, Number(args.windowSize || 1)));
  const focal = await (prisma as any).planKnowledgeChunk.findFirst({
    where: { id: chunkId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true, documentId: true, chunkIndex: true, text: true },
  });
  if (!focal) throw new Error("Chunk not found for plan scope");
  const neighbors = await (prisma as any).planKnowledgeChunk.findMany({
    where: {
      planId: ctx.planId,
      workspaceId: ctx.workspaceId,
      documentId: focal.documentId,
      chunkIndex: {
        gte: focal.chunkIndex - windowSize,
        lte: focal.chunkIndex + windowSize,
      },
    },
    orderBy: { chunkIndex: "asc" },
    select: { id: true, chunkIndex: true, text: true },
  });
  return {
    focalChunkId: focal.id,
    documentId: focal.documentId,
    context: neighbors.map((n: any) => ({
      chunkId: n.id,
      chunkIndex: n.chunkIndex,
      text: String(n.text || "").slice(0, 900),
    })),
  };
}

async function summarizeSource(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const focus = String(args.focus || "").trim();
  const row = await (prisma as any).planKnowledgeDocument.findFirst({
    where: { id: documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { rawText: true, sourceLabel: true, sourceType: true },
  });
  if (!row) throw new Error("Document not found for plan scope");
  const raw = String(row.rawText || "");
  const sentences = raw.split(/(?<=[.!?])\s+/).filter(Boolean);
  const summary = sentences.slice(0, 5).join(" ").slice(0, 2000);
  const keyClaims = sentences.slice(0, 3).map((s) => s.slice(0, 180));
  return {
    sourceLabel: row.sourceLabel,
    sourceType: row.sourceType,
    focus,
    summary,
    keyClaims,
    caveats: raw.length < 200 ? ["Low source text length"] : [],
  };
}

async function extractStructuredFacts(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const schemaHint = String(args.schemaHint || "").trim();
  const documentId = args.documentId ? String(args.documentId) : null;
  const chunkIds = Array.isArray(args.chunkIds) ? args.chunkIds.map((x) => String(x)) : [];
  let texts: string[] = [];
  if (documentId) {
    const doc = await (prisma as any).planKnowledgeDocument.findFirst({
      where: { id: documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
      select: { rawText: true },
    });
    if (doc?.rawText) texts.push(String(doc.rawText));
  }
  if (chunkIds.length) {
    const chunks = await (prisma as any).planKnowledgeChunk.findMany({
      where: {
        id: { in: chunkIds },
        planId: ctx.planId,
        workspaceId: ctx.workspaceId,
      },
      select: { id: true, text: true },
    });
    texts = texts.concat(chunks.map((c: any) => String(c.text || "")));
  }
  const joined = texts.join("\n");
  const facts = joined
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((line, idx) => ({
      id: `fact_${idx + 1}`,
      fact: line.slice(0, 220),
      confidence: line.length > 60 ? "medium" : "low",
    }));
  return { schemaHint, facts };
}

async function listKnowledgeSources(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const sourceTypes = Array.isArray(args.sourceTypes)
    ? args.sourceTypes.map((x) => String(x).toUpperCase())
    : null;
  const rows = await (prisma as any).planKnowledgeDocument.findMany({
    where: {
      planId: ctx.planId,
      workspaceId: ctx.workspaceId,
      ...(sourceTypes && sourceTypes.length ? { sourceType: { in: sourceTypes } } : {}),
    },
    select: {
      id: true,
      sourceType: true,
      sourceLabel: true,
      sourceUrl: true,
      metadataJson: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return {
    sources: rows.map((r: any) => ({
      id: r.id,
      sourceType: r.sourceType,
      sourceLabel: r.sourceLabel,
      sourceUrl: r.sourceUrl,
      qualityScore: Number((r.metadataJson ?? {}).sourceQualityScore || 0),
      createdAt: r.createdAt,
    })),
  };
}

async function findCoverageGaps(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const requiredThemes = Array.isArray(args.requiredThemes)
    ? args.requiredThemes.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const goal = String(args.goal || "");
  const audience = String(args.audience || "");
  const chunks = await (prisma as any).planKnowledgeChunk.findMany({
    where: { planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { text: true },
    take: 500,
  });
  const corpus = chunks.map((c: any) => String(c.text || "")).join("\n").toLowerCase();
  const missingThemes = requiredThemes.filter((t) => !corpus.includes(t.toLowerCase()));
  return {
    goal,
    audience,
    missingThemes,
    recommendedQueries: missingThemes.map((theme) => `${goal} ${audience} ${theme}`.trim()),
  };
}

export function createKnowledgeToolRegistry(ctx: KnowledgeToolContext) {
  const tools = {
    queryPlanKnowledgeTool: new DynamicTool({
      name: "queryPlanKnowledgeTool",
      description:
        "Retrieve ranked plan-scoped chunks. Input JSON: { runId, planId, query, topK, sourceTypes? }. Output JSON: { query, topK, chunks[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await queryPlanKnowledge(args, ctx));
      },
    }),
    getDocumentByIdTool: new DynamicTool({
      name: "getDocumentByIdTool",
      description:
        "Fetch plan-scoped source document details. Input JSON: { runId, planId, documentId }. Output JSON: normalized document details.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await getDocumentById(args, ctx));
      },
    }),
    getChunkContextTool: new DynamicTool({
      name: "getChunkContextTool",
      description:
        "Fetch focal chunk with surrounding context. Input JSON: { runId, planId, chunkId, windowSize }. Output JSON: { focalChunkId, documentId, context[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await getChunkContext(args, ctx));
      },
    }),
    summarizeSourceTool: new DynamicTool({
      name: "summarizeSourceTool",
      description:
        "Summarize plan-scoped source document. Input JSON: { runId, planId, documentId, focus? }. Output JSON: { summary, keyClaims, caveats }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await summarizeSource(args, ctx));
      },
    }),
    extractStructuredFactsTool: new DynamicTool({
      name: "extractStructuredFactsTool",
      description:
        "Extract structured facts from source text. Input JSON: { runId, planId, documentId?, chunkIds?, schemaHint? }. Output JSON: { schemaHint, facts[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await extractStructuredFacts(args, ctx));
      },
    }),
    listKnowledgeSourcesTool: new DynamicTool({
      name: "listKnowledgeSourcesTool",
      description:
        "List plan-scoped sources and quality. Input JSON: { runId, planId, sourceTypes? }. Output JSON: { sources[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await listKnowledgeSources(args, ctx));
      },
    }),
    findCoverageGapsTool: new DynamicTool({
      name: "findCoverageGapsTool",
      description:
        "Detect evidence coverage gaps and suggest retrieval queries. Input JSON: { runId, planId, goal, audience, requiredThemes[] }. Output JSON: { missingThemes, recommendedQueries }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await findCoverageGaps(args, ctx));
      },
    }),
  };
  return tools;
}
