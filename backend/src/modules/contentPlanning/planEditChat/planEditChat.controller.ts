import type { Request, Response } from "express";
import { planEditChatService } from "./planEditChat.service";

function statusForError(message: string): number {
  if (message === "Forbidden") return 403;
  if (message === "Not found") return 404;
  if (message === "STREAMING_NOT_FINISHED") return 409;
  if (message === "ALREADY_APPLIED") return 409;
  if (message === "INVALID_STATE") return 409;
  if (message.startsWith("VALIDATION")) return 400;
  if (message === "NO_DRAFT") return 400;
  return 400;
}

export class PlanEditChatController {
  async createChatSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const title =
        typeof req.body?.title === "string" ? req.body.title : undefined;
      const session = await planEditChatService.createSession(
        userId,
        workspaceId,
        planId,
        title
      );
      res.status(201).json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to create session";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async listChatSessions(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const sessions = await planEditChatService.listSessions(
        userId,
        workspaceId,
        planId
      );
      res.json({ sessions });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to list sessions";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getChatSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId, sessionId } = req.params;
      const session = await planEditChatService.getSession(
        userId,
        workspaceId,
        planId,
        sessionId
      );
      res.json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load session";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async streamChatRun(req: Request, res: Response) {
    const userId = (req as any).user.id as string;
    const { workspaceId, planId, sessionId } = req.params;
    const message = String(req.body?.message ?? "").trim();
    const useKnowledgeRetrieval = Boolean(req.body?.useKnowledgeRetrieval);
    const scope =
      req.body?.scope && typeof req.body.scope === "object"
        ? (req.body.scope as Record<string, unknown>)
        : undefined;
    try {
      await planEditChatService.streamChatRun(req, res, userId, workspaceId, planId, sessionId, {
        message,
        useKnowledgeRetrieval,
        scope,
      });
    } catch (e: unknown) {
      if (!res.headersSent) {
        const msg = e instanceof Error ? e.message : "Stream failed";
        res.status(500).json({ error: msg });
      }
    }
  }

  async confirmChatRun(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId, runId } = req.params;
      const result = await planEditChatService.confirmRun(
        userId,
        workspaceId,
        planId,
        runId
      );
      res.json({ ...result, type: "plan_updated", timestamp: new Date().toISOString() });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Confirm failed";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async declineChatRun(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId, runId } = req.params;
      const result = await planEditChatService.declineRun(
        userId,
        workspaceId,
        planId,
        runId
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Decline failed";
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const planEditChatController = new PlanEditChatController();
