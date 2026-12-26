import { GhostwriterSessionStatus, PostGenerationRunStatus, Prisma } from '@prisma/client';
import type { GhostwriterSession } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { workspacesService } from '../workspaces/workspaces.service';
import { validatePostText } from '../postGeneration/postGeneration.validate';
import type { NormalizedTextPostIntake, WriterOutput } from '../postGeneration/postGeneration.types';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import {
  GHOSTWRITER_MAX_QUESTIONS,
  isGhostwriterPostTypeId,
  type GhostwriterPostTypeId,
} from './ghostwriter.constants';
import {
  runGhostwriterDraft,
  runGhostwriterNextQuestion,
  runGhostwriterStructuredContext,
  runGhostwriterSummary,
} from './ghostwriter.agents';
import type {
  GhostwriterAnswerDto,
  GhostwriterQuestionDto,
  GhostwriterSummaryDto,
} from './ghostwriter.schema';

export type GhostwriterPhaseDto =
  | 'post_type'
  | 'core_idea'
  | 'questions'
  | 'summary'
  | 'generating'
  | 'complete';

export type GhostwriterSessionDto = {
  sessionId: string;
  phase: GhostwriterPhaseDto;
  postType: GhostwriterPostTypeId | null;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  currentQuestion: GhostwriterQuestionDto | null;
  questionIndex: number;
  totalQuestionsAsked: number;
  summary: GhostwriterSummaryDto | null;
  generatedDraft: string | null;
  postGenerationRunId: string | null;
};

function parseAnswers(raw: unknown): GhostwriterAnswerDto[] {
  if (!Array.isArray(raw)) return [];
  const out: GhostwriterAnswerDto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (typeof o.questionId !== 'string' || typeof o.prompt !== 'string') continue;
    if (typeof o.value === 'string' && o.value.trim()) {
      out.push({ questionId: o.questionId, prompt: o.prompt, value: o.value.trim() });
    } else if (Array.isArray(o.value)) {
      const arr = o.value
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim());
      if (arr.length) out.push({ questionId: o.questionId, prompt: o.prompt, value: arr });
    }
  }
  return out;
}

function parseQuestion(raw: unknown): GhostwriterQuestionDto | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.prompt !== 'string' || typeof o.inputType !== 'string') {
    return null;
  }
  return raw as GhostwriterQuestionDto;
}

function parseSummary(raw: unknown): GhostwriterSummaryDto | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;

  const overallSummary =
    typeof o.overallSummary === 'string' && o.overallSummary.trim()
      ? o.overallSummary.trim()
      : null;

  const sections: GhostwriterSummaryDto['sections'] = [];
  if (Array.isArray(o.sections)) {
    for (const item of o.sections) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      if (typeof s.title !== 'string' || typeof s.detail !== 'string') continue;
      const title = s.title.trim();
      const detail = s.detail.trim();
      if (title && detail) sections.push({ title, detail });
    }
  }

  if (sections.length && overallSummary) {
    const bullets = Array.isArray(o.bullets)
      ? o.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
      : sections.map((s) => `${s.title}: ${s.detail.slice(0, 160)}`);
    return { overallSummary, sections, bullets };
  }

  if (!Array.isArray(o.bullets)) return null;
  const bullets = o.bullets.filter(
    (b): b is string => typeof b === 'string' && b.trim().length > 0
  );
  if (!bullets.length) return null;

  return {
    overallSummary: overallSummary ?? bullets.join(' '),
    sections: bullets.map((detail, i) => ({
      title: `Point ${i + 1}`,
      detail,
    })),
    bullets,
  };
}

function statusToPhase(status: GhostwriterSessionStatus): GhostwriterPhaseDto {
  switch (status) {
    case GhostwriterSessionStatus.POST_TYPE:
      return 'post_type';
    case GhostwriterSessionStatus.CORE_IDEA:
      return 'core_idea';
    case GhostwriterSessionStatus.QUESTIONS:
      return 'questions';
    case GhostwriterSessionStatus.SUMMARY:
      return 'summary';
    case GhostwriterSessionStatus.GENERATING:
      return 'generating';
    case GhostwriterSessionStatus.COMPLETE:
      return 'complete';
    case GhostwriterSessionStatus.FAILED:
      return 'post_type';
    default:
      return 'post_type';
  }
}

