/**
 * Shared plan knowledge pipeline: intake notes/links/assets → PlanKnowledgeDocument → chunk → embed.
 * Used by legacy stream runs and agent2 orchestrator for a single product path.
 */
import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import { extractAssetText, fetchLinkContentWithRetry } from "./contentPlanning.ingestion";
import {
  chunkTextSemanticAware,
  embedTextsWithRetry,
  estimateTokenCount,
} from "./contentPlanning.embedding";
import type { ContentPlanningStreamEvent } from "./contentPlanning.types";
import type { CreateContentPlanRunInput } from "./contentPlanning.types";

export type PlanKnowledgeIngestionStats = {
  chunkRowsLength: number;
  totalEmbeddingTokens: number;
  embeddingSuccess: number;
  embeddingFailed: number;
  ingestedChars: number;
  docsFound: number;
  noteDocs: number;
  linkDocs: number;
  assetDocs: number;
  failedLinks: number;
  assetParsed: number;
  assetUnsupported: number;
  assetFailed: number;
  embeddingModel: string;
};

type SendFn = (e: ContentPlanningStreamEvent) => void;

function getKnowledgeDocumentDelegate() {
  const delegate = (prisma as any).planKnowledgeDocument;
  if (!delegate) {
    throw new Error(
      "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
    );
  }
  return delegate as {
    create: (args: any) => Promise<any>;
  };
}

function getWorkspaceUploadAssetDelegate() {
  const delegate =
    (prisma as any).workspaceUploadAsset ?? (prisma as any).workspaceUploadAssets;
  if (!delegate) {
    throw new Error(
      "Workspace uploads model is unavailable. Run `npx prisma generate` and restart the backend."
    );
  }
  return delegate as {
    findMany: (args: any) => Promise<any[]>;
  };
}

function getKnowledgeChunkDelegate() {
  const delegate = (prisma as any).planKnowledgeChunk;
  if (!delegate) {
    throw new Error(
      "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
    );
  }
  return delegate as {
    create: (args: any) => Promise<any>;
  };
}

/**
 * Ingests intake knowledge into PlanKnowledgeDocument + PlanKnowledgeChunk with embeddings.
 * Emits the same SSE shapes as `streamCreateAndRun` (agent_step, agent_metric, …).
 */
