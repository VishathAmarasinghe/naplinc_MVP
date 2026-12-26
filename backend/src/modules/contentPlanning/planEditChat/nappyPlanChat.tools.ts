import { tool } from "langchain";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { config } from "../../../shared/config";
import { contentPlanningService } from "../contentPlanning.service";
import { ingestPlanKnowledgeFromIntake } from "../contentPlanning.planKnowledgeIngestion";
import { embedTextsWithRetry, estimateTokenCount } from "../contentPlanning.embedding";
import { executeKnowledgeRetriever } from "../agent2/tools/knowledgeRetriever.tool";
import { executeDeepReader } from "../agent2/tools/deepReader.tool";
import { executeStructureExtractor } from "../agent2/tools/structureExtractor.tool";
import { executeSemanticChunker } from "../agent2/tools/semanticChunker.tool";
import { asNumberArray, cosineSimilarity } from "../agent2/lib/vectorMath";
import type { PlanEditPatchOp } from "./planEditChat.types";
import { isAllowListedPatchPath } from "./planEditChat.patch";
import type { NappyPlanChatToolContext } from "./nappyPlanChat.toolContext";
import { assertLinksPolicy } from "./nappyPlanChat.policy";
import type { ContentPlanningStreamEvent } from "../contentPlanning.types";

const patchOpSchema = z.object({
  op: z.enum(["replace", "add", "remove"]),
  path: z.string(),
  value: z.unknown().optional(),
  reason: z.string().optional(),
});

function mapIngestionToChatStep(
  ctx: NappyPlanChatToolContext,
  e: ContentPlanningStreamEvent
): void {
  if (e.type === "agent_step") {
    ctx.send({
      type: "agent_step",
      chatRunId: ctx.chatRunId,
      sessionId: ctx.sessionId,
      workspaceId: ctx.workspaceId,
      planId: ctx.planId,
      timestamp: ctx.nowIso(),
      label: `${e.agent}: ${e.label}`,
      status: e.status,
    });
  }
}

function parsePatchOps(raw: unknown): PlanEditPatchOp[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanEditPatchOp[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const op = o.op;
    const path = o.path;
    if (op !== "replace" && op !== "add" && op !== "remove") continue;
    if (typeof path !== "string") continue;
    out.push({
      op,
      path,
      value: o.value,
      reason: typeof o.reason === "string" ? o.reason : undefined,
    });
  }
  return out;
}

