import type { Request, Response } from 'express';
import { OpenAINotConfiguredError } from './postGeneration.llm';
import { postGenerationService } from './postGeneration.service';

function statusForError(message: string): number {
  if (message === 'Forbidden') return 403;
  if (message === 'Not found') return 404;
  if (message.startsWith('Invalid intake')) return 400;
  if (message.startsWith('Invalid draft')) return 400;
  if (message === 'OPENAI_NOT_CONFIGURED') return 503;
  return 400;
}

export class PostGenerationController {
  async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const result = await postGenerationService.createAndRun(userId, workspaceId, req.body);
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
      await postGenerationService.streamCreateAndRun(res, userId, workspaceId, req.body);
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

  async patchDraft(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, runId } = req.params;
      const result = await postGenerationService.saveDraftPostText(userId, workspaceId, runId, req.body);
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async list(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const raw = req.query.limit;
      const limit =
        typeof raw === 'string' && raw !== '' && Number.isFinite(Number.parseInt(raw, 10))
          ? Number.parseInt(raw, 10)
          : undefined;
      const runs = await postGenerationService.listRuns(userId, workspaceId, { limit });
      res.json({ runs });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async scoreQualityReview(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, runId } = req.params;
      const postText = (req.body as { postText?: unknown })?.postText;
      const review = await postGenerationService.scorePostQualityReview(userId, workspaceId, runId, postText);
      res.json({ review });
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) {
        return res.status(503).json({
          error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
          code: 'OPENAI_NOT_CONFIGURED',
        });
      }
      const message = e instanceof Error ? e.message : 'Quality review failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async remediateQualityReview(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, runId } = req.params;
      const result = await postGenerationService.remediatePostQualityReview(userId, workspaceId, runId, req.body);
      res.json(result);
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) {
        return res.status(503).json({
          error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
          code: 'OPENAI_NOT_CONFIGURED',
        });
      }
      const message = e instanceof Error ? e.message : 'Remediation failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const postGenerationController = new PostGenerationController();
