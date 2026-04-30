import prisma from "../../shared/database/prisma";
import type { Response } from "express";
import { workspacesService } from "../workspaces/workspaces.service";
import { enqueueContentPlanRun } from "./contentPlanning.queue";
import { getContentPlanQueuePressure } from "./contentPlanning.queue";
import { extractAssetText, fetchLinkContentWithRetry } from "./contentPlanning.ingestion";
import {
  chunkTextSemanticAware,
  embedTextsWithRetry,
  estimateTokenCount,
} from "./contentPlanning.embedding";
import { config } from "../../shared/config";
import {
  executeAutonomousPlanningGraph,
} from "./contentPlanning.agents";
import { resolveExecutionPolicy } from "./contentPlanning.policy";
import { evaluatePlanQuality } from "./contentPlanning.evaluation";
import type {
  ContentPlanningStreamEvent,
  CreateContentPlanInput,
  CreateContentPlanRunInput,
  ListContentPlansInput,
} from "./contentPlanning.types";

type CreatePlanParams = {
  userId: string;
  workspaceId: string;
  input: CreateContentPlanInput;
};

type ListPlansParams = {
  userId: string;
  workspaceId: string;
  input: ListContentPlansInput;
};

type GetPlanParams = {
  userId: string;
  workspaceId: string;
  planId: string;
};

type CreateRunParams = {
  userId: string;
  workspaceId: string;
  planId: string;
  input: CreateContentPlanRunInput;
};

type GetRunParams = {
  userId: string;
  workspaceId: string;
  planId: string;
  runId: string;
};

