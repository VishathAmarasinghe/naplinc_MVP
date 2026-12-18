import { DynamicTool } from "@langchain/core/tools";
import prisma from "../../shared/database/prisma";

type KnowledgeToolContext = {
  workspaceId: string;
  planId: string;
  runId: string;
};

function textStats(text: string) {
  const normalized = String(text || "");
  const charCount = normalized.length;
  const wordCount = normalized.trim() ? normalized.trim().split(/\s+/).length : 0;
  const lineCount = normalized ? normalized.split(/\r?\n/).length : 0;
  return { charCount, wordCount, lineCount };
}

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
  const topic = String(args.topic || "").trim();
  const goal = String(args.goal || "").trim();
  const audience = String(args.audience || "").trim();
  const requiredTheme = String(args.requiredTheme || "").trim();
  const compositeQuery = [query, topic, goal, audience, requiredTheme]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(" ");
  const topK = Math.max(1, Math.min(50, Number(args.topK || 10)));
  const sourceTypes = Array.isArray(args.sourceTypes)
    ? args.sourceTypes.map((x) => String(x).toUpperCase())
    : null;
  const currentRunOnly = args.currentRunOnly === undefined ? true : Boolean(args.currentRunOnly);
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
          metadataJson: true,
        },
      },
    },
    take: 500,
  });
  const terms = (compositeQuery || query).toLowerCase().split(/\s+/).filter(Boolean);
  const scopedRows = currentRunOnly
    ? rows.filter((r: any) => {
        const runId = (r?.document?.metadataJson ?? {})?.runId;
        return typeof runId === "string" ? runId === ctx.runId : false;
      })
    : rows;
  const ranked = scopedRows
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
  return { query: compositeQuery || query, topK, chunks: ranked };
}

async function getIntakeNotes(args: Record<string, unknown>) {
  const notes = Array.isArray(args.intakeNotes)
    ? args.intakeNotes
        .filter((x) => typeof x === "string")
        .map((x) => (x as string).trim())
        .filter(Boolean)
    : [];
  const joined = notes.join("\n\n");
  const charCount = joined.length;
  const mode = charCount <= 1600 ? "direct_context" : "chunk_recommended";
  return {
    mode,
    notesCount: notes.length,
    charCount,
    directContext: mode === "direct_context" ? joined : joined.slice(0, 1600),
    recommendation:
      mode === "direct_context"
        ? "Notes can be consumed directly by LLM context."
        : "Notes are long; rely on retrieval/chunk-level access for grounding.",
  };
}

