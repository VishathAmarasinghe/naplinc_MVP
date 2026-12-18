import { PostGenerationRunStatus } from '@prisma/client';
import type { Response } from 'express';
import prisma from '../../shared/database/prisma';
import { config } from '../../shared/config';
import { runBriefAgent } from './postGeneration.briefAgent';
import { runTextPostPipeline } from './postGeneration.pipeline';
import { parseTextPostIntakeBody } from './postGeneration.intake';
import { normalizeTextPostIntake } from './postGeneration.normalize';
import type { NormalizedTextPostIntake, TextPostIntakeRaw } from './postGeneration.types';
import { validatePostText } from './postGeneration.validate';
import { runWriterAgentStreaming } from './postGeneration.writerAgent';
import { workspacesService } from '../workspaces/workspaces.service';
import { OpenAINotConfiguredError } from './postGeneration.llm';
import { runPostQualityReviewLlm } from './postGeneration.qualityReview.agent';
import { runPostQualityRemediateLlm } from './postGeneration.qualityReview.remediate';
import type { PostQualityRemediateResult } from './postGeneration.qualityReview.remediate';
import { isPostQualityMetricId } from './postGeneration.qualityReview.constants';
import type { PostQualityReviewPersisted } from './postGeneration.qualityReview.schema';

function postGenerationSnippetFromBrief(intake: object, normalized: object | null): string {
  const i = intake as Record<string, unknown>;
  const idea = typeof i.idea === 'string' ? i.idea.trim() : '';
  const topic = typeof i.topic === 'string' ? i.topic.trim() : '';
  const fromIntake = idea || topic;
  const norm = normalized as Record<string, unknown> | null;
  const fromNorm = typeof norm?.topic === 'string' ? norm.topic.trim() : '';
  const base = fromIntake || fromNorm || 'Generated post';
  return base.length <= 140 ? base : `${base.slice(0, 139)}…`;
}

function firstLineFromPost(text: string, maxLen = 72): string {
  const line = text.split(/\r?\n/).find((s) => s.trim().length)?.trim() ?? text.trim();
  if (line.length <= maxLen) return line;
  return `${line.slice(0, Math.max(maxLen - 1, 0))}…`;
}

function writeSse(res: Response, payload: object): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export class PostGenerationService {
  async createAndRun(userId: string, workspaceId: string, body: unknown) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const raw = parseTextPostIntakeBody(body);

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
   * Merge `postText` into persisted `final` JSON (keeps hookLine, ctaLine, variants, etc.).
   */
  async saveDraftPostText(userId: string, workspaceId: string, runId: string, body: unknown): Promise<{ savedAt: string }> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const o = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (typeof o.postText !== 'string') {
      throw new Error('Invalid draft: postText must be a string');
    }
    const postText = o.postText;

    const run = await prisma.postGenerationRun.findFirst({
      where: { id: runId, workspaceId, userId },
    });
    if (!run) {
      throw new Error('Not found');
    }

    const prev =
      run.final && typeof run.final === 'object' && !Array.isArray(run.final)
        ? { ...(run.final as Record<string, unknown>) }
        : {};

    const nextFinal = {
      ...prev,
      postText,
    };

    const updated = await prisma.postGenerationRun.update({
      where: { id: run.id },
      data: { final: nextFinal as object },
    });

    return { savedAt: updated.updatedAt.toISOString() };
  }

  /**
   * Recent runs for the workspace (current user only), newest first — for generation history UI.
   */
  async listRuns(userId: string, workspaceId: string, opts?: { limit?: number }) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const rawLimit = opts?.limit ?? 25;
    const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25, 1), 50);

    const rows = await prisma.postGenerationRun.findMany({
      where: { workspaceId, userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        intake: true,
        normalized: true,
        errorMessage: true,
        final: true,
      },
    });

    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      snippet: postGenerationSnippetFromBrief(r.intake as object, r.normalized as object | null),
      headline:
        typeof (r.final as { postText?: string } | null)?.postText === 'string'
          ? firstLineFromPost((r.final as { postText: string }).postText)
          : null,
      canOpenPreview: r.status === 'COMPLETED' && Boolean((r.final as { postText?: unknown } | null)?.postText),
      errorPreview: r.status === 'FAILED' ? (r.errorMessage ?? '').slice(0, 200) || null : null,
    }));
  }

  /**
   * Server-Sent Events: emits one event per pipeline stage so the client can show live agent progress.
   * Validates intake before opening the stream; returns JSON errors (400/503) if the stream cannot start.
   */
  async streamCreateAndRun(res: Response, userId: string, workspaceId: string, body: unknown): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    if (!config.openai.apiKey) {
      res.status(503).json({
        error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
        code: 'OPENAI_NOT_CONFIGURED',
      });
      return;
    }

    let raw: TextPostIntakeRaw;
    let normalized: NormalizedTextPostIntake;
    try {
      raw = parseTextPostIntakeBody(body);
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
          ideaPreview: normalized.topic.slice(0, 200),
          topicPreview: normalized.topic.slice(0, 200),
          tone: normalized.tone,
          length: normalized.length,
          audience: normalized.audience ?? null,
          audienceTags: normalized.audience
            ? normalized.audience.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          locale: normalized.locale,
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

  async scorePostQualityReview(
    userId: string,
    workspaceId: string,
    runId: string,
    postText: unknown
  ): Promise<PostQualityReviewPersisted> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const text = typeof postText === 'string' ? postText : '';
    if (!text.trim()) {
      throw new Error('Invalid intake: postText is required');
    }
    const run = await prisma.postGenerationRun.findFirst({
      where: { id: runId, workspaceId, userId },
    });
    if (!run) {
      throw new Error('Not found');
    }
    try {
      const review = await runPostQualityReviewLlm(text);
      await prisma.postGenerationRun.update({
        where: { id: run.id },
        data: { postQualityReview: review as object },
      });
      return review;
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) throw e;
      throw e instanceof Error ? e : new Error('Quality review failed');
    }
  }

  async remediatePostQualityReview(
    userId: string,
    workspaceId: string,
    runId: string,
    body: unknown
  ): Promise<PostQualityRemediateResult> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const o = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const postText = typeof o.postText === 'string' ? o.postText : '';
    const metricIdRaw = typeof o.metricId === 'string' ? o.metricId : '';
    const improvements = Array.isArray(o.improvements)
      ? o.improvements.filter((x): x is string => typeof x === 'string').map((s) => s.trim()).filter(Boolean)
      : [];
    if (!postText.trim()) {
      throw new Error('Invalid intake: postText is required');
    }
    if (!isPostQualityMetricId(metricIdRaw)) {
      throw new Error('Invalid intake: metricId is not recognized');
    }
    const run = await prisma.postGenerationRun.findFirst({
      where: { id: runId, workspaceId, userId },
    });
    if (!run) {
      throw new Error('Not found');
    }
    try {
      return await runPostQualityRemediateLlm({
        postText,
        metricId: metricIdRaw,
        improvements,
        brief: run.brief ?? undefined,
      });
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) throw e;
      throw e instanceof Error ? e : new Error('Remediation failed');
    }
  }
}

export const postGenerationService = new PostGenerationService();
