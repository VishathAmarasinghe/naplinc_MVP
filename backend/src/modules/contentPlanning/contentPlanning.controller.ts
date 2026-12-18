import type { Request, Response } from "express";
import { contentPlanningService } from "./contentPlanning.service";
import {
  sanitizeCreateContentPlanInput,
  sanitizeCreateContentPlanRunInput,
  sanitizeIdempotencyKey,
  sanitizeListContentPlansInput,
  sanitizeUpdateContentPlanManualInput,
  sanitizeUpdateContentPlanStatusInput,
} from "./contentPlanning.validation";

function statusForError(message: string): number {
  if (message === "Forbidden") return 403;
  if (message === "Not found") return 404;
  if (message.includes("Too many concurrent runs")) return 429;
  if (message.includes("System is under high load")) return 503;
  if (message.includes("Run exceeds")) return 413;
  if (message.includes("required") || message.includes("must be")) return 400;
  if (message.startsWith("Invalid run transition")) return 409;
  if (message.includes("unavailable")) return 503;
  return 400;
}

export class ContentPlanningController {
  async createPlan(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const input = sanitizeCreateContentPlanInput(req.body);
      const plan = await contentPlanningService.createPlan({
        userId,
        workspaceId,
        input,
      });
      res.status(201).json({ plan });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to create plan";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async listPlans(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const input = sanitizeListContentPlansInput(req.query);
      const result = await contentPlanningService.listPlans({
        userId,
        workspaceId,
        input,
      });
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to list plans";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getPlan(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const plan = await contentPlanningService.getPlan({
        userId,
        workspaceId,
        planId,
      });
      res.json({ plan });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load plan";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async deletePlan(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      await contentPlanningService.deletePlan({
        userId,
        workspaceId,
        planId,
      });
      res.status(204).send();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to delete plan";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async updatePlanStatus(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const input = sanitizeUpdateContentPlanStatusInput(req.body);
      const plan = await contentPlanningService.updatePlanStatus({
        userId,
        workspaceId,
        planId,
        input,
      });
      res.json({ plan });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to update plan status";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async updatePlanManual(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const input = sanitizeUpdateContentPlanManualInput(req.body);
      const plan = await contentPlanningService.updatePlanManual({
        userId,
        workspaceId,
        planId,
        input,
      });
      res.json({ plan });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to update plan";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async createRun(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const input = sanitizeCreateContentPlanRunInput(req.body);
      const idempotencyKey = sanitizeIdempotencyKey(
        req.header("Idempotency-Key")
      );
      const result = await contentPlanningService.createRun({
        userId,
        workspaceId,
        planId,
        input: {
          ...input,
          idempotencyKey,
        },
      });
      const statusCode = result.wasIdempotentReplay
        ? 200
        : result.enqueueAccepted
        ? 202
        : 503;
      res.status(statusCode).json({
        run: result.run,
        accepted: result.enqueueAccepted,
        idempotentReplay: result.wasIdempotentReplay,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to create run";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async createRunStream(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const input = sanitizeCreateContentPlanRunInput(req.body);
      const idempotencyKey = sanitizeIdempotencyKey(
        req.header("Idempotency-Key")
      );
      await contentPlanningService.streamCreateAndRun(
        req,
        res,
        userId,
        workspaceId,
        planId,
        {
          ...input,
          idempotencyKey,
        }
      );
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : "Failed to stream run";
        res.status(statusForError(message)).json({ error: message });
      }
    }
  }

  /** LangGraph agent2 orchestrator (DIA → strategy → content) with LLM routing + SSE. */
  async createRunStreamAgent2(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId } = req.params;
      const input = sanitizeCreateContentPlanRunInput(req.body);
      const idempotencyKey = sanitizeIdempotencyKey(
        req.header("Idempotency-Key")
      );
      await contentPlanningService.streamAgent2OrchestratorRun(
        req,
        res,
        userId,
        workspaceId,
        planId,
        {
          ...input,
          idempotencyKey,
        }
      );
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message =
          e instanceof Error ? e.message : "Failed to stream agent2 orchestrator";
        res.status(statusForError(message)).json({ error: message });
      }
    }
  }

  async getRun(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId, runId } = req.params;
      const run = await contentPlanningService.getRun({
        userId,
        workspaceId,
        planId,
        runId,
      });
      res.json({ run });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load run";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getRunDiagnostics(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, planId, runId } = req.params;
      const diagnostics = await contentPlanningService.getRunDiagnostics({
        userId,
        workspaceId,
        planId,
        runId,
      });
      res.json(diagnostics);
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to load run diagnostics";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getOpsHealth(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const health = await contentPlanningService.getOpsHealth({
        userId,
        workspaceId,
      });
      res.json(health);
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to load operations health";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async runKnowledgeReindex(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const body = (req.body || {}) as Record<string, unknown>;
      const planId =
        typeof body.planId === "string" && body.planId.trim()
          ? body.planId.trim()
          : undefined;
      const limit =
        typeof body.limit === "number" && Number.isFinite(body.limit)
          ? body.limit
          : undefined;
      const result = await contentPlanningService.reindexKnowledgeBase({
        userId,
        workspaceId,
        planId,
        limit,
      });
      res.json(result);
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to run knowledge re-index";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async resetRunningRuns(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const result = await contentPlanningService.resetHungRunningRuns({
        userId,
        workspaceId,
      });
      res.json(result);
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to reset running runs";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getLearningAnalytics(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const daysRaw = req.query.days;
      const parsedDays =
        typeof daysRaw === "string" && daysRaw.trim()
          ? Number.parseInt(daysRaw, 10)
          : undefined;
      const result = await contentPlanningService.getLearningAnalytics({
        userId,
        workspaceId,
        days:
          typeof parsedDays === "number" && Number.isFinite(parsedDays)
            ? parsedDays
            : undefined,
      });
      res.json(result);
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to load learning analytics";
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const contentPlanningController = new ContentPlanningController();