function toSessionDto(row: GhostwriterSession): GhostwriterSessionDto {
  const postType =
    row.postType && isGhostwriterPostTypeId(row.postType) ? row.postType : null;

  return {
    sessionId: row.id,
    phase: statusToPhase(row.status),
    postType,
    coreIdea: row.coreIdea ?? '',
    answers: parseAnswers(row.answers),
    currentQuestion: parseQuestion(row.currentQuestion),
    questionIndex: row.questionIndex,
    totalQuestionsAsked: row.totalQuestionsAsked,
    summary: parseSummary(row.summary),
    generatedDraft: row.generatedDraft,
    postGenerationRunId: row.postGenerationRunId,
  };
}

async function getSessionForUser(userId: string, workspaceId: string, sessionId: string) {
  await workspacesService.assertWorkspaceAccess(userId, workspaceId);
  const row = await prisma.ghostwriterSession.findFirst({
    where: { id: sessionId, workspaceId, userId },
  });
  if (!row) throw new Error('Not found');
  return row;
}

function ghostwriterNormalizedIntake(
  coreIdea: string,
  postType: GhostwriterPostTypeId
): NormalizedTextPostIntake {
  return {
    topic: coreIdea,
    tone: 'professional',
    contentStyle: postType,
    length: 'medium',
    locale: 'en',
    mustInclude: [],
    mustAvoid: [],
    sourceContext: [],
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
  };
}

function assertPostType(row: GhostwriterSession): GhostwriterPostTypeId {
  if (!row.postType || !isGhostwriterPostTypeId(row.postType)) {
    throw new Error('Invalid session: post type required');
  }
  return row.postType;
}

async function ensureStructuredContext(row: GhostwriterSession): Promise<Record<string, unknown>> {
  if (row.structuredContext && typeof row.structuredContext === 'object') {
    return row.structuredContext as Record<string, unknown>;
  }
  const postType = assertPostType(row);
  const coreIdea = row.coreIdea?.trim() ?? '';
  const answers = parseAnswers(row.answers);
  const structuredContext = await runGhostwriterStructuredContext({
    postType,
    coreIdea,
    answers,
  });
  await prisma.ghostwriterSession.update({
    where: { id: row.id },
    data: { structuredContext: structuredContext as object },
  });
  return structuredContext;
}

async function transitionToSummary(row: GhostwriterSession) {
  const postType = assertPostType(row);
  const coreIdea = row.coreIdea?.trim() ?? '';
  const answers = parseAnswers(row.answers);
  const structuredContext = await ensureStructuredContext(row);
  const summaryResult = await runGhostwriterSummary({
    postType,
    coreIdea,
    answers,
    structuredContext,
  });

  const updated = await prisma.ghostwriterSession.update({
    where: { id: row.id },
    data: {
      status: GhostwriterSessionStatus.SUMMARY,
      currentQuestion: Prisma.DbNull,
      summary: summaryResult as object,
      structuredContext: structuredContext as object,
    },
  });

  return toSessionDto(updated);
}

export class GhostwriterService {
  async createSession(userId: string, workspaceId: string, postType: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    if (!isGhostwriterPostTypeId(postType)) {
      throw new Error('Invalid post type');
    }

    const row = await prisma.ghostwriterSession.create({
      data: {
        workspaceId,
        userId,
        status: GhostwriterSessionStatus.CORE_IDEA,
        postType,
      },
    });

    return toSessionDto(row);
  }

  async getSession(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    return toSessionDto(row);
  }

