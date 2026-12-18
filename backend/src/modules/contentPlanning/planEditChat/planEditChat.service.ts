import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { HumanMessage, AIMessage } from "@langchain/core/messages";
import prisma from "../../../shared/database/prisma";
import { config } from "../../../shared/config";
import { workspacesService } from "../../workspaces/workspaces.service";
import { contentPlanningService } from "../contentPlanning.service";
import { createDefaultAgent2Deps } from "../agent2/llm";
import {
  normalizeSubmitPostPlanInput,
  submitPostPlanSchema,
} from "../agent2/postPlan.schema";
import { extractPostsArray } from "./planEditChat.patch";
import { hashJson } from "./planEditChat.patch";
import type { PlanEditChatStreamEvent } from "./planEditChat.events";
import { appendPlanEditChatAssistantMessage } from "./planEditChat.persistence";
import { NappyPlanChatDraftStore } from "./nappyPlanChat.draftStore";
import { createNappyPlanChatAgent } from "./nappyPlanChat.agent";
import { streamNappyPlanChatTurn } from "./nappyPlanChat.streamRunner";
import type { NappyPlanChatToolContext } from "./nappyPlanChat.toolContext";
import { buildManualUpdateFromDraft } from "./planEditChat.manualMap";

function writeSse(res: Response, ev: PlanEditChatStreamEvent) {
  res.write(`data: ${JSON.stringify(ev)}\n\n`);
}

function nowIso() {
  return new Date().toISOString();
}

function scopeIntakeFromScope(
  scope?: Record<string, unknown>
): { notes?: string[]; links?: string[]; assetIds?: string[] } | undefined {
  if (!scope) return undefined;
  const intake = (scope as { intake?: { knowledgeBase?: unknown } }).intake;
  const direct = (scope as { knowledgeBase?: unknown }).knowledgeBase;
  const rawKb = intake?.knowledgeBase ?? direct;
  if (!rawKb || typeof rawKb !== "object") return undefined;
  const kb = rawKb as Record<string, unknown>;
  const notes = Array.isArray(kb.notes) ? kb.notes.map((x) => String(x)) : undefined;
  const links = Array.isArray(kb.links) ? kb.links.map((x) => String(x)) : undefined;
  const assetIds = Array.isArray(kb.assetIds) ? kb.assetIds.map((x) => String(x)) : undefined;
  if (!notes?.length && !links?.length && !assetIds?.length) return undefined;
  return { notes, links, assetIds };
}

function allowWorkspaceCorpusFromScope(scope?: Record<string, unknown>): boolean {
  if (!scope) return false;
  return (scope as { allowWorkspaceCorpus?: boolean }).allowWorkspaceCorpus === true;
}

async function nextMessageSequence(sessionId: string): Promise<number> {
  const agg = await prisma.contentPlanChatMessage.aggregate({
    where: { sessionId },
    _max: { sequence: true },
  });
  return (agg._max.sequence ?? -1) + 1;
}

export class PlanEditChatService {
  async createSession(
    userId: string,
    workspaceId: string,
    planId: string,
    title?: string | null
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const plan = await prisma.contentPlan.findFirst({
      where: { id: planId, workspaceId },
      select: { id: true },
    });
    if (!plan) throw new Error("Not found");
    return prisma.contentPlanChatSession.create({
      data: {
        planId,
        workspaceId,
        userId,
        title: title?.trim() || null,
      },
    });
  }

