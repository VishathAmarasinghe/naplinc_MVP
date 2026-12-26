import { IdeationChatSessionStatus, PostGenerationRunStatus } from '@prisma/client';
import type { IdeationChatSession } from '@prisma/client';
import type { Response } from 'express';
import { randomUUID } from 'crypto';
import prisma from '../../shared/database/prisma';
import { config } from '../../shared/config';
import { workspacesService } from '../workspaces/workspaces.service';
import { validatePostText } from '../postGeneration/postGeneration.validate';
import type { NormalizedTextPostIntake, WriterOutput } from '../postGeneration/postGeneration.types';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import {
  IDEATION_CHAT_MIN_USER_MESSAGES_FOR_GENERATE,
  IDEATION_CHAT_READINESS_THRESHOLD,
} from './ideationChat.constants';
import {
  runIdeationChatConversationSummary,
  runIdeationChatDevelopedSummary,
  runIdeationChatDraft,
  runIdeationChatTurn,
  runIdeationChatTurnStream,
} from './ideationChat.agents';
import {
  buildLlmConversationContext,
  getMessagesPendingSummarization,
  shouldCompactConversation,
} from './ideationChat.memory';
import type {
  IdeationChatDevelopedSummaryDto,
  IdeationChatExtractedContextDto,
  IdeationChatMessageDto,
} from './ideationChat.schema';

export type IdeationChatPhaseDto = 'chat' | 'understanding' | 'generating' | 'complete';

export type IdeationChatStreamEvent =
  | { type: 'delta'; text: string }
  | {
      type: 'meta';
      extractedContext: IdeationChatExtractedContextDto;
      readinessScore: number;
      generationReady: boolean;
    }
  | { type: 'done'; session: IdeationChatSessionDto }
  | { type: 'error'; message: string; code?: string };

function writeSse(res: Response, payload: IdeationChatStreamEvent): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export type IdeationChatSessionDto = {
  sessionId: string;
  phase: IdeationChatPhaseDto;
  messages: IdeationChatMessageDto[];
  extractedContext: IdeationChatExtractedContextDto;
  generationReady: boolean;
  readinessScore: number;
  developedSummary: IdeationChatDevelopedSummaryDto | null;
  generatedDraft: string | null;
  postGenerationRunId: string | null;
};

function emptyContext(): IdeationChatExtractedContextDto {
  return {
    topic: null,
    audience: null,
    mainInsight: null,
    tone: null,
    hookIdeas: [],
  };
}

function parseMessages(raw: unknown): IdeationChatMessageDto[] {
  if (!Array.isArray(raw)) return [];
  const out: IdeationChatMessageDto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (o.role !== 'user' && o.role !== 'assistant') continue;
    if (typeof o.content !== 'string' || !o.content.trim()) continue;
    const msg: IdeationChatMessageDto = {
      id: typeof o.id === 'string' ? o.id : randomUUID(),
      role: o.role,
      content: o.content.trim(),
      createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date().toISOString(),
    };
    if (Array.isArray(o.followUpSuggestions)) {
      msg.followUpSuggestions = o.followUpSuggestions.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0
      );
    }
    out.push(msg);
  }
  return out;
}

function parseContext(raw: unknown): IdeationChatExtractedContextDto {
  if (!raw || typeof raw !== 'object') return emptyContext();
  const o = raw as Record<string, unknown>;
  return {
    topic: typeof o.topic === 'string' && o.topic.trim() ? o.topic.trim() : null,
    audience: typeof o.audience === 'string' && o.audience.trim() ? o.audience.trim() : null,
    mainInsight:
      typeof o.mainInsight === 'string' && o.mainInsight.trim() ? o.mainInsight.trim() : null,
    tone: typeof o.tone === 'string' && o.tone.trim() ? o.tone.trim() : null,
    hookIdeas: Array.isArray(o.hookIdeas)
      ? o.hookIdeas
          .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
          .map((h) => h.trim())
      : [],
  };
}

function parseDevelopedSummary(raw: unknown): IdeationChatDevelopedSummaryDto | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.overview !== 'string' || !o.overview.trim()) return null;
  if (!Array.isArray(o.points)) return null;
  const points = o.points
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => p.trim());
  if (!points.length) return null;
  return { overview: o.overview.trim(), points };
}

function statusToPhase(status: IdeationChatSessionStatus): IdeationChatPhaseDto {
  switch (status) {
    case IdeationChatSessionStatus.CHAT:
      return 'chat';
    case IdeationChatSessionStatus.UNDERSTANDING:
      return 'understanding';
    case IdeationChatSessionStatus.GENERATING:
      return 'generating';
    case IdeationChatSessionStatus.COMPLETE:
      return 'complete';
    case IdeationChatSessionStatus.FAILED:
      return 'chat';
    default:
      return 'chat';
  }
}

