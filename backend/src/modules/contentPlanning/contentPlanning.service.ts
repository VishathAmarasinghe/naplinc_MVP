import type { ContentPlanItemType, Prisma } from "@prisma/client";
import prisma from "../../shared/database/prisma";
import type { Request, Response } from "express";
import { workspacesService } from "../workspaces/workspaces.service";
import { enqueueContentPlanRun } from "./contentPlanning.queue";
import { getContentPlanQueuePressure } from "./contentPlanning.queue";
import { ingestPlanKnowledgeFromIntake } from "./contentPlanning.planKnowledgeIngestion";
import { embedTextsWithRetry } from "./contentPlanning.embedding";
import { config } from "../../shared/config";
import {
  executeAutonomousPlanningGraph,
} from "./contentPlanning.agents";
import { resolveExecutionPolicy } from "./contentPlanning.policy";
import { matchPlanItems } from "./matchPlanItems";
import { evaluatePlanQuality } from "./contentPlanning.evaluation";
import type {
  ContentPlanningStreamEvent,
  CreateContentPlanInput,
  CreateContentPlanRunInput,
  ListContentPlansInput,
  UpdateContentPlanManualInput,
  UpdateContentPlanStatusInput,
} from "./contentPlanning.types";
import {
  buildInitialOrchestratorState,
  compileContentPlanningOrchestrator,
  runContentPlanningOrchestrator,
  type ContentPlanningOrchestratorState,
} from "./agent2/contentPlanningOrchestrator.graph";
import { persistAgent2OrchestratorRun } from "./agent2/orchestratorPersistence";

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

type DeletePlanParams = {
  userId: string;
  workspaceId: string;
  planId: string;
};

type UpdatePlanStatusParams = {
  userId: string;
  workspaceId: string;
  planId: string;
  input: UpdateContentPlanStatusInput;
};