  async listSessions(userId: string, workspaceId: string, planId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    return prisma.contentPlanChatSession.findMany({
      where: { planId, workspaceId, userId },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async getSession(userId: string, workspaceId: string, planId: string, sessionId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentPlanChatSession.findFirst({
      where: { id: sessionId, planId, workspaceId, userId },
      include: {
        messages: { orderBy: { sequence: "asc" }, take: 200 },
        runs: {
          orderBy: { createdAt: "desc" },
          take: 30,
          select: {
            id: true,
            status: true,
            createdAt: true,
            proposedPatch: true,
            assistantFinal: true,
          },
        },
      },
    });
    if (!session) throw new Error("Not found");
    return session;
  }

  async streamChatRun(
    req: Request,
    res: Response,
    userId: string,
    workspaceId: string,
    planId: string,
    sessionId: string,
    body: { message: string; useKnowledgeRetrieval?: boolean; scope?: Record<string, unknown> }
  ): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentPlanChatSession.findFirst({
      where: { id: sessionId, planId, workspaceId, userId },
    });
    if (!session) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const planRow = await prisma.contentPlan.findFirst({
      where: { id: planId, workspaceId },
      include: {
        runs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, final: true, strategy: true, status: true },
        },
      },
    });
    if (!planRow) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const latestRun = planRow.runs[0] ?? null;
    if (!latestRun?.id || !latestRun.final) {
      res.status(400).json({
        error: "NO_PLAN_RUN",
        message: "Generate a plan first before using chat edit.",
      });
      return;
    }

    if (!config.openai.apiKey) {
      res.status(503).json({ error: "OPENAI_NOT_CONFIGURED" });
      return;
    }

    const userMessage = String(body.message || "").trim();
    if (!userMessage) {
      res.status(400).json({ error: "EMPTY_MESSAGE" });
      return;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    const chatRun = await prisma.contentPlanChatRun.create({
      data: {
        sessionId,
        status: "STREAMING",
        userPromptSnapshot: userMessage,
      },
    });

    const base = {
      chatRunId: chatRun.id,
      sessionId,
      workspaceId,
      planId,
    };

    const heartbeat = setInterval(() => {
      writeSse(res, {
        type: "heartbeat",
        ...base,
        timestamp: nowIso(),
        status: "running",
      });
    }, 2000);

    const abortCtl = new AbortController();

    const onClose = () => {
      clearInterval(heartbeat);
      abortCtl.abort();
    };
    req.on("close", onClose);

    const send = (ev: PlanEditChatStreamEvent) => writeSse(res, ev);

    try {
      const seqUser = await nextMessageSequence(sessionId);

      const priorRows = await prisma.contentPlanChatMessage.findMany({
        where: { sessionId },
        orderBy: { sequence: "asc" },
        take: 80,
        select: { role: true, body: true },
      });

      await prisma.contentPlanChatMessage.create({
        data: {
          sessionId,
          runId: chatRun.id,
          role: "USER",
          sequence: seqUser,
          body: userMessage,
          payload: body.scope
            ? ({ scope: body.scope } as Prisma.InputJsonValue)
            : undefined,
        },
      });

      const snapshotFinal =
        typeof latestRun.final === "object" && latestRun.final
          ? { ...(latestRun.final as Record<string, unknown>) }
          : {};
      const snapshotStrategy =
        latestRun.strategy && typeof latestRun.strategy === "object"
          ? { ...(latestRun.strategy as Record<string, unknown>) }
          : null;

      const store = new NappyPlanChatDraftStore(snapshotFinal, snapshotStrategy);
      const deps = createDefaultAgent2Deps();

      const lcMessages = priorRows
        .filter((r) => r.role === "USER" || r.role === "ASSISTANT")
        .map((r) =>
          r.role === "USER"
            ? new HumanMessage(r.body.slice(0, 4000))
            : new AIMessage(r.body.slice(0, 4000))
        );

      const scopeRec = body.scope as Record<string, unknown> | undefined;
      const toolCtx: NappyPlanChatToolContext = {
        prisma,
        workspaceId,
        planId,
        userId,
        sessionId,
        chatRunId: chatRun.id,
        latestPlanRunId: latestRun.id,
        planTopic: planRow.topic,
        planGoal: planRow.goal,
        planPostCount: planRow.postCount,
        store,
        deps,
        scopeIntake: scopeIntakeFromScope(scopeRec),
        allowWorkspaceCorpus: allowWorkspaceCorpusFromScope(scopeRec),
        send,
        nowIso,
        signal: abortCtl.signal,
      };

      const agent = createNappyPlanChatAgent(toolCtx);

      const userTurn =
        (body.useKnowledgeRetrieval
          ? "[User enabled knowledge retrieval for this turn — call retrieve_plan_knowledge when it helps.]\n\n"
          : "") + userMessage;

      const turnKind = /edit|change|patch|remove|delete|hook|post/i.test(userMessage) ? "edit" : "discuss";
      send({ type: "chat_run_started", ...base, timestamp: nowIso(), turnKind });

      const { assistantFinal, toolTrace, assistantChunks } = await streamNappyPlanChatTurn({
        agent,
        messages: [...lcMessages, new HumanMessage(userTurn)],
        send,
        base,
        nowIso,
        signal: abortCtl.signal,
      });

      const draftFinal = store.draftFinal;
      const draftStrategy = store.draftStrategy;
      const patchOps = store.lastPatchOps as unknown[];
      const patchSummary =
        store.lastPatchSummary.trim() ||
        (patchOps.length ? "Plan edits" : "Discussion — no JSON patch ops recorded.");
      const changedPaths = store.lastChangedPaths;
      const validationErrors = store.validateDraft();

      const beforeHash = hashJson(snapshotFinal);
      const afterHash = hashJson(draftFinal);

      await prisma.contentPlanChatPatch.create({
        data: {
          runId: chatRun.id,
          ops: patchOps as object,
          status: "PROPOSED",
          beforeHash,
          afterHash,
          summary: patchSummary,
        },
      });

      await prisma.contentPlanChatRun.update({
        where: { id: chatRun.id },
        data: {
          status: "AWAITING_DECISION",
          draftFinal: draftFinal as object,
          draftStrategy: draftStrategy as object | undefined,
          proposedPatch: {
            ops: patchOps,
            summary: patchSummary,
            validationWarnings: validationErrors,
            changedPaths,
          } as object,
          assistantChunks: (assistantChunks.length ? assistantChunks : [{ text: assistantFinal }]) as object,
          assistantFinal,
          intentJson: { agent: "nappy_createAgent" } as object,
          scopeJson: { turnKind } as object,
          toolTrace: toolTrace as object,
          errorMessage: validationErrors.length ? validationErrors.join(" | ") : null,
        },
      });

      const seqAsst = await nextMessageSequence(sessionId);
      await appendPlanEditChatAssistantMessage({
        sessionId,
        runId: chatRun.id,
        sequence: seqAsst,
        body: assistantFinal,
        payload: {
          patchSummary,
          changedPaths,
          validationWarnings: validationErrors,
        },
      });

      if (patchOps.length) {
        send({
          type: "patch_proposed",
          ...base,
          timestamp: nowIso(),
          summary: patchSummary,
          ops: patchOps,
          changedPaths,
        });
      }

      send({ type: "done", ...base, timestamp: nowIso() });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await prisma.contentPlanChatRun.update({
        where: { id: chatRun.id },
        data: { status: "FAILED", errorMessage: msg },
      });
      send({
        type: "error",
        ...base,
        timestamp: nowIso(),
        message: msg,
      });
    } finally {
      clearInterval(heartbeat);
      req.off("close", onClose);
      res.end();
    }
  }

  async confirmRun(
    userId: string,
    workspaceId: string,
    planId: string,
    runId: string
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const run = await prisma.contentPlanChatRun.findFirst({
      where: { id: runId, session: { planId, workspaceId, userId } },
      include: { session: true, patches: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!run) throw new Error("Not found");
    if (run.status === "APPLIED") {
      return { ok: true, idempotent: true, planId, changedPaths: [] as string[] };
    }
    if (run.status === "STREAMING") {
      throw new Error("STREAMING_NOT_FINISHED");
    }
    if (run.status !== "AWAITING_DECISION") {
      throw new Error("INVALID_STATE");
    }
    if (!run.draftFinal || typeof run.draftFinal !== "object") {
      throw new Error("NO_DRAFT");
    }

    const draftFinal = run.draftFinal as Record<string, unknown>;
    const draftStrategy =
      run.draftStrategy && typeof run.draftStrategy === "object"
        ? (run.draftStrategy as Record<string, unknown>)
        : null;

    const inner = extractPostsArray(draftFinal);
    if (!inner?.length) throw new Error("VALIDATION: no posts");
    const normalized = normalizeSubmitPostPlanInput({ posts: inner });
    const parsed = submitPostPlanSchema.safeParse(normalized);
    if (!parsed.success) {
      throw new Error(
        `VALIDATION: ${parsed.error.issues.map((i) => i.message).slice(0, 5).join("; ")}`
      );
    }

    const planRow = await prisma.contentPlan.findFirst({
      where: { id: planId, workspaceId },
      select: { topic: true, goal: true },
    });
    if (!planRow) throw new Error("Not found");

    const manualInput = buildManualUpdateFromDraft({
      planTopic: planRow.topic,
      planGoal: planRow.goal,
      draftFinal,
      draftStrategy,
    });

    await contentPlanningService.updatePlanManual({
      userId,
      workspaceId,
      planId,
      input: manualInput,
    });

    const patch = run.patches[0];
    if (patch) {
      await prisma.contentPlanChatPatch.update({
        where: { id: patch.id },
        data: { status: "APPLIED", afterHash: hashJson(draftFinal) },
      });
    }

    await prisma.contentPlanChatRun.update({
      where: { id: runId },
      data: { status: "APPLIED" },
    });

    return {
      ok: true,
      planId,
      chatRunId: runId,
      changedPaths:
        (run.proposedPatch as { changedPaths?: string[] } | null)?.changedPaths ?? [],
    };
  }

  async declineRun(userId: string, workspaceId: string, planId: string, runId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const run = await prisma.contentPlanChatRun.findFirst({
      where: { id: runId, session: { planId, workspaceId, userId } },
      include: { patches: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!run) throw new Error("Not found");
    if (run.status === "DECLINED") return { ok: true, idempotent: true };
    if (run.status === "APPLIED") throw new Error("ALREADY_APPLIED");

    const patch = run.patches[0];
    if (patch) {
      await prisma.contentPlanChatPatch.update({
        where: { id: patch.id },
        data: { status: "DECLINED" },
      });
    }
    await prisma.contentPlanChatRun.update({
      where: { id: runId },
      data: { status: "DECLINED" },
    });
    return { ok: true };
  }
}

export const planEditChatService = new PlanEditChatService();