function applyReadinessGuards(
  messages: IdeationChatMessageDto[],
  readinessScore: number,
  generationReady: boolean
): { readinessScore: number; generationReady: boolean } {
  const userCount = messages.filter((m) => m.role === 'user').length;
  let score = readinessScore;
  let ready = generationReady;
  if (userCount < IDEATION_CHAT_MIN_USER_MESSAGES_FOR_GENERATE) {
    ready = false;
    score = Math.min(score, IDEATION_CHAT_READINESS_THRESHOLD - 0.05);
  }
  if (ready && score < IDEATION_CHAT_READINESS_THRESHOLD) {
    score = IDEATION_CHAT_READINESS_THRESHOLD;
  }
  return { readinessScore: score, generationReady: ready };
}

function toSessionDto(row: IdeationChatSession): IdeationChatSessionDto {
  return {
    sessionId: row.id,
    phase: statusToPhase(row.status),
    messages: parseMessages(row.messages),
    extractedContext: parseContext(row.extractedContext),
    generationReady: row.generationReady,
    readinessScore: row.readinessScore,
    developedSummary: parseDevelopedSummary(row.developedSummary),
    generatedDraft: row.generatedDraft,
    postGenerationRunId: row.postGenerationRunId,
  };
}

async function getSessionForUser(userId: string, workspaceId: string, sessionId: string) {
  await workspacesService.assertWorkspaceAccess(userId, workspaceId);
  const row = await prisma.ideationChatSession.findFirst({
    where: { id: sessionId, workspaceId, userId },
  });
  if (!row) throw new Error('Not found');
  return row;
}

type ConversationMemoryState = {
  conversationSummary: string | null;
  summarizedMessageCount: number;
};

async function compactConversationMemory(params: {
  messages: IdeationChatMessageDto[];
  extractedContext: IdeationChatExtractedContextDto;
  memory: ConversationMemoryState;
}): Promise<ConversationMemoryState> {
  let { conversationSummary, summarizedMessageCount } = params.memory;

  while (shouldCompactConversation(params.messages, summarizedMessageCount)) {
    const batch = getMessagesPendingSummarization(params.messages, summarizedMessageCount);
    if (!batch.length) break;

    conversationSummary = await runIdeationChatConversationSummary({
      priorSummary: conversationSummary,
      messages: batch,
      extractedContext: params.extractedContext,
    });
    summarizedMessageCount += batch.length;
  }

  return { conversationSummary, summarizedMessageCount };
}

function normalizedFromContext(ctx: IdeationChatExtractedContextDto): NormalizedTextPostIntake {
  return {
    topic: ctx.topic?.trim() || 'Ideation chat post',
    tone: ctx.tone?.trim() || 'professional',
    contentStyle: 'conversation',
    audience: ctx.audience?.trim() || undefined,
    length: 'medium',
    locale: 'en',
    mustInclude: [],
    mustAvoid: [],
    sourceContext: [],
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
  };
}

export class IdeationChatService {
  async createSession(userId: string, workspaceId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const row = await prisma.ideationChatSession.create({
      data: {
        workspaceId,
        userId,
        status: IdeationChatSessionStatus.CHAT,
        extractedContext: emptyContext() as object,
      },
    });
    return toSessionDto(row);
  }

  async getSession(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    return toSessionDto(row);
  }

