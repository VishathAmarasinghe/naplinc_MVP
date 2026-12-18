import type { Request, Response } from 'express';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import { ideationChatService } from './ideationChat.service';
import { regenerateIntoRunBodySchema, sendMessageBodySchema } from './ideationChat.schema';

function statusForError(message: string): number {
  if (message === 'Forbidden') return 403;
  if (message === 'Not found') return 404;
  if (/timed out|timeout/i.test(message)) return 504;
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

export class IdeationChatController {
  async createSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const session = await ideationChatService.createSession(userId, workspaceId);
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
      const session = await ideationChatService.getSession(userId, workspaceId, sessionId);
      res.json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async sendMessage(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = sendMessageBodySchema.parse(req.body);
      const session = await ideationChatService.sendMessage(
        userId,
        workspaceId,
        sessionId,
        body.content
      );
      res.json({ session });
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async streamSendMessage(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = sendMessageBodySchema.parse(req.body);
      await ideationChatService.streamSendMessage(
        res,
        userId,
        workspaceId,
        sessionId,
        body.content
      );
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      if (res.headersSent) {
        const message = e instanceof Error ? e.message : 'Failed';
        res.write(`data: ${JSON.stringify({ type: 'error', message })}\n\n`);
        res.end();
        return;
      }
      const message = e instanceof Error ? e.message : 'Failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async prepareSummary(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const session = await ideationChatService.prepareSummary(userId, workspaceId, sessionId);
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
      const result = await ideationChatService.generateDraft(userId, workspaceId, sessionId);
      res.json(result);
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Generation failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async regenerateIntoRun(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const body = regenerateIntoRunBodySchema.parse(req.body);
      const result = await ideationChatService.regenerateDraftIntoRun(
        userId,
        workspaceId,
        sessionId,
        body.runId
      );
      res.json(result);
    } catch (e: unknown) {
      if (handleOpenAi(res, e)) return;
      const message = e instanceof Error ? e.message : 'Generation failed';
      res.status(statusForError(message)).json({ error: message });
    }
  }
}

export const ideationChatController = new IdeationChatController();