export function createNappyPlanChatTools(ctx: NappyPlanChatToolContext) {
  const base = {
    chatRunId: ctx.chatRunId,
    sessionId: ctx.sessionId,
    workspaceId: ctx.workspaceId,
    planId: ctx.planId,
    timestamp: ctx.nowIso(),
  };

  const get_plan_snapshot = tool(
    async () => {
      const run = await ctx.prisma.contentPlanRun.findFirst({
        where: { planId: ctx.planId, workspaceId: ctx.workspaceId },
        orderBy: { createdAt: "desc" },
        select: { id: true, final: true, strategy: true, status: true, createdAt: true },
      });
      return JSON.stringify({
        latest_run_id: run?.id ?? null,
        status: run?.status ?? null,
        final: run?.final ?? null,
        strategy: run?.strategy ?? null,
      });
    },
    {
      name: "get_plan_snapshot",
      description: "Load authoritative latest ContentPlanRun final + strategy JSON for this plan.",
      schema: z.object({}),
    }
  );

  const get_session_transcript = tool(
    async (args: { max_messages?: number }) => {
      const take = Math.max(1, Math.min(args.max_messages ?? 40, 80));
      const rows = await ctx.prisma.contentPlanChatMessage.findMany({
        where: { sessionId: ctx.sessionId },
        orderBy: { sequence: "desc" },
        take,
        select: { role: true, body: true, sequence: true },
      });
      const chronological = [...rows].reverse();
      return JSON.stringify({
        messages: chronological.map((r) => ({
          role: r.role,
          sequence: r.sequence,
          body: r.body.slice(0, 6000),
        })),
      });
    },
    {
      name: "get_session_transcript",
      description: "Recent chat lines for this session (USER/ASSISTANT), oldest-first.",
      schema: z.object({
        max_messages: z.number().int().min(1).max(80).optional(),
      }),
    }
  );

  const retrieve_plan_knowledge = tool(
    async (args: {
      query: string;
      top_k?: number;
      document_ids?: string[];
      min_similarity?: number;
    }) => {
      const out = await executeKnowledgeRetriever(
        {
          workspace_id: ctx.workspaceId,
          plan_id: ctx.planId,
          query: args.query,
          top_k: args.top_k ?? 8,
          filters: args.document_ids?.length ? { document_ids: args.document_ids } : undefined,
          options: { min_similarity: args.min_similarity ?? 0.08, include_summary: true },
        },
        ctx.deps
      );
      return JSON.stringify(out);
    },
    {
      name: "retrieve_plan_knowledge",
      description: "Semantic retrieval over plan-scoped knowledge chunks.",
      schema: z.object({
        query: z.string().min(1),
        top_k: z.number().int().min(1).max(30).optional(),
        document_ids: z.array(z.string()).optional(),
        min_similarity: z.number().min(0).max(1).optional(),
      }),
    }
  );

  const retrieve_workspace_corpus = tool(
    async (args: { query: string; top_k?: number; min_similarity?: number }) => {
      if (!ctx.allowWorkspaceCorpus) {
        return JSON.stringify({
          denied: true,
          reason: "Workspace-wide corpus retrieval is disabled for this workspace/plan.",
        });
      }
      const topK = Math.max(1, Math.min(args.top_k ?? 8, 20));
      const minSim = args.min_similarity ?? 0.08;
      const queryVectors = await ctx.deps.embedTexts([args.query.trim() || "content"]);
      const queryEmbedding = queryVectors[0] ?? [];
      if (!queryEmbedding.length) {
        return JSON.stringify({ hits: [], empty_reason: "QUERY_EMBED_FAILED" });
      }
      const chunks = await ctx.prisma.planKnowledgeChunk.findMany({
        where: { workspaceId: ctx.workspaceId, embeddingModel: ctx.deps.embeddingModel },
        select: {
          id: true,
          planId: true,
          documentId: true,
          text: true,
          embedding: true,
          document: { select: { sourceType: true, sourceLabel: true } },
        },
        take: 1200,
        orderBy: { updatedAt: "desc" },
      });
      const ranked = chunks
        .map((row) => {
          const emb = asNumberArray(row.embedding as unknown);
          const similarity = emb ? cosineSimilarity(queryEmbedding, emb) : -1;
          return { row, similarity };
        })
        .filter((x) => Number.isFinite(x.similarity) && x.similarity >= minSim)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, topK);
      return JSON.stringify({
        policy: "workspace-wide; capped at 1200 recent chunks server-side",
        hits: ranked.map((x, i) => ({
          rank: i + 1,
          chunk_id: x.row.id,
          plan_id: x.row.planId,
          document_id: x.row.documentId,
          similarity: x.similarity,
          text: x.row.text.slice(0, 3500),
          source_type: x.row.document?.sourceType ?? null,
          source_label: x.row.document?.sourceLabel ?? null,
        })),
      });
    },
    {
      name: "retrieve_workspace_corpus",
      description:
        "Semantic retrieval across all knowledge chunks in the workspace (cross-plan). May be disabled by policy.",
      schema: z.object({
        query: z.string().min(1),
        top_k: z.number().int().min(1).max(20).optional(),
        min_similarity: z.number().min(0).max(1).optional(),
      }),
    }
  );

  const summarize_retrieval_hits = tool(
    async (args: { hits: Array<{ text: string; label?: string }>; max_bullets?: number }) => {
      const maxB = Math.max(1, Math.min(args.max_bullets ?? 8, 20));
      const bullets: string[] = [];
      for (const h of args.hits.slice(0, 40)) {
        const t = h.text.replace(/\s+/g, " ").trim();
        if (!t) continue;
        const piece = t.slice(0, 220);
        const prefix = h.label ? `${h.label}: ` : "";
        bullets.push(`- ${prefix}${piece}${t.length > 220 ? "…" : ""}`);
        if (bullets.length >= maxB) break;
      }
      return JSON.stringify({ bullets, truncated: args.hits.length > bullets.length });
    },
    {
      name: "summarize_retrieval_hits",
      description: "Deterministically trim retrieval hit texts into short bullets for the model context.",
      schema: z.object({
        hits: z.array(z.object({ text: z.string(), label: z.string().optional() })).min(1),
        max_bullets: z.number().int().min(1).max(30).optional(),
      }),
    }
  );

  const list_plan_knowledge_documents = tool(
    async () => {
      const docs = await ctx.prisma.planKnowledgeDocument.findMany({
        where: { planId: ctx.planId, workspaceId: ctx.workspaceId },
        orderBy: { createdAt: "desc" },
        take: 80,
        select: {
          id: true,
          sourceType: true,
          sourceLabel: true,
          createdAt: true,
          assetId: true,
        },
      });
      return JSON.stringify({ documents: docs });
    },
    {
      name: "list_plan_knowledge_documents",
      description: "List knowledge documents attached to this plan.",
      schema: z.object({}),
    }
  );

  const get_document_text_preview = tool(
    async (args: { document_id: string; max_chars?: number }) => {
      const maxChars = Math.max(500, Math.min(args.max_chars ?? 12_000, 50_000));
      const doc = await ctx.prisma.planKnowledgeDocument.findFirst({
        where: { id: args.document_id, planId: ctx.planId, workspaceId: ctx.workspaceId },
        select: { id: true, rawText: true },
      });
      if (!doc) return JSON.stringify({ success: false, code: "NOT_FOUND" });
      if (doc.rawText && doc.rawText.trim()) {
        const text = doc.rawText.slice(0, maxChars);
        return JSON.stringify({
          success: true,
          source: "rawText",
          char_count: text.length,
          text,
          truncated: doc.rawText.length > maxChars,
        });
      }
      const deep = await executeDeepReader(
        {
          workspace_id: ctx.workspaceId,
          plan_id: ctx.planId,
          document_id: args.document_id,
          selector: { type: "section_id", section_id: "s0" },
          options: { max_chars: maxChars, append_chunk_summaries: false },
        },
        ctx.deps
      );
      return JSON.stringify(deep);
    },
    {
      name: "get_document_text_preview",
      description: "Bounded plain text from a plan knowledge document (prefers stored rawText, else stitched chunks).",
      schema: z.object({
        document_id: z.string().min(1),
        max_chars: z.number().int().min(500).max(50_000).optional(),
      }),
    }
  );

  const check_knowledge_index_status = tool(
    async () => {
      const targetVersion = config.contentPlanning.embeddingVersion;
      const [docCount, chunkCount, missingEmb] = await Promise.all([
        ctx.prisma.planKnowledgeDocument.count({
          where: { planId: ctx.planId, workspaceId: ctx.workspaceId },
        }),
        ctx.prisma.planKnowledgeChunk.count({
          where: { planId: ctx.planId, workspaceId: ctx.workspaceId },
        }),
        ctx.prisma.planKnowledgeChunk.count({
          where: {
            planId: ctx.planId,
            workspaceId: ctx.workspaceId,
            embedding: { equals: Prisma.DbNull },
          },
        }),
      ]);
      const staleVersion = await ctx.prisma.planKnowledgeChunk.count({
        where: {
          planId: ctx.planId,
          workspaceId: ctx.workspaceId,
          embeddingVersion: { not: targetVersion },
        },
      });
      return JSON.stringify({
        target_embedding_version: targetVersion,
        embedding_model: config.openai.embeddingModel,
        document_count: docCount,
        chunk_count: chunkCount,
        chunks_missing_embedding: missingEmb,
        chunks_stale_embedding_version: staleVersion,
      });
    },
    {
      name: "check_knowledge_index_status",
      description: "Aggregate health of embeddings for this plan’s knowledge chunks.",
      schema: z.object({}),
    }
  );

  const run_plan_knowledge_ingestion = tool(
    async (args: {
      notes?: string[];
      links?: string[];
      asset_ids?: string[];
      merge_with_request_scope?: boolean;
    }) => {
      const notes = (args.notes ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 20);
      let links = (args.links ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 15);
      const assetIds = (args.asset_ids ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 15);
      if (args.merge_with_request_scope && ctx.scopeIntake) {
        notes.push(...(ctx.scopeIntake.notes ?? []).map((x) => String(x).trim()).filter(Boolean));
        links.push(...(ctx.scopeIntake.links ?? []).map((x) => String(x).trim()).filter(Boolean));
        assetIds.push(...(ctx.scopeIntake.assetIds ?? []).map((x) => String(x).trim()).filter(Boolean));
      }
      const uniqLinks = [...new Set(links)].slice(0, config.contentPlanning.maxLinksPerRun);
      assertLinksPolicy(uniqLinks);
      ctx.send({ type: "agent_step", ...base, label: "ingestion: starting bounded plan knowledge ingest", status: "running" });
      const stats = await ingestPlanKnowledgeFromIntake({
        workspaceId: ctx.workspaceId,
        planId: ctx.planId,
        runId: ctx.latestPlanRunId,
        runBase: { runId: ctx.latestPlanRunId, workspaceId: ctx.workspaceId, planId: ctx.planId },
        knowledgeBase: {
          notes: notes.slice(0, config.contentPlanning.maxNotesPerRun),
          links: uniqLinks,
          assetIds: assetIds.slice(0, config.contentPlanning.maxAssetsPerRun),
        },
        nowIso: ctx.nowIso,
        send: (e) => mapIngestionToChatStep(ctx, e),
      });
      ctx.send({ type: "agent_step", ...base, label: "ingestion: completed", status: "completed" });
      return JSON.stringify({ ok: true, stats });
    },
    {
      name: "run_plan_knowledge_ingestion",
      description:
        "Bounded intake → documents → chunk → embed for this plan. Merges optional request scope when merge_with_request_scope is true.",
      schema: z.object({
        notes: z.array(z.string()).optional(),
        links: z.array(z.string()).optional(),
        asset_ids: z.array(z.string()).optional(),
        merge_with_request_scope: z.boolean().optional(),
      }),
    }
  );

  const reindex_stale_embeddings = tool(
    async (args: { limit?: number }) => {
      ctx.send({ type: "agent_step", ...base, label: "reindex: batch embed stale chunks", status: "running" });
      const res = await contentPlanningService.reindexKnowledgeBase({
        userId: ctx.userId,
        workspaceId: ctx.workspaceId,
        planId: ctx.planId,
        limit: args.limit,
      });
      ctx.send({ type: "agent_step", ...base, label: "reindex: batch finished", status: "completed" });
      return JSON.stringify(res);
    },
    {
      name: "reindex_stale_embeddings",
      description: "Embed up to `limit` chunks with null or stale embeddingVersion (plan-scoped when used from this chat).",
      schema: z.object({
        limit: z.number().int().min(1).max(1000).optional(),
      }),
    }
  );

  const semantic_chunk_refresh = tool(
    async (args: { document_id: string; max_new_chunks?: number }) => {
      const maxNew = Math.max(1, Math.min(args.max_new_chunks ?? 120, 400));
      const doc = await ctx.prisma.planKnowledgeDocument.findFirst({
        where: { id: args.document_id, planId: ctx.planId, workspaceId: ctx.workspaceId },
        select: { id: true, rawText: true },
      });
      if (!doc) return JSON.stringify({ ok: false, code: "NOT_FOUND" });
      let text = (doc.rawText ?? "").trim();
      if (!text) {
        const chunks = await ctx.prisma.planKnowledgeChunk.findMany({
          where: { documentId: doc.id, workspaceId: ctx.workspaceId, planId: ctx.planId },
          orderBy: { chunkIndex: "asc" },
          select: { text: true },
        });
        text = chunks.map((c) => c.text).join("\n\n").trim();
      }
      if (!text) return JSON.stringify({ ok: false, code: "NO_TEXT" });
      const struct = executeStructureExtractor({ text, options: { maxSections: 60 } });
      const sem = executeSemanticChunker({
        text,
        sections: struct.sections,
        options: { targetTokensMin: 200, targetTokensMax: 800, overlapChars: 80 },
      });
      const pieces = sem.chunks.map((c) => c.text.trim()).filter(Boolean).slice(0, maxNew);
      ctx.send({ type: "agent_step", ...base, label: `semantic_chunk_refresh: replacing ${pieces.length} chunks`, status: "running" });
      await ctx.prisma.$transaction(async (tx) => {
        await tx.planKnowledgeChunk.deleteMany({
          where: { documentId: doc.id, workspaceId: ctx.workspaceId, planId: ctx.planId },
        });
        const vectors = await embedTextsWithRetry(pieces, 2);
        const targetVersion = config.contentPlanning.embeddingVersion;
        for (let i = 0; i < pieces.length; i += 1) {
          const t = pieces[i]!;
          const emb = vectors[i] ?? null;
          await tx.planKnowledgeChunk.create({
            data: {
              planId: ctx.planId,
              workspaceId: ctx.workspaceId,
              documentId: doc.id,
              chunkIndex: i,
              text: t,
              tokenCount: estimateTokenCount(t),
              ...(emb
                ? {
                    embedding: emb as unknown as Prisma.InputJsonValue,
                    embeddingModel: config.openai.embeddingModel,
                    embeddingDim: Array.isArray(emb) ? emb.length : null,
                    embeddingVersion: targetVersion,
                  }
                : {}),
              metadataJson: { chunking: "semantic_chunk_refresh_v1" } as object,
            },
          });
        }
      });
      ctx.send({ type: "agent_step", ...base, label: "semantic_chunk_refresh: done", status: "completed" });
      return JSON.stringify({ ok: true, chunks_written: pieces.length });
    },
    {
      name: "semantic_chunk_refresh",
      description:
        "Rebuild chunks for one knowledge document using structure + semantic chunker, then re-embed (capped).",
      schema: z.object({
        document_id: z.string().min(1),
        max_new_chunks: z.number().int().min(1).max(400).optional(),
      }),
    }
  );

  const classify_user_intent = tool(
    async (args: { user_message: string }) => {
      const m = args.user_message.toLowerCase();
      const labels: string[] = [];
      if (/index|embed|ingest|upload|document|chunk|re-?index|vector/.test(m)) labels.push("ingest");
      if (/status|indexed|embedded|health|missing embedding/.test(m)) labels.push("status_check");
      if (/\b(change|edit|update|remove|delete|patch|rewrite)\b|post\s*\d|\bhook\b|shorter|longer/i.test(m))
        labels.push("edit");
      if (/\?|\bwhat\b|\bhow\b|\bwhy\b|explain|describe/i.test(m)) labels.push("question");
      if (labels.length === 0) labels.push("mixed");
      const uniq = [...new Set(labels)];
      return JSON.stringify({
        labels: uniq,
        primary: uniq[0] ?? "mixed",
        post_indices: [],
      });
    },
    {
      name: "classify_user_intent",
      description: "Lightweight routing labels (keyword heuristic).",
      schema: z.object({ user_message: z.string().min(1) }),
    }
  );

  const noop = tool(
    async () => JSON.stringify({ ok: true }),
    {
      name: "noop",
      description: "Explicit no-op.",
      schema: z.object({}),
    }
  );

  const propose_plan_json_patch = tool(
    async (args: { summary: string; ops: PlanEditPatchOp[] }) => {
      const rawOps = parsePatchOps(args.ops);
      const filtered: PlanEditPatchOp[] = [];
      for (const op of rawOps) {
        if (!isAllowListedPatchPath(op.path, op.op)) continue;
        filtered.push(op);
      }
      return JSON.stringify({
        ok: filtered.length > 0,
        summary: args.summary,
        ops: filtered,
        dropped_count: rawOps.length - filtered.length,
      });
    },
    {
      name: "propose_plan_json_patch",
      description:
        "Propose allow-listed JSON Patch ops (validated paths only). Then call apply_patch_to_draft with the returned ops.",
      schema: z.object({
        summary: z.string().min(1),
        ops: z.array(patchOpSchema).min(1),
      }),
    }
  );

  const apply_patch_to_draft = tool(
    async (args: { summary?: string; ops: PlanEditPatchOp[] }) => {
      const ops = parsePatchOps(args.ops);
      const { changedPaths, validationErrors } = ctx.store.applyPatches(ops, args.summary);
      return JSON.stringify({ ok: !validationErrors.length, changedPaths, validationErrors });
    },
    {
      name: "apply_patch_to_draft",
      description: "Apply allow-listed JSON Patch ops to the session draft (in-memory until Apply).",
      schema: z.object({
        summary: z.string().optional(),
        ops: z.array(patchOpSchema).min(1),
      }),
    }
  );

  const validate_plan_against_schema = tool(
    async () => {
      const errors = ctx.store.validateDraft();
      return JSON.stringify({ ok: !errors.length, errors });
    },
    {
      name: "validate_plan_against_schema",
      description: "Validate draft posts against submitPostPlanSchema.",
      schema: z.object({}),
    }
  );

  const explain_patch_diff = tool(
    async () => {
      const paths = ctx.store.lastChangedPaths.slice(0, 12);
      const n = ctx.store.lastPatchOps.length;
      const summary = ctx.store.lastPatchSummary || "Plan edits";
      const text = `Summary: ${summary}. ${n} operation(s). Changed paths: ${paths.join(", ") || "(none)"}.`;
      return JSON.stringify({ explanation: text });
    },
    {
      name: "explain_patch_diff",
      description: "Short explanation of the last patch applied to the draft (template).",
      schema: z.object({}),
    }
  );

  return [
    get_plan_snapshot,
    get_session_transcript,
    retrieve_plan_knowledge,
    retrieve_workspace_corpus,
    summarize_retrieval_hits,
    list_plan_knowledge_documents,
    get_document_text_preview,
    check_knowledge_index_status,
    run_plan_knowledge_ingestion,
    reindex_stale_embeddings,
    semantic_chunk_refresh,
    classify_user_intent,
    noop,
    propose_plan_json_patch,
    apply_patch_to_draft,
    validate_plan_against_schema,
    explain_patch_diff,
  ];
}