  async sendMessage(userId: string, workspaceId: string, sessionId: string, content: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const trimmed = content.trim();
    if (!trimmed) throw new Error('Message is required');

    const messages = parseMessages(row.messages);
    const userMessage: IdeationChatMessageDto = {
      id: `user-${randomUUID().slice(0, 8)}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const withUser = [...messages, userMessage];
    let extractedContext = parseContext(row.extractedContext);
    const userMessageCount = withUser.filter((m) => m.role === 'user').length;

    const turn = await runIdeationChatTurn({
      conversation: buildLlmConversationContext(withUser, row.conversationSummary),
      totalUserMessageCount: userMessageCount,
      extractedContext,
    });
    const allMessages = [...withUser, turn.assistantMessage];
    extractedContext = turn.extractedContext;
    const readiness = applyReadinessGuards(
      allMessages,
      turn.readinessScore,
      turn.generationReady
    );

    const memory = await compactConversationMemory({
      messages: allMessages,
      extractedContext,
      memory: {
        conversationSummary: row.conversationSummary,
        summarizedMessageCount: row.summarizedMessageCount,
      },
    });

    const updated = await prisma.ideationChatSession.update({
      where: { id: row.id },
      data: {
        status: IdeationChatSessionStatus.CHAT,
        messages: allMessages as object,
        extractedContext: extractedContext as object,
        readinessScore: readiness.readinessScore,
        generationReady: readiness.generationReady,
        conversationSummary: memory.conversationSummary,
        summarizedMessageCount: memory.summarizedMessageCount,
      },
    });

    return toSessionDto(updated);
  }

  async streamSendMessage(
    res: Response,
    userId: string,
    workspaceId: string,
    sessionId: string,
    content: string
  ): Promise<void> {
    if (!config.openai.apiKey) {
      res.status(503).json({
        error: 'AI is not configured. Set OPENAI_API_KEY on the server.',
        code: 'OPENAI_NOT_CONFIGURED',
      });
      return;
    }

    const trimmed = content.trim();
    if (!trimmed) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    let row: IdeationChatSession;
    try {
      row = await getSessionForUser(userId, workspaceId, sessionId);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Not found';
      res.status(message === 'Not found' ? 404 : 400).json({ error: message });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const send = (payload: IdeationChatStreamEvent) => writeSse(res, payload);

    try {
      const messages = parseMessages(row.messages);
      const userMessage: IdeationChatMessageDto = {
        id: `user-${randomUUID().slice(0, 8)}`,
        role: 'user',
        content: trimmed,
        createdAt: new Date().toISOString(),
      };
      const withUser = [...messages, userMessage];
      let extractedContext = parseContext(row.extractedContext);
      const userMessageCount = withUser.filter((m) => m.role === 'user').length;
      const conversation = buildLlmConversationContext(withUser, row.conversationSummary);

      const turn = await runIdeationChatTurnStream({
        conversation,
        totalUserMessageCount: userMessageCount,
        extractedContext,
        onDelta: (text) => send({ type: 'delta', text }),
      });

      const allMessages = [...withUser, turn.assistantMessage];
      extractedContext = turn.extractedContext;
      const readiness = applyReadinessGuards(
        allMessages,
        turn.readinessScore,
        turn.generationReady
      );

      send({
        type: 'meta',
        extractedContext,
        readinessScore: readiness.readinessScore,
        generationReady: readiness.generationReady,
      });

      const memory = await compactConversationMemory({
        messages: allMessages,
        extractedContext,
        memory: {
          conversationSummary: row.conversationSummary,
          summarizedMessageCount: row.summarizedMessageCount,
        },
      });

      const updated = await prisma.ideationChatSession.update({
        where: { id: row.id },
        data: {
          status: IdeationChatSessionStatus.CHAT,
          messages: allMessages as object,
          extractedContext: extractedContext as object,
          readinessScore: readiness.readinessScore,
          generationReady: readiness.generationReady,
          conversationSummary: memory.conversationSummary,
          summarizedMessageCount: memory.summarizedMessageCount,
        },
      });

      send({ type: 'done', session: toSessionDto(updated) });
      res.end();
    } catch (e: unknown) {
      if (e instanceof OpenAINotConfiguredError) {
        send({ type: 'error', message: 'AI is not configured.', code: 'OPENAI_NOT_CONFIGURED' });
      } else {
        const message = e instanceof Error ? e.message : 'Failed to send message';
        send({ type: 'error', message });
      }
      res.end();
    }
  }

  async prepareSummary(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const messages = parseMessages(row.messages);
    const extractedContext = parseContext(row.extractedContext);

    if (messages.filter((m) => m.role === 'user').length < IDEATION_CHAT_MIN_USER_MESSAGES_FOR_GENERATE) {
      throw new Error('Add more to the conversation before generating a draft');
    }

    const memory = await compactConversationMemory({
      messages,
      extractedContext,
      memory: {
        conversationSummary: row.conversationSummary,
        summarizedMessageCount: row.summarizedMessageCount,
      },
    });

    const developedSummary = await runIdeationChatDevelopedSummary({
      conversation: buildLlmConversationContext(messages, memory.conversationSummary),
      extractedContext,
    });

    const updated = await prisma.ideationChatSession.update({
      where: { id: row.id },
      data: {
        status: IdeationChatSessionStatus.UNDERSTANDING,
        developedSummary: developedSummary as object,
        conversationSummary: memory.conversationSummary,
        summarizedMessageCount: memory.summarizedMessageCount,
      },
    });

    return toSessionDto(updated);
  }

  async generateDraft(userId: string, workspaceId: string, sessionId: string) {
    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const messages = parseMessages(row.messages);
    const extractedContext = parseContext(row.extractedContext);
    let developedSummary = parseDevelopedSummary(row.developedSummary);

    const memory = await compactConversationMemory({
      messages,
      extractedContext,
      memory: {
        conversationSummary: row.conversationSummary,
        summarizedMessageCount: row.summarizedMessageCount,
      },
    });

    const conversation = buildLlmConversationContext(messages, memory.conversationSummary);

    if (!developedSummary) {
      developedSummary = await runIdeationChatDevelopedSummary({ conversation, extractedContext });
    }

    await prisma.ideationChatSession.update({
      where: { id: row.id },
      data: {
        status: IdeationChatSessionStatus.GENERATING,
        conversationSummary: memory.conversationSummary,
        summarizedMessageCount: memory.summarizedMessageCount,
      },
    });

    try {
      const draft = await runIdeationChatDraft({ conversation, extractedContext, developedSummary });
      const normalized = normalizedFromContext(extractedContext);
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
            source: 'ideation_chat',
            ideationChatSessionId: sessionId,
            developedSummary,
            extractedContext,
          } as object,
          normalized: normalized as object,
          final: {
            postText: draft.postText,
            hookLine: draft.hookLine,
            ctaLine: draft.ctaLine,
            variants: [],
          } as object,
          validation: validation as object,
        },
      });

      const updated = await prisma.ideationChatSession.update({
        where: { id: row.id },
        data: {
          status: IdeationChatSessionStatus.COMPLETE,
          generatedDraft: draft.postText,
          postGenerationRunId: run.id,
          developedSummary: developedSummary as object,
          conversationSummary: memory.conversationSummary,
          summarizedMessageCount: memory.summarizedMessageCount,
        },
      });

      return {
        session: toSessionDto(updated),
        runId: run.id,
        validation,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Generation failed';
      await prisma.ideationChatSession.update({
        where: { id: row.id },
        data: {
          status: IdeationChatSessionStatus.FAILED,
          errorMessage: message.slice(0, 4000),
        },
      });
      throw e;
    }
  }

  /** Regenerate LinkedIn draft from session and write into an existing post generation run. */
  async regenerateDraftIntoRun(
    userId: string,
    workspaceId: string,
    sessionId: string,
    runId: string
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existingRun = await prisma.postGenerationRun.findFirst({
      where: { id: runId, workspaceId, userId },
    });
    if (!existingRun) throw new Error('Not found');

    const row = await getSessionForUser(userId, workspaceId, sessionId);
    const messages = parseMessages(row.messages);
    const extractedContext = parseContext(row.extractedContext);
    let developedSummary = parseDevelopedSummary(row.developedSummary);

    const memory = await compactConversationMemory({
      messages,
      extractedContext,
      memory: {
        conversationSummary: row.conversationSummary,
        summarizedMessageCount: row.summarizedMessageCount,
      },
    });

    const conversation = buildLlmConversationContext(messages, memory.conversationSummary);

    if (!developedSummary) {
      developedSummary = await runIdeationChatDevelopedSummary({ conversation, extractedContext });
    }

    await prisma.ideationChatSession.update({
      where: { id: row.id },
      data: {
        status: IdeationChatSessionStatus.GENERATING,
        conversationSummary: memory.conversationSummary,
        summarizedMessageCount: memory.summarizedMessageCount,
      },
    });

    try {
      const draft = await runIdeationChatDraft({ conversation, extractedContext, developedSummary });
      const normalized = normalizedFromContext(extractedContext);
      const writerOutput: WriterOutput = {
        post_text: draft.postText,
        hook_line: draft.hookLine,
        cta_line: draft.ctaLine,
        variants: [],
      };
      const validation = validatePostText(writerOutput, normalized);
      const final = {
        postText: draft.postText,
        hookLine: draft.hookLine,
        ctaLine: draft.ctaLine,
        variants: [] as string[],
      };

      const priorIntake =
        existingRun.intake && typeof existingRun.intake === 'object'
          ? (existingRun.intake as Record<string, unknown>)
          : {};

      await prisma.postGenerationRun.update({
        where: { id: runId },
        data: {
          status: PostGenerationRunStatus.COMPLETED,
          intake: {
            ...priorIntake,
            source: 'ideation_chat',
            ideationChatSessionId: sessionId,
            developedSummary,
            extractedContext,
          } as object,
          normalized: normalized as object,
          final: final as object,
          validation: validation as object,
        },
      });

      const updated = await prisma.ideationChatSession.update({
        where: { id: row.id },
        data: {
          status: IdeationChatSessionStatus.COMPLETE,
          generatedDraft: draft.postText,
          postGenerationRunId: runId,
          developedSummary: developedSummary as object,
          conversationSummary: memory.conversationSummary,
          summarizedMessageCount: memory.summarizedMessageCount,
        },
      });

      return {
        session: toSessionDto(updated),
        runId,
        postText: draft.postText,
        validation,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Generation failed';
      await prisma.ideationChatSession.update({
        where: { id: row.id },
        data: {
          status: IdeationChatSessionStatus.FAILED,
          errorMessage: message.slice(0, 4000),
        },
      });
      throw e;
    }
  }
}

export const ideationChatService = new IdeationChatService();