export class ContentPlanningService {
  private asNumberArray(value: unknown): number[] | null {
    if (!Array.isArray(value)) return null;
    const nums = value.filter((x) => typeof x === "number") as number[];
    return nums.length ? nums : null;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    if (len === 0) return 0;
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < len; i += 1) {
      const av = a[i] ?? 0;
      const bv = b[i] ?? 0;
      dot += av * bv;
      magA += av * av;
      magB += bv * bv;
    }
    if (!magA || !magB) return 0;
    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
  }

  private writeSse(res: Response, payload: ContentPlanningStreamEvent): void {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  private nowIso(): string {
    return new Date().toISOString();
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private getContentPlanDelegate() {
    const delegate = (prisma as any).contentPlan;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      create: (args: any) => Promise<any>;
      findMany: (args: any) => Promise<any[]>;
      findFirst: (args: any) => Promise<any>;
    };
  }

  private getContentPlanRunDelegate() {
    const delegate = (prisma as any).contentPlanRun;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      create: (args: any) => Promise<any>;
      findFirst: (args: any) => Promise<any>;
      update: (args: any) => Promise<any>;
      count: (args: any) => Promise<number>;
    };
  }

  private getKnowledgeDocumentDelegate() {
    const delegate = (prisma as any).planKnowledgeDocument;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      create: (args: any) => Promise<any>;
      findMany: (args: any) => Promise<any[]>;
      update: (args: any) => Promise<any>;
    };
  }

  private getWorkspaceUploadAssetDelegate() {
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

  private getKnowledgeChunkDelegate() {
    const delegate = (prisma as any).planKnowledgeChunk;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      create: (args: any) => Promise<any>;
      findMany: (args: any) => Promise<any[]>;
      update: (args: any) => Promise<any>;
    };
  }

  private getContentPlanItemDelegate() {
    const delegate = (prisma as any).contentPlanItem;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      createMany: (args: any) => Promise<any>;
      deleteMany: (args: any) => Promise<any>;
      findMany: (args: any) => Promise<any[]>;
    };
  }

  private getAgentStepLogDelegate() {
    const delegate = (prisma as any).agentStepLog;
    if (!delegate) {
      throw new Error(
        "Content planning models are unavailable. Run `npx prisma generate` and restart the backend."
      );
    }
    return delegate as {
      create: (args: any) => Promise<any>;
    };
  }

  private getRunPolicySnapshotDelegate() {
    const delegate = (prisma as any).runPolicySnapshot;
    if (!delegate) return null;
    return delegate as { create: (args: any) => Promise<any> };
  }

  private getRunDecisionLogDelegate() {
    const delegate = (prisma as any).runDecisionLog;
    if (!delegate) return null;
    return delegate as { createMany: (args: any) => Promise<any> };
  }

  private getToolCallAuditDelegate() {
    const delegate = (prisma as any).toolCallAudit;
    if (!delegate) return null;
    return delegate as { create: (args: any) => Promise<any> };
  }

  private getPromptAuditDelegate() {
    const delegate = (prisma as any).promptAudit;
    if (!delegate) return null;
    return delegate as { create: (args: any) => Promise<any> };
  }

  private getRetrievalAuditDelegate() {
    const delegate = (prisma as any).retrievalAudit;
    if (!delegate) return null;
    return delegate as { create: (args: any) => Promise<any> };
  }

  private getRunDiagnosticsDelegate() {
    return {
      run: this.getContentPlanRunDelegate(),
      items: this.getContentPlanItemDelegate(),
      stepLogs: this.getAgentStepLogDelegate(),
    };
  }

  private assertRunStatusTransition(current: string, next: string) {
    const allowed: Record<string, string[]> = {
      PENDING: ["RUNNING", "FAILED", "CANCELLED"],
      RUNNING: ["COMPLETED", "FAILED", "CANCELLED"],
      COMPLETED: [],
      FAILED: [],
      CANCELLED: [],
    };
    const currentAllowed = allowed[current] ?? [];
    if (!currentAllowed.includes(next)) {
      throw new Error(`Invalid run transition: ${current} -> ${next}`);
    }
  }

  private logOpsMetric(event: string, payload: Record<string, unknown>) {
    console.info(
      JSON.stringify({
        module: "contentPlanning",
        event,
        ts: this.nowIso(),
        ...payload,
      })
    );
  }

  private async assertWorkspaceRunCapacity(workspaceId: string): Promise<void> {
    const runs = this.getContentPlanRunDelegate();
    const running = await runs.count({
      where: {
        workspaceId,
        status: "RUNNING",
      },
    });
    if (running >= config.contentPlanning.maxConcurrentRunsPerWorkspace) {
      throw new Error("Too many concurrent runs for this workspace");
    }
    const queuePressure = await getContentPlanQueuePressure();
    if (
      queuePressure.pressureScore >=
      config.contentPlanning.queuePressureRejectThreshold
    ) {
      throw new Error("System is under high load. Please retry shortly");
    }
  }

  async createPlan({ userId, workspaceId, input }: CreatePlanParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    return plans.create({
      data: {
        workspaceId,
        createdById: userId,
        topic: input.topic,
        goal: input.goal,
        postCount: input.postCount,
      },
    });
  }

  async listPlans({ userId, workspaceId, input }: ListPlansParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    const limit = Math.max(1, Math.min(50, Number(input.limit) || 10));
    const rows = await plans.findMany({
      where: {
        workspaceId,
        ...(input.status ? { status: input.status.toUpperCase() } : {}),
      },
      take: limit + 1,
      ...(input.cursor
        ? {
            skip: 1,
            cursor: { id: input.cursor },
          }
        : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;
    return { items, nextCursor };
  }

  async getPlan({ userId, workspaceId, planId }: GetPlanParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    const row = await plans.findFirst({
      where: { id: planId, workspaceId },
      include: {
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
    if (!row) {
      throw new Error("Not found");
    }
    return row;
  }

  async createRun({ userId, workspaceId, planId, input }: CreateRunParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    await this.assertWorkspaceRunCapacity(workspaceId);
    const plans = this.getContentPlanDelegate();
    const existingPlan = await plans.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true },
    });
    if (!existingPlan) {
      throw new Error("Not found");
    }
    const runs = this.getContentPlanRunDelegate();
    if (input.idempotencyKey) {
      const existingRun = await runs.findFirst({
        where: {
          workspaceId,
          userId,
          planId,
          idempotencyKey: input.idempotencyKey,
        },
      });
      if (existingRun) {
        return {
          run: existingRun,
          wasIdempotentReplay: true,
          enqueueAccepted: true,
        };
      }
    }

    const run = await runs.create({
      data: {
        planId,
        workspaceId,
        userId,
        idempotencyKey: input.idempotencyKey ?? null,
        status: "PENDING",
        intake: input.intake as object,
      },
    });

    try {
      const queueJobId = await enqueueContentPlanRun({
        runId: run.id,
        workspaceId,
        planId,
        userId,
      });
      const updated = await runs.update({
        where: { id: run.id },
        data: { queueJobId },
      });
      return {
        run: updated,
        wasIdempotentReplay: false,
        enqueueAccepted: true,
      };
    } catch (e) {
      const latest = await runs.findFirst({
        where: { id: run.id },
        select: { id: true, status: true },
      });
      if (latest?.status) {
        this.assertRunStatusTransition(String(latest.status), "FAILED");
      }
      const failed = await runs.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          errorMessage:
            e instanceof Error
              ? `Queue enqueue failed: ${e.message}`.slice(0, 4000)
              : "Queue enqueue failed",
        },
      });
      return {
        run: failed,
        wasIdempotentReplay: false,
        enqueueAccepted: false,
      };
    }
  }

  async streamCreateAndRun(
    res: Response,
    userId: string,
    workspaceId: string,
    planId: string,
    input: CreateContentPlanRunInput
  ): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    await this.assertWorkspaceRunCapacity(workspaceId);
    const plans = this.getContentPlanDelegate();
    const existingPlan = await plans.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true },
    });
    if (!existingPlan) {
      throw new Error("Not found");
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    const runs = this.getContentPlanRunDelegate();
    const run = await runs.create({
      data: {
        planId,
        workspaceId,
        userId,
        idempotencyKey: input.idempotencyKey ?? null,
        status: "RUNNING",
        intake: input.intake as object,
      },
    });

    const send = (payload: ContentPlanningStreamEvent) => this.writeSse(res, payload);
    const runBase = {
      runId: run.id,
      workspaceId,
      planId,
    };
    const heartbeat = setInterval(() => {
      send({
        type: "heartbeat",
        ...runBase,
        timestamp: this.nowIso(),
        status: "running",
      });
    }, 2000);

    try {
      send({
        type: "run_started",
        ...runBase,
        timestamp: this.nowIso(),
      });

      const postCount = Number((input.intake as Record<string, unknown>).postCount) || 3;

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner",
        label: "Understanding your request and plan constraints",
        status: "running",
      });
      send({
        type: "agent_reasoning_summary",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner",
        summary:
          "We lock topic, goal, and target post count first so ingestion and retrieval stay aligned.",
        confidence: "high",
        assumptions: [],
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner",
        metricKey: "target_posts",
        metricValue: postCount,
      });
      await this.sleep(300);
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner",
        label: "Understanding your request and plan constraints",
        status: "completed",
      });

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "ingestion",
        label: "Collecting and converting plan knowledge sources",
        status: "running",
      });
      send({
        type: "agent_reasoning_summary",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "ingestion",
        summary:
          "Plan quality depends on source quality, so we extract notes, links, and attachments before strategy.",
        confidence: "high",
        assumptions: [],
      });

      const kb = input.intake.knowledgeBase ?? {};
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

      const knowledgeDocuments = this.getKnowledgeDocumentDelegate();
      const uploads = this.getWorkspaceUploadAssetDelegate();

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
          timestamp: this.nowIso(),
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
          timestamp: this.nowIso(),
          agent: "ingestion",
          metricKey: "links_ingested",
          metricValue: linkDocs,
        });
      }
      if (failedLinks > 0) {
        send({
          type: "agent_metric",
          ...runBase,
          timestamp: this.nowIso(),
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
                mimeType: asset.mimeType,
                sizeBytes: asset.sizeBytes,
                extractionStatus: extraction.status,
                parser: extraction.parser,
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
          timestamp: this.nowIso(),
          agent: "ingestion",
          metricKey: "assets_attached",
          metricValue: assetDocs,
        });
        send({
          type: "agent_metric",
          ...runBase,
          timestamp: this.nowIso(),
          agent: "ingestion",
          metricKey: "assets_parsed",
          metricValue: assetParsed,
        });
        send({
          type: "agent_metric",
          ...runBase,
          timestamp: this.nowIso(),
          agent: "ingestion",
          metricKey: "assets_unsupported",
          metricValue: assetUnsupported,
        });
        if (assetFailed > 0) {
          send({
            type: "agent_metric",
            ...runBase,
            timestamp: this.nowIso(),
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
        timestamp: this.nowIso(),
        agent: "ingestion",
        metricKey: "documents_found",
        metricValue: docsFound,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "ingestion",
        metricKey: "ingested_chars",
        metricValue: ingestedChars,
      });
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "ingestion",
        label: "Collecting and converting plan knowledge sources",
        status: "completed",
      });

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "chunker",
        label: "Chunking source content into retrieval units",
        status: "running",
      });
      send({
        type: "agent_reasoning_summary",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "chunker",
        summary:
          "Chunking transforms long documents into focused retrieval units for better semantic search quality.",
        confidence: "high",
        assumptions: [],
      });

      const knowledgeChunks = this.getKnowledgeChunkDelegate();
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
        throw new Error(
          `Run exceeds max chunks (${config.contentPlanning.maxChunksPerRun})`
        );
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
        timestamp: this.nowIso(),
        agent: "chunker",
        metricKey: "chunks_created",
        metricValue: chunkRows.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "chunker",
        metricKey: "embedding_tokens_total",
        metricValue: totalEmbeddingTokens,
      });
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "chunker",
        label: "Chunking source content into retrieval units",
        status: "completed",
      });

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "embedding",
        label: "Generating OpenAI embeddings for chunks",
        status: "running",
      });
      send({
        type: "agent_reasoning_summary",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "embedding",
        summary:
          "Embedding each chunk enables semantic retrieval aligned to user intent and plan context.",
        confidence: "high",
        assumptions: [],
      });

      let embeddingSuccess = 0;
      let embeddingFailed = 0;
      const batchSize = 32;
      const embeddingModel = config.openai.embeddingModel;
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
                embeddingModel,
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
                embeddingModel,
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
        timestamp: this.nowIso(),
        agent: "embedding",
        metricKey: "embedding_success",
        metricValue: embeddingSuccess,
      });
      if (embeddingFailed > 0) {
        send({
          type: "agent_metric",
          ...runBase,
          timestamp: this.nowIso(),
          agent: "embedding",
          metricKey: "embedding_failed",
          metricValue: embeddingFailed,
        });
      }
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "embedding",
        label: "Generating OpenAI embeddings for chunks",
        status: "completed",
      });

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        label: "Searching and ranking relevant evidence",
        status: "running",
      });
      send({
        type: "agent_reasoning_summary",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        summary:
          "We rank plan-scoped chunks by semantic similarity to your topic, goal, and audience context.",
        confidence: "high",
        assumptions: [],
      });

      const queryText = [
        String(input.intake.topic ?? ""),
        String(input.intake.goal ?? ""),
        Array.isArray(input.intake.audiences)
          ? input.intake.audiences.join(", ")
          : "",
        String(input.intake.audienceNotes ?? ""),
      ]
        .map((x) => x.trim())
        .filter(Boolean)
        .join("\n");
      const queryEmbeddingArr = await embedTextsWithRetry(
        [queryText || "content planning"],
        2
      );
      const queryEmbedding = queryEmbeddingArr[0] ?? [];
      const chunksDelegate = this.getKnowledgeChunkDelegate();
      const allChunks = await chunksDelegate.findMany({
        where: {
          workspaceId,
          planId,
          embedding: { not: null },
        },
        include: {
          document: {
            select: {
              id: true,
              sourceType: true,
              sourceLabel: true,
            },
          },
        },
      });

      const ranked = allChunks
        .map((row) => {
          const emb = this.asNumberArray(row.embedding);
          const score = emb ? this.cosineSimilarity(queryEmbedding, emb) : -1;
          return {
            row,
            score,
          };
        })
        .filter((x) => Number.isFinite(x.score) && x.score > 0)
        .sort((a, b) => b.score - a.score);

      const queuePressure = await getContentPlanQueuePressure();
      const degradedMode =
        chunkRows.length > 1200 ||
        embeddingFailed > Math.max(10, embeddingSuccess * 0.3) ||
        queuePressure.pressureScore >=
          config.contentPlanning.queuePressureDegradedThreshold;
      const desiredTopK = degradedMode
        ? config.contentPlanning.retrievalTopKDegraded
        : config.contentPlanning.retrievalTopK;
      const topK = Math.min(desiredTopK, ranked.length);
      const selected = ranked.slice(0, topK);
      const topSources = Array.from(
        new Set(
          selected
            .map((x) => String(x.row.document?.sourceLabel || "").trim())
            .filter(Boolean)
        )
      ).slice(0, 5);
      const distinctDocuments = new Set(
        selected.map((x) => String(x.row.documentId))
      ).size;

      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        metricKey: "documents_found",
        metricValue: distinctDocuments,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        metricKey: "chunks_selected",
        metricValue: selected.length,
      });
      send({
        type: "retrieval_result",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        documentsFound: distinctDocuments,
        chunksSelected: selected.length,
        topSources,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        metricKey: "degraded_mode",
        metricValue: degradedMode ? 1 : 0,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        metricKey: "queue_pressure_score",
        metricValue: queuePressure.pressureScore,
      });
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "retriever",
        label: "Searching and ranking relevant evidence",
        status: "completed",
      });

      const topEvidence = selected.slice(0, 20).map((x) => ({
        chunkId: String(x.row.id),
        documentId: String(x.row.documentId),
        score: Number(x.score.toFixed(6)),
        sourceLabel: x.row.document?.sourceLabel ?? null,
        sourceType: x.row.document?.sourceType ?? null,
        textPreview: String(x.row.text ?? "").slice(0, 240),
      }));

      const documentQuality = new Map<
        string,
        { bestScore: number; selectedHits: number; sourceType: string | null }
      >();
      for (const entry of selected) {
        const docId = String(entry.row.documentId);
        const current = documentQuality.get(docId) ?? {
          bestScore: 0,
          selectedHits: 0,
          sourceType: entry.row.document?.sourceType
            ? String(entry.row.document.sourceType)
            : null,
        };
        current.bestScore = Math.max(current.bestScore, entry.score);
        current.selectedHits += 1;
        documentQuality.set(docId, current);
      }
      await Promise.all(
        Array.from(documentQuality.entries()).map(async ([documentId, q]) => {
          const previous = await knowledgeDocuments.findMany({
            where: { id: documentId },
            select: { id: true, metadataJson: true },
            take: 1,
          });
          const existing = (previous[0]?.metadataJson ?? {}) as Record<string, unknown>;
          const prevQuality = Number(existing.sourceQualityScore ?? 0);
          const observed = Number((q.bestScore * 100).toFixed(2));
          const updatedQuality = Number((prevQuality * 0.7 + observed * 0.3).toFixed(2));
          await knowledgeDocuments.update({
            where: { id: documentId },
            data: {
              metadataJson: {
                ...existing,
                sourceQualityScore: updatedQuality,
                sourceQualityLastObserved: this.nowIso(),
                sourceQualitySelectedHits: q.selectedHits,
                sourceType: q.sourceType,
              },
            },
          });
        })
      );

      const graphNodeMeta: Record<
        "strategy" | "planner" | "critic" | "finalizer",
        { agent: string; label: string; reasoning: string }
      > = {
        strategy: {
          agent: "strategist",
          label: "Building high-level content strategy",
          reasoning:
            "Strategy aligns content pillars and audience intents before generating concrete post ideas.",
        },
        planner: {
          agent: "planner",
          label: "Drafting post plan items",
          reasoning:
            "Planner creates sequenced post ideas mapped to strategy pillars and cited evidence.",
        },
        critic: {
          agent: "critic",
          label: "Reviewing quality, duplication, and evidence support",
          reasoning:
            "Critic enforces non-duplication and removes weakly supported ideas before final output.",
        },
        finalizer: {
          agent: "finalizer",
          label: "Finalizing plan artifacts and persisting items",
          reasoning: "Finalizer prepares graph outputs for persistence-safe storage.",
        },
      };

      const stepLogs = this.getAgentStepLogDelegate();
      const stepStartedAt = new Map<string, number>();

      const executionPolicy = resolveExecutionPolicy({ workspaceId, planId });
      const policySnapshots = this.getRunPolicySnapshotDelegate();
      const promptAudits = this.getPromptAuditDelegate();
      const retrievalAudits = this.getRetrievalAuditDelegate();
      const toolAudits = this.getToolCallAuditDelegate();
      const decisionLogs = this.getRunDecisionLogDelegate();

      if (policySnapshots) {
        await policySnapshots.create({
          data: {
            runId: run.id,
            workspaceId,
            planId,
            policyJson: executionPolicy as any,
          },
        });
      }
      if (promptAudits) {
        await promptAudits.create({
          data: {
            runId: run.id,
            workspaceId,
            planId,
            promptId: "content-planning-supervisor",
            promptVersion: "v1.0.0",
            promptHash: "content-planning-supervisor-v1.0.0",
          },
        });
      }
      if (retrievalAudits) {
        await retrievalAudits.create({
          data: {
            runId: run.id,
            workspaceId,
            planId,
            queryText: queryText.slice(0, 2000),
            chunksSelected: selected.length,
            documentsFound: distinctDocuments,
            topSourcesJson: topSources as any,
          },
        });
      }

      const graphResult = await executeAutonomousPlanningGraph({
        workspaceId,
        planId,
        runId: run.id,
        intake: input.intake as Record<string, unknown>,
        evidence: topEvidence,
        targetCount: postCount,
        hooks: {
          onNodeStart: async (node) => {
            const meta = graphNodeMeta[node];
            stepStartedAt.set(node, Date.now());
            await stepLogs.create({
              data: {
                runId: run.id,
                userId,
                agentName: meta.agent,
                stepLabel: meta.label,
                status: "RUNNING",
                inputRef: {
                  node,
                },
              },
            });
            send({
              type: "agent_step",
              ...runBase,
              timestamp: this.nowIso(),
              agent: meta.agent,
              label: meta.label,
              status: "running",
            });
            send({
              type: "agent_reasoning_summary",
              ...runBase,
              timestamp: this.nowIso(),
              agent: meta.agent,
              summary: meta.reasoning,
              confidence: "high",
              assumptions: [],
            });
          },
          onNodeComplete: async (node) => {
            const meta = graphNodeMeta[node];
            const started = stepStartedAt.get(node);
            const latencyMs =
              typeof started === "number" ? Math.max(1, Date.now() - started) : null;
            await stepLogs.create({
              data: {
                runId: run.id,
                userId,
                agentName: meta.agent,
                stepLabel: meta.label,
                status: "COMPLETED",
                latencyMs,
                outputRef: {
                  node,
                },
              },
            });
            send({
              type: "agent_step",
              ...runBase,
              timestamp: this.nowIso(),
              agent: meta.agent,
              label: meta.label,
              status: "completed",
            });
          },
          onNodeError: async (node, error) => {
            const meta = graphNodeMeta[node];
            const started = stepStartedAt.get(node);
            const latencyMs =
              typeof started === "number" ? Math.max(1, Date.now() - started) : null;
            await stepLogs.create({
              data: {
                runId: run.id,
                userId,
                agentName: meta.agent,
                stepLabel: meta.label,
                status: "FAILED",
                latencyMs,
                outputRef: {
                  node,
                  error:
                    error instanceof Error ? error.message.slice(0, 1000) : "Unknown error",
                },
              },
            });
          },
          onToolEvent: async (event) => {
            const meta = graphNodeMeta[event.node];
            send({
              type: "policy_check",
              ...runBase,
              timestamp: this.nowIso(),
              status: event.status === "failed" ? "blocked" : "approved",
              stage: event.node,
              actionType: "TOOL_CALL",
              targetName: event.toolName,
              reason: event.errorMessage,
            });
            if (toolAudits) {
              await toolAudits.create({
                data: {
                  runId: run.id,
                  workspaceId,
                  planId,
                  stage: event.node,
                  toolName: event.toolName,
                  status: event.status.toUpperCase(),
                  inputSummary: event.inputSummary ?? null,
                  outputSummary: event.outputSummary ?? null,
                  durationMs: event.durationMs ?? null,
                  errorMessage: event.errorMessage ?? null,
                },
              });
            }
            send({
              type: "agent_tool_call",
              ...runBase,
              timestamp: this.nowIso(),
              agent: meta.agent,
              toolName: event.toolName,
              status: event.status,
              inputSummary: event.inputSummary,
              outputSummary: event.outputSummary,
              durationMs: event.durationMs,
              errorMessage: event.errorMessage,
            });
            send({
              type: "tool_call_audit",
              ...runBase,
              timestamp: this.nowIso(),
              stage: event.node,
              toolName: event.toolName,
              status:
                event.status === "running"
                  ? "approved"
                  : event.status === "completed"
                  ? "completed"
                  : "failed",
              durationMs: event.durationMs,
              errorMessage: event.errorMessage,
            });
          },
        },
      });

      const strategy = graphResult.strategy;
      const draftedItems = graphResult.draftedItems;
      const critic = graphResult.critic;
      const finalizedItems = graphResult.finalItems;
      const quality = evaluatePlanQuality({
        items: finalizedItems,
        topic: String((input.intake as any)?.topic ?? ""),
        goal: String((input.intake as any)?.goal ?? ""),
      });

      if (decisionLogs && graphResult.supervisorTrace.length > 0) {
        await decisionLogs.createMany({
          data: graphResult.supervisorTrace.map((d, idx) => ({
            runId: run.id,
            workspaceId,
            planId,
            sequence: idx + 1,
            decisionJson: d as any,
            validationStatus: "APPROVED",
          })),
        });
      }
      for (const d of graphResult.supervisorTrace) {
        send({
          type: "router_decision",
          ...runBase,
          timestamp: this.nowIso(),
          decisionIntent: d.decisionIntent || d.reason,
          nextAction: d.nextAction,
          targetName: d.targetName,
          confidence: d.reasoningState.confidence,
        });
      }

      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "strategist",
        metricKey: "content_pillars",
        metricValue: strategy.contentPillars.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner",
        metricKey: "posts_generated",
        metricValue: draftedItems.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "critic",
        metricKey: "posts_after_review",
        metricValue: finalizedItems.length,
      });

      const planItems = this.getContentPlanItemDelegate();
      await planItems.deleteMany({
        where: { planId, runId: run.id },
      });
      await planItems.createMany({
        data: finalizedItems.map((item) => ({
          planId,
          runId: run.id,
          sequence: item.sequence,
          title: item.title.slice(0, 240),
          type: item.type,
          description: item.description,
          status: "IDEA",
          citationsJson: {
            chunkIds: item.citationChunkIds,
            rationale: item.rationale,
          },
        })),
      });
      await (prisma as any).contentPlan.update({
        where: { id: planId },
        data: { status: "IN_PROGRESS" },
      });
      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "finalizer",
        label: "Finalizing plan artifacts and persisting items",
        status: "completed",
      });

      const final = {
        summary: `Generated ${finalizedItems.length} curated posts from ${selected.length} ranked evidence chunks via LangGraph orchestration.`,
        postCount,
        documents: docsFound,
        chunks: chunkRows.length,
        embeddingSuccess,
        embeddingFailed,
        retrieval: {
          documentsFound: distinctDocuments,
          chunksSelected: selected.length,
          topSources,
        },
        strategy,
        criticSummary: critic.summary,
        items: finalizedItems,
        quality,
        supervisorTrace: graphResult.supervisorTrace,
        executionPolicy,
        ingestion: {
          notes: noteDocs,
          links: linkDocs,
          linksFailed: failedLinks,
          assets: assetDocs,
          assetsParsed: assetParsed,
          assetsUnsupported: assetUnsupported,
          assetsFailed: assetFailed,
        },
      };

      await runs.update({
        where: { id: run.id },
        data: {
          status: "COMPLETED",
          normalized: {
            postCount,
            knowledgeBaseCounts: {
              notes: noteDocs,
              links: linkDocs,
              linksFailed: failedLinks,
              assets: assetDocs,
              assetsParsed: assetParsed,
              assetsUnsupported: assetUnsupported,
              assetsFailed: assetFailed,
            },
            chunking: {
              chunksCreated: chunkRows.length,
              embeddingSuccess,
              embeddingFailed,
              embeddingModel,
            },
          },
          strategy: {
            retrieval: {
              queryTextPreview: queryText.slice(0, 500),
              documentsFound: distinctDocuments,
              chunksSelected: selected.length,
              topEvidence: topEvidence.slice(0, 10),
              strategy,
              criticSummary: critic.summary,
              orchestration: "langgraph",
            },
          },
          final: final as object,
          errorMessage: null,
        },
      });

      send({
        type: "done",
        ...runBase,
        timestamp: this.nowIso(),
        final,
      });
      this.logOpsMetric("run_completed", {
        runId: run.id,
        workspaceId,
        planId,
        postCount,
        docsFound,
        chunksCreated: chunkRows.length,
        embeddingSuccess,
        embeddingFailed,
        retrievalTopK: selected.length,
        queuePressureScore: queuePressure.pressureScore,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Stream run failed";
      await runs.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          errorMessage: message.slice(0, 4000),
        },
      });
      send({
        type: "error",
        ...runBase,
        timestamp: this.nowIso(),
        message: message.slice(0, 800),
      });
      this.logOpsMetric("run_failed", {
        runId: run.id,
        workspaceId,
        planId,
        message: message.slice(0, 400),
      });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  }

  async getRun({ userId, workspaceId, planId, runId }: GetRunParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const runs = this.getContentPlanRunDelegate();
    const run = await runs.findFirst({
      where: { id: runId, planId, workspaceId },
    });
    if (!run) {
      throw new Error("Not found");
    }
    return run;
  }

  async getRunDiagnostics({
    userId,
    workspaceId,
    planId,
    runId,
  }: GetRunParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const runs = this.getContentPlanRunDelegate();
    const run = await runs.findFirst({
      where: { id: runId, planId, workspaceId },
    });
    if (!run) {
      throw new Error("Not found");
    }
    const items = await this.getContentPlanItemDelegate().findMany({
      where: { runId },
      orderBy: { sequence: "asc" },
    });
    const stepLogs = await (prisma as any).agentStepLog.findMany({
      where: { runId },
      orderBy: { createdAt: "asc" },
    });
    const queuePressure = await getContentPlanQueuePressure();
    return {
      run,
      items,
      stepLogs,
      queuePressure,
    };
  }

  async getOpsHealth({
    userId,
    workspaceId,
  }: {
    userId: string;
    workspaceId: string;
  }) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const runs = this.getContentPlanRunDelegate();
    const [running, pending, failed24h, completed24h, queuePressure] =
      await Promise.all([
        runs.count({
          where: {
            workspaceId,
            status: "RUNNING",
          },
        }),
        runs.count({
          where: {
            workspaceId,
            status: "PENDING",
          },
        }),
        runs.count({
          where: {
            workspaceId,
            status: "FAILED",
            createdAt: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          },
        }),
        runs.count({
          where: {
            workspaceId,
            status: "COMPLETED",
            createdAt: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          },
        }),
        getContentPlanQueuePressure(),
      ]);

    return {
      workspaceId,
      now: this.nowIso(),
      capacity: {
        running,
        pending,
        maxConcurrentRunsPerWorkspace:
          config.contentPlanning.maxConcurrentRunsPerWorkspace,
      },
      queue: {
        waiting: queuePressure.waiting,
        active: queuePressure.active,
        delayed: queuePressure.delayed,
        pressureScore: queuePressure.pressureScore,
        degradedThreshold: config.contentPlanning.queuePressureDegradedThreshold,
        rejectThreshold: config.contentPlanning.queuePressureRejectThreshold,
      },
      last24h: {
        completed: completed24h,
        failed: failed24h,
      },
      status:
        queuePressure.pressureScore >=
        config.contentPlanning.queuePressureRejectThreshold
          ? "overloaded"
          : queuePressure.pressureScore >=
            config.contentPlanning.queuePressureDegradedThreshold
          ? "degraded"
          : "healthy",
    } as const;
  }

  async reindexKnowledgeBase({
    userId,
    workspaceId,
    planId,
    limit,
  }: {
    userId: string;
    workspaceId: string;
    planId?: string;
    limit?: number;
  }) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const chunks = this.getKnowledgeChunkDelegate();
    const take = Math.max(
      1,
      Math.min(limit || config.contentPlanning.reindexBatchSize, 1000)
    );
    const targetVersion = config.contentPlanning.embeddingVersion;

    const stale = await chunks.findMany({
      where: {
        workspaceId,
        ...(planId ? { planId } : {}),
        OR: [{ embedding: null }, { embeddingVersion: { not: targetVersion } }],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: {
        id: true,
        text: true,
      },
    });

    let success = 0;
    let failed = 0;
    const batchSize = 32;
    for (let i = 0; i < stale.length; i += batchSize) {
      const batch = stale.slice(i, i + batchSize);
      try {
        const vectors = await embedTextsWithRetry(batch.map((x) => String(x.text)), 2);
        await Promise.all(
          batch.map((row, idx) =>
            chunks.update({
              where: { id: row.id },
              data: {
                embedding: (vectors[idx] ?? null) as unknown as object,
                embeddingModel: config.openai.embeddingModel,
                embeddingDim: Array.isArray(vectors[idx]) ? vectors[idx].length : null,
                embeddingVersion: targetVersion,
              },
            })
          )
        );
        success += batch.length;
      } catch {
        failed += batch.length;
      }
    }

    this.logOpsMetric("knowledge_reindex_completed", {
      workspaceId,
      planId: planId ?? null,
      requestedLimit: take,
      staleFound: stale.length,
      success,
      failed,
      targetVersion,
    });

    return {
      workspaceId,
      planId: planId ?? null,
      targetVersion,
      requestedLimit: take,
      staleFound: stale.length,
      success,
      failed,
      completedAt: this.nowIso(),
    };
  }

  async getLearningAnalytics({
    userId,
    workspaceId,
    days,
  }: {
    userId: string;
    workspaceId: string;
    days?: number;
  }) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const runs = this.getContentPlanRunDelegate();
    const windowDays = Math.max(1, Math.min(days || 30, 180));
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    const rows = await (runs as any).findMany({
      where: {
        workspaceId,
        createdAt: { gte: since },
      },
      select: {
        id: true,
        planId: true,
        status: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "asc" }],
    });

    const totalRuns = rows.length;
    const completedRuns = rows.filter((r: any) => r.status === "COMPLETED").length;
    const failedRuns = rows.filter((r: any) => r.status === "FAILED").length;
    const plansMap = new Map<string, number>();
    for (const row of rows) {
      plansMap.set(String(row.planId), (plansMap.get(String(row.planId)) ?? 0) + 1);
    }
    const uniquePlans = plansMap.size;
    const regeneratedRuns = Array.from(plansMap.values()).reduce(
      (sum, count) => sum + Math.max(0, count - 1),
      0
    );
    const avgRunsPerPlan =
      uniquePlans > 0 ? Number((totalRuns / uniquePlans).toFixed(2)) : 0;
    const regenerationRate =
      totalRuns > 0 ? Number((regeneratedRuns / totalRuns).toFixed(4)) : 0;
    const completionRate =
      totalRuns > 0 ? Number((completedRuns / totalRuns).toFixed(4)) : 0;
    const failureRate = totalRuns > 0 ? Number((failedRuns / totalRuns).toFixed(4)) : 0;

    return {
      workspaceId,
      windowDays,
      since: since.toISOString(),
      metrics: {
        totalRuns,
        completedRuns,
        failedRuns,
        uniquePlans,
        regeneratedRuns,
        avgRunsPerPlan,
        regenerationRate,
        completionRate,
        failureRate,
      },
      computedAt: this.nowIso(),
    };
  }
}

export const contentPlanningService = new ContentPlanningService();