async function getDocumentById(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const currentRunOnly = args.currentRunOnly === undefined ? true : Boolean(args.currentRunOnly);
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
  const docRunId = String(((row.metadataJson ?? {}) as Record<string, unknown>).runId ?? "");
  if (currentRunOnly && docRunId && docRunId !== ctx.runId) {
    throw new Error("Document not available in current run scope");
  }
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
  const currentRunOnly = args.currentRunOnly === undefined ? true : Boolean(args.currentRunOnly);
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
  const filtered = currentRunOnly
    ? rows.filter((r: any) => {
        const runId = (r?.metadataJson ?? {})?.runId;
        return typeof runId === "string" ? runId === ctx.runId : false;
      })
    : rows;
  return {
    sources: filtered.map((r: any) => ({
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
  const goal = String(args.goal || "").trim();
  const audience = String(args.audience || "").trim();
  if (!goal || !audience) {
    return {
      error: "missing_required_fields",
      message: "findCoverageGapsTool requires non-empty goal and audience (from intake or tool args).",
      required: ["goal", "audience", "requiredThemes"],
    };
  }
  if (requiredThemes.length === 0) {
    return {
      error: "missing_required_fields",
      message: "findCoverageGapsTool requires at least one requiredThemes entry to check coverage.",
      required: ["requiredThemes"],
    };
  }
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

async function readDocument(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const mode = String(args.mode || "full").trim().toLowerCase();
  const start = Math.max(0, Number(args.start ?? 0) || 0);
  const end = Math.max(start, Number(args.end ?? 0) || start);
  const maxChars = Math.max(200, Math.min(20000, Number(args.maxChars || 4000)));
  const row = await (prisma as any).planKnowledgeDocument.findFirst({
    where: { id: documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true, rawText: true, sourceLabel: true, sourceType: true },
  });
  if (!row) throw new Error("Document not found for plan scope");
  const text = String(row.rawText || "");
  const totalChars = text.length;
  const totalLines = text ? text.split(/\r?\n/).length : 0;

  let content = "";
  let effectiveStart = 0;
  let effectiveEnd = 0;
  if (mode === "char_range") {
    effectiveStart = Math.min(start, totalChars);
    effectiveEnd = Math.min(Math.max(end, effectiveStart), totalChars);
    content = text.slice(effectiveStart, effectiveEnd);
  } else if (mode === "line_range") {
    const lines = text.split(/\r?\n/);
    const lineStart = Math.max(1, Number(args.startLine ?? 1) || 1);
    const lineEnd = Math.max(lineStart, Number(args.endLine ?? lineStart) || lineStart);
    const selected = lines.slice(lineStart - 1, lineEnd);
    content = selected.join("\n");
    effectiveStart = 0;
    effectiveEnd = content.length;
  } else if (mode === "page") {
    const page = Math.max(1, Number(args.page ?? 1) || 1);
    const pageSize = Math.max(500, Math.min(8000, Number(args.pageSizeChars || 2500) || 2500));
    effectiveStart = Math.min((page - 1) * pageSize, totalChars);
    effectiveEnd = Math.min(effectiveStart + pageSize, totalChars);
    content = text.slice(effectiveStart, effectiveEnd);
  } else {
    content = text;
    effectiveStart = 0;
    effectiveEnd = totalChars;
  }

  const truncated = content.length > maxChars;
  const returned = truncated ? content.slice(0, maxChars) : content;
  const nextCursor =
    effectiveStart + returned.length < effectiveEnd || effectiveEnd < totalChars
      ? Math.min(effectiveStart + returned.length, totalChars)
      : null;
  return {
    documentId: row.id,
    sourceLabel: row.sourceLabel,
    sourceType: row.sourceType,
    mode,
    range: {
      start: effectiveStart,
      end: Math.min(effectiveStart + returned.length, totalChars),
      totalChars,
      totalLines,
    },
    content: returned,
    returnedChars: returned.length,
    truncated,
    nextCursor,
  };
}

async function readDocumentSections(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const querySection = String(args.querySection || "").trim().toLowerCase();
  const topK = Math.max(1, Math.min(20, Number(args.topK || 8)));
  const chunks = await (prisma as any).planKnowledgeChunk.findMany({
    where: { documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true, chunkIndex: true, text: true },
    orderBy: { chunkIndex: "asc" },
    take: 500,
  });
  if (!chunks.length) throw new Error("No chunks found for document");
  const filtered = querySection
    ? chunks.filter((c: any) => String(c.text || "").toLowerCase().includes(querySection))
    : chunks;
  const sections = filtered.slice(0, topK).map((c: any) => ({
    sectionId: c.id,
    chunkIndex: c.chunkIndex,
    title: `Section ${Number(c.chunkIndex) + 1}`,
    preview: String(c.text || "").replace(/\s+/g, " ").slice(0, 280),
    estimatedChars: String(c.text || "").length,
  }));
  return {
    documentId,
    querySection: querySection || null,
    sectionCount: sections.length,
    sections,
  };
}

async function getDocumentStats(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const row = await (prisma as any).planKnowledgeDocument.findFirst({
    where: { id: documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true, sourceType: true, sourceLabel: true, rawText: true, metadataJson: true },
  });
  if (!row) throw new Error("Document not found for plan scope");
  const chunks = await (prisma as any).planKnowledgeChunk.findMany({
    where: { documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true },
    take: 5000,
  });
  const text = String(row.rawText || "");
  const stats = textStats(text);
  const metadata = (row.metadataJson ?? {}) as Record<string, unknown>;
  const explicitPageCount = Number(metadata.pageCount || 0);
  const estimatedPageCount = Math.max(1, Math.ceil(Math.max(1, stats.charCount) / 2500));
  const pageCount = Number.isFinite(explicitPageCount) && explicitPageCount > 0 ? explicitPageCount : estimatedPageCount;
  const recommendedReadMode =
    stats.charCount <= 8000 ? "full" : stats.charCount <= 40000 ? "section_or_page" : "page_or_range";
  return {
    documentId: row.id,
    sourceType: row.sourceType,
    sourceLabel: row.sourceLabel,
    ...stats,
    pageCount,
    paragraphCount: text.split(/\n\s*\n/).filter((x) => x.trim()).length,
    estimatedTokens: Math.ceil(stats.wordCount * 1.3),
    chunkCount: chunks.length,
    recommendedReadMode,
  };
}

async function listDocumentPages(args: Record<string, unknown>, ctx: KnowledgeToolContext) {
  const documentId = String(args.documentId || "").trim();
  const chunksPerPage = Math.max(1, Math.min(20, Number(args.chunksPerPage || 5)));
  const chunks = await (prisma as any).planKnowledgeChunk.findMany({
    where: { documentId, planId: ctx.planId, workspaceId: ctx.workspaceId },
    select: { id: true, chunkIndex: true, text: true },
    orderBy: { chunkIndex: "asc" },
    take: 2000,
  });
  if (!chunks.length) throw new Error("No chunks found for document");
  const pages: Array<{
    pageNumber: number;
    chunkStart: number;
    chunkEnd: number;
    estimatedChars: number;
    preview: string;
  }> = [];
  for (let i = 0; i < chunks.length; i += chunksPerPage) {
    const slice = chunks.slice(i, i + chunksPerPage);
    const preview = slice.map((c: any) => String(c.text || "")).join(" ").replace(/\s+/g, " ");
    pages.push({
      pageNumber: pages.length + 1,
      chunkStart: Number(slice[0]?.chunkIndex ?? 0),
      chunkEnd: Number(slice[slice.length - 1]?.chunkIndex ?? 0),
      estimatedChars: preview.length,
      preview: preview.slice(0, 260),
    });
  }
  return {
    documentId,
    totalPages: pages.length,
    chunksPerPage,
    pages,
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
        "List plan-scoped sources and quality. Input JSON: { runId, planId, sourceTypes?, currentRunOnly? }. Output JSON: { sources[] }.",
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
    getIntakeNotesTool: new DynamicTool({
      name: "getIntakeNotesTool",
      description:
        "Inspect intake notes for direct-context use vs chunked retrieval. Input JSON: { intakeNotes: string[] }. Output JSON: { mode, notesCount, charCount, directContext, recommendation }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await getIntakeNotes(args));
      },
    }),
    readDocumentTool: new DynamicTool({
      name: "readDocumentTool",
      description:
        "Read full/partial document text by char range, line range, or page-like window. Input JSON: { documentId, mode, start?, end?, startLine?, endLine?, page?, pageSizeChars?, maxChars? }. Output JSON: { content, range, truncated, nextCursor }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await readDocument(args, ctx));
      },
    }),
    readDocumentSectionsTool: new DynamicTool({
      name: "readDocumentSectionsTool",
      description:
        "Read document section list using chunk structure with optional query filtering. Input JSON: { documentId, querySection?, topK? }. Output JSON: { sections[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await readDocumentSections(args, ctx));
      },
    }),
    getDocumentStatsTool: new DynamicTool({
      name: "getDocumentStatsTool",
      description:
        "Get document-level stats. Input JSON: { documentId }. Output JSON: { charCount, wordCount, lineCount, paragraphCount, estimatedTokens, chunkCount, pageCount, recommendedReadMode }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await getDocumentStats(args, ctx));
      },
    }),
    listDocumentPagesTool: new DynamicTool({
      name: "listDocumentPagesTool",
      description:
        "List page-like windows derived from chunk ranges for large-document navigation. Input JSON: { documentId, chunksPerPage? }. Output JSON: { pages[] }.",
      func: async (input: string) => {
        const args = input ? JSON.parse(input) : {};
        return JSON.stringify(await listDocumentPages(args, ctx));
      },
    }),
  };
  return tools;
}