  async submitCoreIdea(userId: string, workspaceId: string, sessionId: string, coreIdea: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const postType = assertPostType(row);
    const trimmed = coreIdea.trim();
    if (!trimmed) throw new Error('Core idea is required');

    await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: {
        coreIdea: trimmed,
        status: GhostwriterSessionStatus.QUESTIONS,
        questionIndex: 0,
        totalQuestionsAsked: 0,
        answers: [],
        currentQuestion: Prisma.DbNull,
      },
    });

    const fresh = await getSessionForUser(userId, workspaceId, sessionId);
    return this.fetchNextQuestion(fresh, postType, trimmed, [], 0, 0);
  }

  private async fetchNextQuestion(
    row: GhostwriterSession,
    postType: GhostwriterPostTypeId,
    coreIdea: string,
    answers: GhostwriterAnswerDto[],
    questionIndex: number,
    totalQuestionsAsked: number
  ) {
    const next = await runGhostwriterNextQuestion({
      postType,
      coreIdea,
      answers,
      questionIndex,
      totalQuestionsAsked,
    });

    if (next.done || !next.question) {
      return transitionToSummary(row);
    }

    const updated = await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: {
        status: GhostwriterSessionStatus.QUESTIONS,
        currentQuestion: next.question as object,
        questionIndex,
      },
    });

    return toSessionDto(updated);
  }

  async submitAnswer(
    userId: string,
    workspaceId: string,
    sessionId: string,
    answer: GhostwriterAnswerDto
  ) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const postType = assertPostType(row);
    const coreIdea = row.coreIdea?.trim() ?? '';
    if (!coreIdea) throw new Error('Core idea is required');

    const answers = [...parseAnswers(row.answers), answer];
    const nextIndex = row.questionIndex + 1;
    const nextAsked = row.totalQuestionsAsked + 1;

    await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: {
        answers: answers as object,
        questionIndex: nextIndex,
        totalQuestionsAsked: nextAsked,
        currentQuestion: Prisma.DbNull,
      },
    });

    const fresh = await getSessionForUser(userId, workspaceId, sessionId);

    if (nextAsked >= GHOSTWRITER_MAX_QUESTIONS) {
      return transitionToSummary(fresh);
    }

    return this.fetchNextQuestion(fresh, postType, coreIdea, answers, nextIndex, nextAsked);
  }

  async updateSummary(
    userId: string,
    workspaceId: string,
    sessionId: string,
    summary: GhostwriterSummaryDto
  ) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const updated = await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: {
        summary: {
          overallSummary: summary.overallSummary.trim(),
          sections: summary.sections.map((s) => ({
            title: s.title.trim(),
            detail: s.detail.trim(),
          })),
          bullets:
            summary.bullets?.map((b) => b.trim()).filter(Boolean) ??
            summary.sections.map((s) => `${s.title}: ${s.detail.slice(0, 160)}`),
        } as object,
      },
    });
    return toSessionDto(updated);
  }

  async regenerateSummary(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    return transitionToSummary(row);
  }

  async generateDraft(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const postType = assertPostType(row);
    const coreIdea = row.coreIdea?.trim() ?? '';
    const answers = parseAnswers(row.answers);
    const summary = parseSummary(row.summary);
    if (!summary?.sections.length) {
      throw new Error('Summary required before generation');
    }

    await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: { status: GhostwriterSessionStatus.GENERATING },
    });

    try {
      const structuredContext = await ensureStructuredContext(row);
      const draft = await runGhostwriterDraft({
        postType,
        coreIdea,
        answers,
        structuredContext,
        summary,
      });

      const normalized = ghostwriterNormalizedIntake(coreIdea, postType);
      const writerOutput: WriterOutput = {
        post_text: draft.postText,
        hook_line: draft.hookLine,
        cta_line: draft.ctaLine,
        variants: [],
      };
      const validation = validatePostText(writerOutput, normalized);

      const run = await prisma.postGenerationRun.create({
        data: {
          workspaceId,
          userId,
          status: PostGenerationRunStatus.COMPLETED,
          intake: {
            source: 'ghostwriter',
            ghostwriterSessionId: sessionId,
            postType,
            coreIdea,
            answers,
          } as object,
          normalized: {
            topic: coreIdea,
            postType,
            source: 'ghostwriter',
          } as object,
          final: {
            postText: draft.postText,
            hookLine: draft.hookLine,
            ctaLine: draft.ctaLine,
            variants: [],
          } as object,
          validation: validation as object,
        },
      });

      const updated = await prisma.ghostwriterSession.update({
        where: { id: row.id },
        data: {
          status: GhostwriterSessionStatus.COMPLETE,
          generatedDraft: draft.postText,
          postGenerationRunId: run.id,
          structuredContext: structuredContext as object,
        },
      });

      return {
        session: toSessionDto(updated),
        runId: run.id,
        validation,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Generation failed';
      await prisma.ghostwriterSession.update({
        where: { id: row.id },
        data: {
          status: GhostwriterSessionStatus.FAILED,
          errorMessage: message.slice(0, 4000),
        },
      });
      if (e instanceof OpenAINotConfiguredError) throw e;
      throw e instanceof Error ? e : new Error(message);
    }
  }

  async backToQuestions(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const postType = assertPostType(row);
    const coreIdea = row.coreIdea?.trim() ?? '';
    const answers = parseAnswers(row.answers);

    await prisma.ghostwriterSession.update({
      where: { id: row.id },
      data: {
        status: GhostwriterSessionStatus.QUESTIONS,
        summary: Prisma.DbNull,
        currentQuestion: Prisma.DbNull,
      },
    });

    const fresh = await getSessionForUser(userId, workspaceId, sessionId);
    const idx = Math.max(0, answers.length);
    return this.fetchNextQuestion(fresh, postType, coreIdea, answers, idx, fresh.totalQuestionsAsked);
  }
}

export const ghostwriterService = new GhostwriterService();
