import type { Request, Response } from 'express';
import { OpenAINotConfiguredError } from './postGeneration.llm';
import { postGenerationService } from './postGeneration.service';

function statusForError(message: string): number {
  if (message === 'Forbidden') return 403;
  if (message === 'Not found') return 404;
  if (message.startsWith('Invalid intake')) return 400;
  if (message === 'OPENAI_NOT_CONFIGURED') return 503;
  return 400;
}

export class PostGenerationController {
  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const body = req.body as Record<string, unknown>;
      const result = await postGenerationService.createAndRun(userId, workspaceId, body as any);
      res.status(201).json({
        runId: result.run.id,
        status: result.run.status,
        normalized: result.normalized,
        brief: result.brief,
        draft: result.draft,
        final: result.final,
        validation: result.validation,
      });
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) {
        return res.status(503).json({
          error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
          code: 'OPENAI_NOT_CONFIGURED',
        });
      }
      const message = e instanceof Error ? e.message : 'Generation failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async createStream(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      await postGenerationService.streamCreateAndRun(res, userId, workspaceId, req.body as any);
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : 'Stream failed';
        res.status(500).json({ error: message });
      }
    }
  }

  async get(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, runId } = req.params;
      const run = await postGenerationService.getRun(userId, workspaceId, runId);
      res.json(run);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const postGenerationController = new PostGenerationController();
