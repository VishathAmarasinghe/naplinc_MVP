import { PostGenerationRunStatus } from '@prisma/client';
import type { Response } from 'express';
import prisma from '../../shared/database/prisma';
import { config } from '../../shared/config';
import { runBriefAgent } from './postGeneration.briefAgent';
import { runTextPostPipeline } from './postGeneration.pipeline';
import { normalizeTextPostIntake } from './postGeneration.normalize';
import type { NormalizedTextPostIntake, TextPostIntakeRaw } from './postGeneration.types';
import { validatePostText } from './postGeneration.validate';
import { runWriterAgentStreaming } from './postGeneration.writerAgent';
import { workspacesService } from '../workspaces/workspaces.service';

function writeSse(res: Response, payload: object): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export class PostGenerationService {
  async createAndRun(userId: string, workspaceId: string, raw: TextPostIntakeRaw) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const run = await prisma.postGenerationRun.create({
      data: {
        workspaceId,
        userId,
        status: PostGenerationRunStatus.RUNNING,
        intake: raw as object,
      },
    });

    try {
      const artifacts = await runTextPostPipeline(raw);

      const updated = await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: {
          status: PostGenerationRunStatus.COMPLETED,
          normalized: artifacts.normalized as object,
          brief: artifacts.brief as object,
          draft: artifacts.draft as object,
          final: artifacts.final as object,
          validation: artifacts.validation as object,
          errorMessage: null,
        },
      });

      return {
        run: updated,
        ...artifacts,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Pipeline failed';
      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: {
          status: PostGenerationRunStatus.FAILED,
          errorMessage: message.slice(0, 4000),
        },
      });
      throw e;
    }
  }

  async getRun(userId: string, workspaceId: string, runId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const run = await prisma.postGenerationRun.findFirst({
      where: { id: runId, workspaceId, userId },
    });
    if (!run) {
      throw new Error('Not found');
    }
    return run;
  }

  /**
   * Server-Sent Events: emits one event per pipeline stage so the client can show live agent progress.
   * Validates intake before opening the stream; returns JSON errors (400/503) if the stream cannot start.
   */
  async streamCreateAndRun(res: Response, userId: string, workspaceId: string, raw: TextPostIntakeRaw): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    if (!config.openai.apiKey) {
      res.status(503).json({
        error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
        code: 'OPENAI_NOT_CONFIGURED',
      });
      return;
    }

    let normalized: NormalizedTextPostIntake;
    try {
      normalized = normalizeTextPostIntake(raw);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Invalid intake';
      res.status(400).json({ error: msg });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const run = await prisma.postGenerationRun.create({
      data: {
        workspaceId,
        userId,
        status: PostGenerationRunStatus.RUNNING,
        intake: raw as object,
        normalized: normalized as object,
      },
    });

    const send = (payload: object) => writeSse(res, payload);

    try {
      send({ type: 'run', runId: run.id });

      send({ type: 'step', step: 'normalize', status: 'started' });
      send({
        type: 'step',
        step: 'normalize',
        status: 'completed',
        detail: {
          topicPreview: normalized.topic.slice(0, 200),
          tone: normalized.tone,
          contentStyle: normalized.contentStyle,
          length: normalized.length,
          locale: normalized.locale,
          mustIncludeCount: normalized.mustInclude.length,
          mustAvoidCount: normalized.mustAvoid.length,
        },
      });

      send({ type: 'step', step: 'brief', status: 'started' });
      const brief = await runBriefAgent(normalized);
      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: { brief: brief as object },
      });
      send({
        type: 'step',
        step: 'brief',
        status: 'completed',
        detail: {
          workingTitle: brief.working_title,
          oneLine: brief.one_line_positioning,
          angle: brief.angle.slice(0, 220),
          keyPointsCount: brief.key_points.length,
        },
      });

      send({ type: 'step', step: 'writer', status: 'started' });
      const draft = await runWriterAgentStreaming(normalized, brief, (preview) => {
        send({ type: 'post_text_preview', text: preview });
      });
      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: { draft: draft as object },
      });
      send({
        type: 'step',
        step: 'writer',
        status: 'completed',
        detail: {
          hookPreview: draft.hook_line.slice(0, 220),
          charCount: draft.post_text.length,
        },
      });

      send({ type: 'step', step: 'validate', status: 'started' });
      const validation = validatePostText(draft, normalized);
      const final = {
        postText: draft.post_text,
        hookLine: draft.hook_line,
        ctaLine: draft.cta_line,
        variants: draft.variants,
      };

      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: {
          status: PostGenerationRunStatus.COMPLETED,
          final: final as object,
          validation: validation as object,
        },
      });

      send({
        type: 'step',
        step: 'validate',
        status: 'completed',
        detail: { ok: validation.ok, issues: validation.issues },
      });

      send({
        type: 'done',
        runId: run.id,
        normalized,
        brief,
        draft,
        final,
        validation,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Pipeline failed';
      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: {
          status: PostGenerationRunStatus.FAILED,
          errorMessage: message.slice(0, 4000),
        },
      });
      send({ type: 'error', message: message.slice(0, 800) });
    } finally {
      res.end();
    }
  }
}

export const postGenerationService = new PostGenerationService();
