import type { Request, Response } from 'express';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import { ghostwriterService } from './ghostwriter.service';
import {
  coreIdeaBodySchema,
  createSessionBodySchema,
  submitAnswerBodySchema,
  summaryBodySchema,
} from './ghostwriter.schema';

function statusForError(message: string): number {
  if (message === 'Forbidden') return 403;
  if (message === 'Not found') return 404;
  if (message.startsWith('Invalid')) return 400;
  return 400;
}

function handleOpenAi(res: Response, e: unknown): boolean {
  if (e instanceof OpenAINotConfiguredError) {
    res.status(503).json({
      error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
      code: 'OPENAI_NOT_CONFIGURED',
    });
    return true;
  }
  return false;
}

export class GhostwriterController {
  async createSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const body = createSessionBodySchema.parse(req.body);
      const session = await ghostwriterService.createSession(userId, workspaceId, body.postType);
      res.status(201).json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed to create session';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const session = await ghostwriterService.getSession(userId, workspaceId, sessionId);
      res.json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async submitCoreIdea(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = coreIdeaBodySchema.parse(req.body);
      const session = await ghostwriterService.submitCoreIdea(
        userId,
        workspaceId,
        sessionId,
        body.coreIdea
      );
      res.json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async submitAnswer(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = submitAnswerBodySchema.parse(req.body);
      const session = await ghostwriterService.submitAnswer(userId, workspaceId, sessionId, body);
      res.json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async updateSummary(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = summaryBodySchema.parse(req.body);
      const session = await ghostwriterService.updateSummary(
        userId,
        workspaceId,
        sessionId,
        body
      );
      res.json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async regenerateSummary(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const session = await ghostwriterService.regenerateSummary(userId, workspaceId, sessionId);
      res.json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async generateDraft(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const result = await ghostwriterService.generateDraft(userId, workspaceId, sessionId);
      res.json(result);
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Generation failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async backToQuestions(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const session = await ghostwriterService.backToQuestions(userId, workspaceId, sessionId);
      res.json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const ghostwriterController = new GhostwriterController();