type UpdatePlanManualParams = {
  userId: string;
  workspaceId: string;
  planId: string;
  input: UpdateContentPlanManualInput;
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
  private mapManualTypeToPlanItemType(
    type: UpdateContentPlanManualInput["posts"][number]["type"]
  ): "TEXT" | "CAROUSEL" | "QUESTION" {
    if (type === "carousel") return "CAROUSEL";
    if (type === "question") return "QUESTION";
    return "TEXT";
  }

  private mapStatusUpdateToDbStatus(
    status: UpdateContentPlanStatusInput["status"]
  ): "DRAFT" | "IN_PROGRESS" | "COMPLETED" | "ARCHIVED" {
    if (status === "draft") return "DRAFT";
    if (status === "in_review") return "IN_PROGRESS";
    if (status === "approved") return "COMPLETED";
    return "ARCHIVED";
  }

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

  private mapLinkedInTypeToPlanItemType(postType: unknown): "TEXT" | "CAROUSEL" | "QUESTION" {
    const u = String(postType ?? "TEXT").toUpperCase();
    if (u === "QUESTION" || u === "POLL") return "QUESTION";
    if (["CAROUSEL", "MULTI_IMAGE", "IMAGE", "VIDEO", "DOCUMENT", "ARTICLE"].includes(u)) {
      return "CAROUSEL";
    }
    return "TEXT";
  }

  /**
   * Replaces plan items with rows derived from agent2 `posts` and marks the plan in progress.
   */
  private async persistAgent2PlanItemsAndStatus(params: {
    planId: string;
    runId: string;
    posts: Record<string, unknown>[];
  }): Promise<void> {
    const { planId, runId, posts } = params;
    const rows = posts.map((raw, index) => {
      const title =
        typeof raw.title === "string" && raw.title.trim()
          ? raw.title.trim()
          : `Post ${index + 1}`;
      const hook = typeof raw.hook === "string" ? raw.hook.trim() : "";
      const angle = typeof raw.angle === "string" ? raw.angle.trim() : "";
      const description = (hook || angle || title).slice(0, 8000);
      return {
        runId,
        sequence: index,
        title: title.slice(0, 500),
        type: this.mapLinkedInTypeToPlanItemType(raw.type),
        description,
      };
    });
    await prisma.$transaction(async (tx) => {
      await this.replacePlanItems(tx, planId, rows, { matchPosition: false });
      await tx.contentPlan.update({
        where: { id: planId },
        data: { status: "IN_PROGRESS" },
      });
    });
  }

  /** Writes the rows of a plan. Rows that continue a stored item keep its id, and with it their post. */
  private async replacePlanItems(
    tx: Prisma.TransactionClient,
    planId: string,
    rows: {
      runId: string | null;
      sequence: number;
      title: string;
      type: ContentPlanItemType;
      description: string;
    }[],
    options: { matchPosition: boolean }
  ): Promise<void> {
    const existing = await tx.contentPlanItem.findMany({
      where: { planId },
      orderBy: { sequence: "asc" },
      select: { id: true, title: true },
    });
    const ids = matchPlanItems(existing, rows.map((row) => row.title), options);
    await tx.contentPlanItem.deleteMany({
      where: { planId, id: { notIn: ids.filter((id): id is string => id !== null) } },
    });
    for (const [index, row] of rows.entries()) {
      const id = ids[index];
      if (id) await tx.contentPlanItem.update({ where: { id }, data: row });
      else await tx.contentPlanItem.create({ data: { ...row, planId } });
    }
  }

  /** A plan for the client: each item with the post that was written from it. */
  private withItemPosts<
    T extends { items: { post: { id: string; status: { name: string; group: string } } | null }[] },
  >(plan: T) {
    return {
      ...plan,
      items: plan.items.map((item) => ({
        ...item,
        post: item.post && {
          id: item.post.id,
          statusName: item.post.status.name,
          statusGroup: item.post.status.group,
        },
      })),
    };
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
      update: (args: any) => Promise<any>;
      delete: (args: any) => Promise<any>;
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

  /** Marks RUNNING runs older than `staleRunningRunMinutes` as FAILED so capacity is not wedged after crashes disconnects restarts */
  private async reclaimStaleWorkspaceRunningRuns(workspaceId: string): Promise<number> {
    const minutesRaw = Number(config.contentPlanning.staleRunningRunMinutes);
    const minutes = Number.isFinite(minutesRaw)
      ? Math.min(Math.max(Math.floor(minutesRaw), 1), 1440)
      : 45;
    const cutoff = new Date(Date.now() - minutes * 60_000);
    const result = await prisma.contentPlanRun.updateMany({
      where: {
        workspaceId,
        status: "RUNNING",
        createdAt: { lt: cutoff },
      },
      data: {
        status: "FAILED",
        errorMessage:
          `Stale run: still RUNNING after ${minutes}m (released for new concurrent runs — likely crashed tab or server restart.)`.slice(
            0,
            4000
          ),
      },
    });
    const n = result.count ?? 0;
    if (n > 0) {
      this.logOpsMetric("stale_workspace_runs_reclaimed", {
        workspaceId,
        count: n,
        olderThanMinutes: minutes,
      });
    }
    return n;
  }

  /**
   * When the SSE client disappears, flip RUNNING → FAILED iff still RUNNING so slots free immediately.
   * Safe if the run completes right after — terminal persist overwrites FAILED with COMPLETED where applicable.
   */
  private attachRunReleaseOnHttpClose(
    req: Request,
    workspaceId: string,
    runId: string
  ): () => void {
    const handler = (): void => {
      void prisma.contentPlanRun
        .updateMany({
          where: { id: runId, workspaceId, status: "RUNNING" },
          data: {
            status: "FAILED",
            errorMessage:
              "Client disconnected before the run finished — capacity freed. Start a new run if you still need results.".slice(
                0,
                4000
              ),
          },
        })
        .catch(() => undefined);
    };
    req.on("close", handler);
    return () => req.removeListener("close", handler);
  }

  private async assertWorkspaceRunCapacity(workspaceId: string): Promise<void> {
    await this.reclaimStaleWorkspaceRunningRuns(workspaceId);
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
      include: {
        runs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            strategy: true,
            final: true,
            intake: true,
          },
        },
      },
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
          include: { post: { select: { id: true, status: { select: { name: true, group: true } } } } },
        },
        runs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            strategy: true,
            final: true,
            intake: true,
            errorMessage: true,
            createdAt: true,
          },
        },
      },
    });
    if (!row) {
      throw new Error("Not found");
    }
    return this.withItemPosts(row);
  }

  async deletePlan({ userId, workspaceId, planId }: DeletePlanParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    const row = await plans.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true },
    });
    if (!row) throw new Error("Not found");
    await plans.delete({ where: { id: planId } });
    return { id: planId };
  }

  async updatePlanStatus({
    userId,
    workspaceId,
    planId,
    input,
  }: UpdatePlanStatusParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    const dbStatus = this.mapStatusUpdateToDbStatus(input.status);
    const row = await plans.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true },
    });
    if (!row) {
      throw new Error("Not found");
    }
    return plans.update({
      where: { id: planId },
      data: { status: dbStatus },
    });
  }

  async updatePlanManual({
    userId,
    workspaceId,
    planId,
    input,
  }: UpdatePlanManualParams) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plans = this.getContentPlanDelegate();
    const row = await plans.findFirst({
      where: { id: planId, workspaceId },
      include: {
        runs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, final: true, strategy: true, intake: true },
        },
      },
    });
    if (!row) {
      throw new Error("Not found");
    }

    const latestRun = Array.isArray(row.runs) && row.runs.length > 0 ? row.runs[0] : null;
    const nextPosts = input.posts.map((post, index) => {
      const trimmedTitle = post.title.trim();
      return {
        ...post,
        title: trimmedTitle || `Post ${index + 1}`,
        type: post.type,
        angle: post.angle?.trim() || "",
        goal: post.goal?.trim() || "",
        hook: post.hook?.trim() || "",
        cta: post.cta?.trim() || "",
        why_this_format: post.why_this_format?.trim() || "",
      };
    });

    await prisma.$transaction(async (tx) => {
      await (tx as any).contentPlan.update({
        where: { id: planId },
        data: {
          topic: input.topic,
          goal: input.goal,
          postCount: nextPosts.length,
        },
      });

      if (latestRun?.id) {
        const finalRoot =
          latestRun.final && typeof latestRun.final === "object"
            ? ({ ...(latestRun.final as Record<string, unknown>) } as Record<string, unknown>)
            : ({} as Record<string, unknown>);
        const currentPostsRoot =
          finalRoot.posts && typeof finalRoot.posts === "object" && !Array.isArray(finalRoot.posts)
            ? ({ ...(finalRoot.posts as Record<string, unknown>) } as Record<string, unknown>)
            : ({} as Record<string, unknown>);
        finalRoot.posts = {
          ...currentPostsRoot,
          posts: nextPosts,
        };
        const intakeRoot =
          latestRun.intake && typeof latestRun.intake === "object"
            ? ({ ...(latestRun.intake as Record<string, unknown>) } as Record<string, unknown>)
            : ({} as Record<string, unknown>);
        const currentKb =
          intakeRoot.knowledgeBase &&
          typeof intakeRoot.knowledgeBase === "object" &&
          !Array.isArray(intakeRoot.knowledgeBase)
            ? ({ ...(intakeRoot.knowledgeBase as Record<string, unknown>) } as Record<string, unknown>)
            : ({} as Record<string, unknown>);
        if (input.knowledgeBase !== undefined) {
          intakeRoot.knowledgeBase = {
            ...currentKb,
            ...(input.knowledgeBase.notes !== undefined
              ? { notes: input.knowledgeBase.notes }
              : {}),
            ...(input.knowledgeBase.links !== undefined
              ? { links: input.knowledgeBase.links }
              : {}),
            ...(input.knowledgeBase.assetIds !== undefined
              ? { assetIds: input.knowledgeBase.assetIds }
              : {}),
          };
        }

        await (tx as any).contentPlanRun.update({
          where: { id: latestRun.id },
          data: {
            final: finalRoot,
            strategy:
              input.strategy === undefined
                ? latestRun.strategy ?? null
                : input.strategy,
            intake: intakeRoot,
          },
        });
      }

      await this.replacePlanItems(
        tx,
        planId,
        nextPosts.map((post, index) => ({
          runId: latestRun?.id ?? null,
          sequence: index,
          title: post.title.slice(0, 500),
          type: this.mapManualTypeToPlanItemType(post.type),
          description: (post.angle || post.hook || post.title).slice(0, 8000),
        })),
        { matchPosition: true }
      );
    });

    const updated = await plans.findFirst({
      where: { id: planId, workspaceId },
      include: {
        items: {
          orderBy: { sequence: "asc" },
          include: { post: { select: { id: true, status: { select: { name: true, group: true } } } } },
        },
        runs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            strategy: true,
            final: true,
            intake: true,
            errorMessage: true,
            createdAt: true,
          },
        },
      },
    });
    return updated && this.withItemPosts(updated);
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
    req: Request,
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

    const detachDisconnectRelease = this.attachRunReleaseOnHttpClose(req, workspaceId, run.id);

    try {
      send({
        type: "run_started",
        ...runBase,
        timestamp: this.nowIso(),
      });

      const postCount = Number((input.intake as Record<string, unknown>).postCount) || 3;
      const intakeObj = (input.intake as Record<string, unknown>) ?? {};
      const goalStatement = String(
        intakeObj.goalStatement ||
          `Plan ${postCount} high-quality LinkedIn content ideas for ${String(intakeObj.topic || "the provided topic")}.`
      );
      const successCriteria = {
        requestedPosts: postCount,
        citationRequired: true,
        qualityFloor: 40,
      };
      const audiencePriority = Array.isArray(intakeObj.audiences)
        ? (intakeObj.audiences as unknown[]).map((x) => String(x)).slice(0, 8)
        : [];
      const constraints = {
        postCount,
        goal: String(intakeObj.goal || ""),
        tone: String((intakeObj as any).tone || ""),
        formats: Array.isArray((intakeObj as any).formats)
          ? ((intakeObj as any).formats as unknown[]).map((x) => String(x)).slice(0, 8)
          : [],
      };
      const intakeForAgent = {
        ...intakeObj,
        goalStatement,
        successCriteria,
        audiencePriority,
        constraints,
      } as Record<string, unknown>;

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

      const ingestStats = await ingestPlanKnowledgeFromIntake({
        workspaceId,
        planId,
        runId: run.id,
        runBase,
        knowledgeBase: input.intake.knowledgeBase,
        nowIso: () => this.nowIso(),
        send,
      });
      const chunkRowsLength = ingestStats.chunkRowsLength;
      const embeddingSuccess = ingestStats.embeddingSuccess;
      const embeddingFailed = ingestStats.embeddingFailed;
      const docsFound = ingestStats.docsFound;
      const noteDocs = ingestStats.noteDocs;
      const linkDocs = ingestStats.linkDocs;
      const assetDocs = ingestStats.assetDocs;
      const failedLinks = ingestStats.failedLinks;
      const assetParsed = ingestStats.assetParsed;
      const assetUnsupported = ingestStats.assetUnsupported;
      const assetFailed = ingestStats.assetFailed;
      const embeddingModel = ingestStats.embeddingModel;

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
          embeddingModel: config.openai.embeddingModel,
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
        chunkRowsLength > 1200 ||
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
      const knowledgeDocuments = this.getKnowledgeDocumentDelegate();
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

      const graphNodeMeta: Record<string, { agent: string; label: string; reasoning: string }> = {
        strategy: {
          agent: "planner_orchestrator",
          label: "Reasoning over evidence and calling planning tools",
          reasoning:
            "Single planner agent explores evidence, closes gaps, and prepares blueprint-level planning outputs.",
        },
        planner: {
          agent: "planner_orchestrator",
          label: "Reasoning over evidence and calling planning tools",
          reasoning:
            "Single planner agent explores evidence, closes gaps, and prepares blueprint-level planning outputs.",
        },
        critic: {
          agent: "finalizer_guard",
          label: "Applying quality guardrails before persistence",
          reasoning:
            "Finalizer guard enforces uniqueness, citation coverage, and quality thresholds before writing results.",
        },
        finalizer: {
          agent: "finalizer_guard",
          label: "Applying quality guardrails before persistence",
          reasoning:
            "Finalizer guard enforces uniqueness, citation coverage, and quality thresholds before writing results.",
        },
        planner_orchestrator: {
          agent: "planner_orchestrator",
          label: "Reasoning over evidence and calling planning tools",
          reasoning:
            "Single planner agent explores evidence, closes gaps, and prepares blueprint-level planning outputs.",
        },
        readingDebtReminderNode: {
          agent: "planner_orchestrator",
          label: "Continuing truncated document reads",
          reasoning:
            "Ensures readDocumentTool continuation until truncated=false before finalizing the plan artifact.",
        },
        finalizer_guard: {
          agent: "finalizer_guard",
          label: "Applying quality guardrails before persistence",
          reasoning:
            "Finalizer guard enforces uniqueness, citation coverage, and quality thresholds before writing results.",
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
            promptId: "content-planning-primary-planner",
            promptVersion: "v5.2.0",
            promptHash: "content-planning-primary-planner-v5.2.0",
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

      const graphHooks = {
          onNodeStart: async (node: string) => {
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
          onNodeComplete: async (node: string) => {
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
          onNodeError: async (node: string, error: unknown) => {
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
          onSupervisorDecision: async ({ decision }: { decision: any }) => {
            send({
              type: "router_decision",
              ...runBase,
              timestamp: this.nowIso(),
              decisionIntent: decision.decisionIntent || decision.reason,
              nextAction: decision.nextAction,
              targetName: decision.targetName,
              confidence: decision.reasoningState.confidence,
            });
          },
          onGraphStream: async (event: any) => {
            const payloadPreview = (() => {
              try {
                const s =
                  typeof event.chunk === "string" ? event.chunk : JSON.stringify(event.chunk);
                return s.length > 1200 ? `${s.slice(0, 1200)}...[truncated]` : s;
              } catch {
                return String(event.chunk).slice(0, 1200);
              }
            })();
            send({
              type: "graph_stream",
              ...runBase,
              timestamp: this.nowIso(),
              mode:
                event.mode === "updates" ||
                event.mode === "messages" ||
                event.mode === "tools" ||
                event.mode === "debug" ||
                event.mode === "values" ||
                event.mode === "custom"
                  ? event.mode
                  : "unknown",
              payloadPreview,
            });
            const semanticTag = (() => {
              if (payloadPreview.includes("goalContract") || payloadPreview.includes("goalStatement")) {
                return "goal_understanding";
              }
              if (payloadPreview.includes("getDocumentStatsTool") || payloadPreview.includes("listDocumentPagesTool")) {
                return "document_indexed";
              }
              if (payloadPreview.includes("readDocumentSectionsTool")) return "section_read";
              if (payloadPreview.includes("readDocumentTool")) return "full_read_triggered";
              if (payloadPreview.includes("findCoverageGapsTool")) return "coverage_gap_identified";
              if (payloadPreview.includes("queryPlanKnowledgeTool")) return "retrieval_fallback_used";
              return "";
            })();
            if (semanticTag) {
              send({
                type: "agent_reasoning_summary",
                ...runBase,
                timestamp: this.nowIso(),
                agent: "planner_orchestrator",
                summary: semanticTag,
                confidence: "high",
                assumptions: [],
              });
            }
          },
          onToolEvent: async (event: any) => {
            const meta = graphNodeMeta[event.node];
            send({
              type: "policy_check",
              ...runBase,
              timestamp: this.nowIso(),
              status:
                event.status === "failed"
                  ? "blocked"
                  : event.status === "running"
                  ? "running"
                  : event.status === "completed"
                  ? "completed"
                  : "approved",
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
        };

      const graphResult = await executeAutonomousPlanningGraph({
        workspaceId,
        planId,
        runId: run.id,
        threadId: `${workspaceId}:${planId}:${run.id}`,
        intake: intakeForAgent,
        evidence: topEvidence,
        targetCount: postCount,
        hooks: graphHooks,
      });

      const strategy = graphResult.strategy;
      const draftedItems = graphResult.draftedItems;
      const critic = graphResult.critic;
      const finalizedItems = graphResult.finalItems;
      const planningArtifact = graphResult.planningArtifact ?? {};
      const finalizationSource = graphResult.finalizationSource ?? "planner";
      const noProgressTurns = Number(graphResult.convergenceSignals?.noProgressTurns ?? 0);
      const truncatedPendingEnd = Number(
        graphResult.convergenceSignals?.documentReadTruncatedPendingEnd ?? 0
      );
      const readingDebtReminders = Number(
        graphResult.convergenceSignals?.readingDebtRemindersUsed ?? 0
      );
      const readingDebtForceCleared = Boolean(
        graphResult.convergenceSignals?.readingDebtForceCleared
      );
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

      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "content_pillars",
        metricValue: strategy.contentPillars.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "posts_generated",
        metricValue: draftedItems.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "posts_after_review",
        metricValue: finalizedItems.length,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "fallback_finalize_used",
        metricValue: finalizationSource === "fallback" ? 1 : 0,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "stall_no_progress_turns",
        metricValue: noProgressTurns,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "document_read_truncated_pending_end",
        metricValue: truncatedPendingEnd,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "reading_debt_reminders_used",
        metricValue: readingDebtReminders,
      });
      send({
        type: "agent_metric",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "planner_orchestrator",
        metricKey: "reading_debt_force_cleared",
        metricValue: readingDebtForceCleared ? 1 : 0,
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
        agent: "planner_orchestrator",
        label: "Finalizing plan artifacts and persisting items",
        status: "completed",
      });

      const final = {
        summary: `Generated ${finalizedItems.length} curated posts from ${selected.length} ranked evidence chunks via LangGraph orchestration.`,
        postCount,
        documents: docsFound,
        chunks: chunkRowsLength,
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
        contentPillarsBreakdown:
          (planningArtifact as Record<string, unknown>).contentPillarsBreakdown ?? [],
        contentGoalsMapping:
          (planningArtifact as Record<string, unknown>).contentGoalsMapping ?? [],
        postBlueprints:
          (planningArtifact as Record<string, unknown>).primaryPosts ?? [],
        optionalCandidates:
          (planningArtifact as Record<string, unknown>).optionalCandidates ?? [],
        quality,
        finalization: {
          source: finalizationSource,
          noProgressTurns,
          documentReadTruncatedPendingEnd: truncatedPendingEnd,
          readingDebtRemindersUsed: readingDebtReminders,
          readingDebtForceCleared,
        },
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
              chunksCreated: chunkRowsLength,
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
        chunksCreated: chunkRowsLength,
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
      detachDisconnectRelease();
      clearInterval(heartbeat);
      res.end();
    }
  }

  /**
   * SSE: LangGraph agent2 orchestrator (DIA → LLM route → strategy → LLM route → content).
   * By default runs plan knowledge ingestion (same as `/runs/stream`) so retrieval has embeddings; disable with
   * `agent2.includeKnowledgeIngestion: false`.
   */
  async streamAgent2OrchestratorRun(
    req: Request,
    res: Response,
    userId: string,
    workspaceId: string,
    planId: string,
    input: CreateContentPlanRunInput
  ): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    await this.assertWorkspaceRunCapacity(workspaceId);
    const plans = this.getContentPlanDelegate();
    const plan = await plans.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true, topic: true, goal: true, postCount: true },
    });
    if (!plan) {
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
    const runBase = { runId: run.id, workspaceId, planId };
    const heartbeat = setInterval(() => {
      send({
        type: "heartbeat",
        ...runBase,
        timestamp: this.nowIso(),
        status: "running",
      });
    }, 2000);

    const detachDisconnectRelease = this.attachRunReleaseOnHttpClose(req, workspaceId, run.id);

    try {
      send({ type: "run_started", ...runBase, timestamp: this.nowIso() });

      send({
        type: "workflow_start",
        ...runBase,
        timestamp: this.nowIso(),
        workflow: "agent2_orchestrator",
      });

      const includeKnowledgeIngestion =
        input.agent2?.includeKnowledgeIngestion !== false;
      if (includeKnowledgeIngestion) {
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
        await ingestPlanKnowledgeFromIntake({
          workspaceId,
          planId,
          runId: run.id,
          runBase,
          knowledgeBase: input.intake.knowledgeBase,
          nowIso: () => this.nowIso(),
          send,
        });
      }

      const intakeObj = (input.intake as Record<string, unknown>) ?? {};
      const kb = (intakeObj.knowledgeBase as Record<string, unknown>) ?? {};
      const notesList = Array.isArray(kb.notes)
        ? (kb.notes as unknown[]).map((x) => String(x).trim()).filter(Boolean)
        : [];
      const notes = notesList.join("\n\n");
      const urls = Array.isArray(kb.links)
        ? (kb.links as unknown[]).map((x) => String(x).trim()).filter(Boolean)
        : [];
      const uploadedFileIds = Array.isArray(kb.assetIds)
        ? (kb.assetIds as unknown[]).map((x) => String(x).trim()).filter(Boolean)
        : [];

      const postCount =
        Number(intakeObj.postCount) > 0 ? Number(intakeObj.postCount) : plan.postCount;
      const audienceList = Array.isArray(intakeObj.audiences)
        ? (intakeObj.audiences as unknown[]).map((x) => String(x)).filter(Boolean)
        : [];
      const audienceStr =
        audienceList.length > 0
          ? audienceList.join(", ")
          : String(intakeObj.audienceNotes || "").slice(0, 2000) || plan.goal;

      const initial = buildInitialOrchestratorState({
        workspaceId,
        planId,
        userInput: {
          topic: plan.topic,
          goal: plan.goal,
          audience: audienceStr,
          postCount,
        },
        intake: {
          topic: plan.topic,
          goal: plan.goal,
          notes,
          urls,
          uploadedFileIds,
        },
        scorerTopPercent: 0.35,
      });

      const app = compileContentPlanningOrchestrator(undefined, {});

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "orchestrator",
        label: "Agent2 LangGraph pipeline (document_intelligence → ingestion gate → LLM route → …)",
        status: "running",
      });

      let lastState: ContentPlanningOrchestratorState | undefined;
      const stream = await app.stream(initial, {
        streamMode: ["values", "updates", "tools"] as const,
      });
      for await (const item of stream) {
        const tuple =
          Array.isArray(item) && item.length >= 2 && typeof item[0] === "string"
            ? (item as [string, unknown])
            : null;
        if (tuple) {
          const [mode, payload] = tuple;
          if (mode === "values") {
            lastState = payload as ContentPlanningOrchestratorState;
            const keys =
              payload && typeof payload === "object"
                ? Object.keys(payload as object)
                : [];
            send({
              type: "orchestrator_graph_values",
              ...runBase,
              timestamp: this.nowIso(),
              payloadPreview: JSON.stringify(keys).slice(0, 1500),
            });
            const st = payload as {
              pendingRoute?: string;
              routingRationale?: string;
            };
            if (st.pendingRoute) {
              send({
                type: "orchestrator_route",
                ...runBase,
                timestamp: this.nowIso(),
                pendingRoute: st.pendingRoute,
                rationale: st.routingRationale,
              });
            }
          } else if (mode === "updates" && payload && typeof payload === "object") {
            for (const node of Object.keys(payload as object)) {
              send({
                type: "node_end",
                ...runBase,
                timestamp: this.nowIso(),
                node,
              });
            }
          } else if (mode === "tools" && payload && typeof payload === "object") {
            const ev = payload as {
              event?: string;
              name?: string;
              toolCallId?: string;
              input?: unknown;
              output?: unknown;
              error?: unknown;
              data?: unknown;
            };
            const kind = ev.event;
            if (
              kind === "on_tool_start" ||
              kind === "on_tool_end" ||
              kind === "on_tool_error" ||
              kind === "on_tool_event"
            ) {
              let preview: string | undefined;
              if (kind === "on_tool_start") {
                preview = JSON.stringify(ev.input ?? {}).slice(0, 400);
              } else if (kind === "on_tool_end") {
                preview = JSON.stringify(ev.output ?? {}).slice(0, 400);
              } else if (kind === "on_tool_error") {
                preview = String(ev.error ?? "").slice(0, 400);
              } else {
                preview = JSON.stringify(ev.data ?? {}).slice(0, 400);
              }
              send({
                type: "orchestrator_tool_stream",
                ...runBase,
                timestamp: this.nowIso(),
                event: kind,
                toolName: typeof ev.name === "string" ? ev.name : "unknown",
                toolCallId: ev.toolCallId,
                preview,
              });
            }
          }
        } else if (
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          "workspaceId" in item
        ) {
          const chunk = item as ContentPlanningOrchestratorState;
          lastState = chunk;
          const keys = Object.keys(chunk as object);
          send({
            type: "orchestrator_graph_values",
            ...runBase,
            timestamp: this.nowIso(),
            payloadPreview: JSON.stringify(keys).slice(0, 1500),
          });
          if (chunk.pendingRoute) {
            send({
              type: "orchestrator_route",
              ...runBase,
              timestamp: this.nowIso(),
              pendingRoute: chunk.pendingRoute,
              rationale: chunk.routingRationale,
            });
          }
        }
      }

      if (!lastState) {
        lastState = await runContentPlanningOrchestrator({
          workspaceId,
          planId,
          userInput: initial.userInput,
          intake: initial.intake,
          scorerTopPercent: initial.scorerTopPercent,
        });
      }

      const ok = !!lastState.posts?.posts?.length;

      await persistAgent2OrchestratorRun({
        runDelegate: runs,
        runId: run.id,
        state: lastState,
        status: ok ? "COMPLETED" : "FAILED",
      });

      if (ok && Array.isArray(lastState.posts?.posts) && lastState.posts.posts.length > 0) {
        await this.persistAgent2PlanItemsAndStatus({
          planId,
          runId: run.id,
          posts: lastState.posts.posts as Record<string, unknown>[],
        });
      }

      send({
        type: "done",
        ...runBase,
        timestamp: this.nowIso(),
        final: {
          strategy: lastState.strategy ?? null,
          posts: lastState.posts ?? null,
          errors: lastState.errors ?? [],
          routerTrace: lastState.routerTrace ?? [],
          knowledgeEmbeddingCount: lastState.knowledgeEmbeddingCount,
        } as Record<string, unknown>,
      });

      send({
        type: "agent_step",
        ...runBase,
        timestamp: this.nowIso(),
        agent: "orchestrator",
        label: "Agent2 pipeline finished",
        status: ok ? "completed" : "failed",
      });

      this.logOpsMetric("agent2_orchestrator_completed", {
        runId: run.id,
        workspaceId,
        planId,
        ok,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Agent2 orchestrator failed";
      await runs.update({
        where: { id: run.id },
        data: { status: "FAILED", errorMessage: message.slice(0, 4000) },
      });
      send({
        type: "error",
        ...runBase,
        timestamp: this.nowIso(),
        message: message.slice(0, 800),
      });
      this.logOpsMetric("agent2_orchestrator_failed", {
        runId: run.id,
        workspaceId,
        planId,
        message: message.slice(0, 400),
      });
    } finally {
      detachDisconnectRelease();
      clearInterval(heartbeat);
      res.end();
    }
  }

  /** Clears wedged RUNNING rows for this workspace (ops — use after abandoned streams or local dev churn). */
  async resetHungRunningRuns({
    userId,
    workspaceId,
  }: {
    userId: string;
    workspaceId: string;
  }): Promise<{ released: number }> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const result = await prisma.contentPlanRun.updateMany({
      where: { workspaceId, status: "RUNNING" },
      data: {
        status: "FAILED",
        errorMessage:
          "Marked FAILED via POST .../ops/reset-running-runs (frees concurrent run capacity).".slice(
            0,
            4000
          ),
      },
    });
    const released = result.count ?? 0;
    this.logOpsMetric("workspace_running_runs_reset", { workspaceId, released });
    return { released };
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
        staleRunningRunReclaimAfterMinutes:
          config.contentPlanning.staleRunningRunMinutes,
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