export async function ingestPlanKnowledgeFromIntake(params: {
  workspaceId: string;
  planId: string;
  runId: string;
  runBase: { runId: string; workspaceId: string; planId: string };
  knowledgeBase: CreateContentPlanRunInput["intake"]["knowledgeBase"];
  nowIso: () => string;
  send: SendFn;
}): Promise<PlanKnowledgeIngestionStats> {
  const { workspaceId, planId, runId, runBase, knowledgeBase, nowIso, send } = params;

  const kb = knowledgeBase ?? {};
  const notes = Array.isArray(kb.notes)
    ? kb.notes
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, config.contentPlanning.maxNotesPerRun)
    : [];
  const links = Array.isArray(kb.links)
    ? kb.links
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, config.contentPlanning.maxLinksPerRun)
    : [];
  const assetIds = Array.isArray(kb.assetIds)
    ? kb.assetIds
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, config.contentPlanning.maxAssetsPerRun)
    : [];

  const knowledgeDocuments = getKnowledgeDocumentDelegate();
  const uploads = getWorkspaceUploadAssetDelegate();

  let noteDocs = 0;
  let linkDocs = 0;
  let assetDocs = 0;
  let failedLinks = 0;
  let assetParsed = 0;
  let assetUnsupported = 0;
  let assetFailed = 0;
  let ingestedChars = 0;

  const createdDocuments: Array<{ id: string; rawText: string | null }> = [];

  for (const note of notes) {
    const created = await knowledgeDocuments.create({
      data: {
        planId,
        workspaceId,
        sourceType: "NOTE",
        sourceLabel: "Note",
        rawText: note,
        metadataJson: {
          source: "intake.knowledgeBase.notes",
          runId,
          length: note.length,
        },
      },
    });
    createdDocuments.push({
      id: created.id as string,
      rawText: note,
    });
    ingestedChars += note.length;
    noteDocs += 1;
  }
  if (noteDocs > 0) {
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "notes_ingested",
      metricValue: noteDocs,
    });
  }

  for (const link of links) {
    try {
      const extracted = await fetchLinkContentWithRetry(link, 2);
      const created = await knowledgeDocuments.create({
        data: {
          planId,
          workspaceId,
          sourceType: "LINK",
          sourceLabel: extracted.title ?? link.slice(0, 240),
          sourceUrl: link,
          rawText: extracted.text,
          metadataJson: {
            source: "intake.knowledgeBase.links",
            runId,
            extractedChars: extracted.text.length,
          },
        },
      });
      createdDocuments.push({
        id: created.id as string,
        rawText: extracted.text,
      });
      ingestedChars += extracted.text.length;
      linkDocs += 1;
    } catch {
      const created = await knowledgeDocuments.create({
        data: {
          planId,
          workspaceId,
          sourceType: "LINK",
          sourceLabel: link.slice(0, 240),
          sourceUrl: link,
          rawText: null,
          metadataJson: {
            source: "intake.knowledgeBase.links",
            runId,
            extractionStatus: "failed",
          },
        },
      });
      createdDocuments.push({
        id: created.id as string,
        rawText: null,
      });
      failedLinks += 1;
    }
  }
  if (linkDocs > 0) {
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "links_ingested",
      metricValue: linkDocs,
    });
  }
  if (failedLinks > 0) {
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "links_failed",
      metricValue: failedLinks,
    });
  }

  if (assetIds.length > 0) {
    const rows = await uploads.findMany({
      where: {
        workspaceId,
        id: { in: assetIds },
      },
      select: {
        id: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
      },
    });
    for (const asset of rows) {
      const extraction = await extractAssetText(asset.url, asset.mimeType);
      const created = await knowledgeDocuments.create({
        data: {
          planId,
          workspaceId,
          sourceType: "FILE",
          sourceLabel: asset.url,
          assetId: asset.id,
          rawText: extraction.text ?? null,
          metadataJson: {
            source: "intake.knowledgeBase.assetIds",
            runId,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            extractionStatus: extraction.status,
            parser: extraction.parser,
            pageCount: typeof extraction.pageCount === "number" ? extraction.pageCount : null,
            extractionReason: extraction.reason ?? null,
          },
        },
      });
      createdDocuments.push({
        id: created.id as string,
        rawText: extraction.text ?? null,
      });
      if (extraction.text) {
        ingestedChars += extraction.text.length;
      }
      assetDocs += 1;
      if (extraction.status === "parsed") {
        assetParsed += 1;
      } else if (extraction.status === "unsupported") {
        assetUnsupported += 1;
      } else {
        assetFailed += 1;
      }
    }
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "assets_attached",
      metricValue: assetDocs,
    });
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "assets_parsed",
      metricValue: assetParsed,
    });
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "ingestion",
      metricKey: "assets_unsupported",
      metricValue: assetUnsupported,
    });
    if (assetFailed > 0) {
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: nowIso(),
        agent: "ingestion",
        metricKey: "assets_failed",
        metricValue: assetFailed,
      });
    }
  }

  const docsFound = noteDocs + linkDocs + assetDocs;
  if (ingestedChars > config.contentPlanning.maxIngestedCharsPerRun) {
    throw new Error(
      `Run exceeds max ingested chars (${config.contentPlanning.maxIngestedCharsPerRun})`
    );
  }
  send({
    type: "agent_metric",
    ...runBase,
    timestamp: nowIso(),
    agent: "ingestion",
    metricKey: "documents_found",
    metricValue: docsFound,
  });
  send({
    type: "agent_metric",
    ...runBase,
    timestamp: nowIso(),
    agent: "ingestion",
    metricKey: "ingested_chars",
    metricValue: ingestedChars,
  });
  send({
    type: "agent_step",
    ...runBase,
    timestamp: nowIso(),
    agent: "ingestion",
    label: "Collecting and converting plan knowledge sources",
    status: "completed",
  });

  send({
    type: "agent_step",
    ...runBase,
    timestamp: nowIso(),
    agent: "chunker",
    label: "Chunking source content into retrieval units",
    status: "running",
  });
  send({
    type: "agent_reasoning_summary",
    ...runBase,
    timestamp: nowIso(),
    agent: "chunker",
    summary:
      "Chunking transforms long documents into focused retrieval units for better semantic search quality.",
    confidence: "high",
    assumptions: [],
  });

  const knowledgeChunks = getKnowledgeChunkDelegate();
  const chunkRows: Array<{
    documentId: string;
    chunkIndex: number;
    text: string;
    tokenCount: number;
    chunkingStrategy: string;
  }> = [];
  for (const doc of createdDocuments) {
    const raw = doc.rawText?.trim();
    if (!raw) continue;
    const chunksForDoc = chunkTextSemanticAware(raw, 800, 100);
    chunksForDoc.forEach((c, idx) => {
      chunkRows.push({
        documentId: doc.id,
        chunkIndex: idx,
        text: c.text,
        tokenCount: estimateTokenCount(c.text),
        chunkingStrategy: c.strategy,
      });
    });
  }
  if (chunkRows.length > config.contentPlanning.maxChunksPerRun) {
    throw new Error(`Run exceeds max chunks (${config.contentPlanning.maxChunksPerRun})`);
  }
  const totalEmbeddingTokens = chunkRows.reduce(
    (sum, row) => sum + row.tokenCount,
    0
  );
  if (totalEmbeddingTokens > config.contentPlanning.maxEmbeddingTokensPerRun) {
    throw new Error(
      `Run exceeds max embedding tokens (${config.contentPlanning.maxEmbeddingTokensPerRun})`
    );
  }

  send({
    type: "agent_metric",
    ...runBase,
    timestamp: nowIso(),
    agent: "chunker",
    metricKey: "chunks_created",
    metricValue: chunkRows.length,
  });
  send({
    type: "agent_metric",
    ...runBase,
    timestamp: nowIso(),
    agent: "chunker",
    metricKey: "embedding_tokens_total",
    metricValue: totalEmbeddingTokens,
  });
  send({
    type: "agent_step",
    ...runBase,
    timestamp: nowIso(),
    agent: "chunker",
    label: "Chunking source content into retrieval units",
    status: "completed",
  });

  send({
    type: "agent_step",
    ...runBase,
    timestamp: nowIso(),
    agent: "embedding",
    label: "Generating OpenAI embeddings for chunks",
    status: "running",
  });
  send({
    type: "agent_reasoning_summary",
    ...runBase,
    timestamp: nowIso(),
    agent: "embedding",
    summary:
      "Embedding each chunk enables semantic retrieval aligned to user intent and plan context.",
    confidence: "high",
    assumptions: [],
  });

  let embeddingSuccess = 0;
  let embeddingFailed = 0;
  const batchSize = 32;
  const embeddingModelUsed = config.openai.embeddingModel;
  for (let i = 0; i < chunkRows.length; i += batchSize) {
    const batch = chunkRows.slice(i, i + batchSize);
    try {
      const vectors = await embedTextsWithRetry(batch.map((x) => x.text), 2);
      for (let j = 0; j < batch.length; j += 1) {
        const row = batch[j]!;
        const embedding = vectors[j] ?? null;
        await knowledgeChunks.create({
          data: {
            planId,
            workspaceId,
            documentId: row.documentId,
            chunkIndex: row.chunkIndex,
            text: row.text,
            tokenCount: row.tokenCount,
            embedding: embedding as unknown as object,
            embeddingModel: embeddingModelUsed,
            embeddingDim: Array.isArray(embedding) ? embedding.length : null,
            embeddingVersion: "v1",
            metadataJson: {
              source: "b4_chunk_embed",
              chunkingStrategy: row.chunkingStrategy,
            },
          },
        });
        if (embedding) {
          embeddingSuccess += 1;
        } else {
          embeddingFailed += 1;
        }
      }
    } catch {
      for (const row of batch) {
        await knowledgeChunks.create({
          data: {
            planId,
            workspaceId,
            documentId: row.documentId,
            chunkIndex: row.chunkIndex,
            text: row.text,
            tokenCount: row.tokenCount,
            embedding: null,
            embeddingModel: embeddingModelUsed,
            embeddingDim: null,
            embeddingVersion: "v1",
            metadataJson: {
              source: "b4_chunk_embed",
              embeddingStatus: "failed",
              chunkingStrategy: row.chunkingStrategy,
            },
          },
        });
        embeddingFailed += 1;
      }
    }
  }

  send({
    type: "agent_metric",
    ...runBase,
    timestamp: nowIso(),
    agent: "embedding",
    metricKey: "embedding_success",
    metricValue: embeddingSuccess,
  });
  if (embeddingFailed > 0) {
    send({
      type: "agent_metric",
      ...runBase,
      timestamp: nowIso(),
      agent: "embedding",
      metricKey: "embedding_failed",
      metricValue: embeddingFailed,
    });
  }
  send({
    type: "agent_step",
    ...runBase,
    timestamp: nowIso(),
    agent: "embedding",
    label: "Generating OpenAI embeddings for chunks",
    status: "completed",
  });

  return {
    chunkRowsLength: chunkRows.length,
    totalEmbeddingTokens,
    embeddingSuccess,
    embeddingFailed,
    ingestedChars,
    docsFound,
    noteDocs,
    linkDocs,
    assetDocs,
    failedLinks,
    assetParsed,
    assetUnsupported,
    assetFailed,
    embeddingModel: embeddingModelUsed,
  };
}
