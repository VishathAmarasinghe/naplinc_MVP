import { randomUUID } from 'crypto';
import { z } from 'zod';
import { ideationChatStructuredOutput, streamIdeationChatReply } from './ideationChat.llm';
import type { IdeationChatLlmConversationContext } from './ideationChat.memory';
import {
  IDEATION_CHAT_CONVERSATION_SUMMARY_SYSTEM,
  IDEATION_CHAT_DEVELOPED_SUMMARY_SYSTEM,
  IDEATION_CHAT_DRAFT_SYSTEM,
  IDEATION_CHAT_REPLY_STREAM_SYSTEM,
  IDEATION_CHAT_REPLY_SYSTEM,
  IDEATION_CHAT_TURN_STATE_SYSTEM,
  buildConversationSummaryUserMessage,
  buildDevelopedSummaryUserMessage,
  buildDraftUserMessage,
  buildReplyUserMessage,
  buildTurnStateUserMessage,
} from './ideationChat.prompts';
import {
  ideationChatConversationSummaryLlmSchema,
  ideationChatDevelopedSummaryLlmSchema,
  ideationChatDraftLlmSchema,
  ideationChatReplyLlmSchema,
  ideationChatTurnStateLlmSchema,
  type IdeationChatDevelopedSummaryDto,
  type IdeationChatExtractedContextDto,
  type IdeationChatMessageDto,
} from './ideationChat.schema';

type TurnStateLlm = z.infer<typeof ideationChatTurnStateLlmSchema>;

function normalizeContext(raw: TurnStateLlm): IdeationChatExtractedContextDto {
  return {
    topic: raw.topic?.trim() || null,
    audience: raw.audience?.trim() || null,
    mainInsight: raw.mainInsight?.trim() || null,
    tone: raw.tone?.trim() || null,
    hookIdeas: (raw.hookIdeas ?? []).map((h) => h.trim()).filter(Boolean).slice(0, 5),
  };
}

export async function runIdeationChatConversationSummary(params: {
  priorSummary: string | null;
  messages: IdeationChatMessageDto[];
  extractedContext: IdeationChatExtractedContextDto;
}): Promise<string> {
  if (!params.messages.length) {
    return params.priorSummary?.trim() || '';
  }

  const raw = await ideationChatStructuredOutput({
    schema: ideationChatConversationSummaryLlmSchema,
    step: 'ideation_conversation_summary',
    schemaName: 'ideation_chat_conversation_summary',
    system: IDEATION_CHAT_CONVERSATION_SUMMARY_SYSTEM,
    user: buildConversationSummaryUserMessage({
      priorSummary: params.priorSummary,
      messages: params.messages,
      extractedContext: params.extractedContext as unknown as Record<string, unknown>,
    }),
  });

  return raw.summary.trim();
}

export async function runIdeationChatTurnStream(params: {
  conversation: IdeationChatLlmConversationContext;
  totalUserMessageCount: number;
  extractedContext: IdeationChatExtractedContextDto;
  onDelta: (chunk: string) => void;
}): Promise<{
  assistantMessage: IdeationChatMessageDto;
  extractedContext: IdeationChatExtractedContextDto;
  readinessScore: number;
  generationReady: boolean;
}> {
  const contextPayload = params.extractedContext as unknown as Record<string, unknown>;

  const turnStatePromise = ideationChatStructuredOutput({
    schema: ideationChatTurnStateLlmSchema,
    step: 'ideation_turn_state',
    schemaName: 'ideation_chat_turn_state',
    system: IDEATION_CHAT_TURN_STATE_SYSTEM,
    user: buildTurnStateUserMessage({
      conversation: params.conversation,
      extractedContext: contextPayload,
      totalUserMessageCount: params.totalUserMessageCount,
    }),
  });

  let content = await streamIdeationChatReply({
    step: 'ideation_reply',
    system: IDEATION_CHAT_REPLY_STREAM_SYSTEM,
    user: buildReplyUserMessage({
      conversation: params.conversation,
      extractedContext: contextPayload,
    }),
    onToken: params.onDelta,
  });

  const turnState = await turnStatePromise;

  if (
    turnState.generationReady &&
    params.totalUserMessageCount >= 2 &&
    !content.toLowerCase().includes('generate')
  ) {
    content +=
      '\n\nI think we have enough to shape a strong LinkedIn post — use **Generate draft** when you are ready, or keep exploring.';
  }

  const assistantMessage: IdeationChatMessageDto = {
    id: `assistant-${randomUUID().slice(0, 8)}`,
    role: 'assistant',
    content,
    createdAt: new Date().toISOString(),
    followUpSuggestions: (turnState.followUpSuggestions ?? [])
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4),
  };

  return {
    assistantMessage,
    extractedContext: normalizeContext(turnState),
    readinessScore: turnState.readinessScore,
    generationReady: turnState.generationReady,
  };
}

export async function runIdeationChatTurn(params: {
  conversation: IdeationChatLlmConversationContext;
  totalUserMessageCount: number;
  extractedContext: IdeationChatExtractedContextDto;
}): Promise<{
  assistantMessage: IdeationChatMessageDto;
  extractedContext: IdeationChatExtractedContextDto;
  readinessScore: number;
  generationReady: boolean;
}> {
  const contextPayload = params.extractedContext as unknown as Record<string, unknown>;

  const [replyResult, turnState] = await Promise.all([
    ideationChatStructuredOutput({
      schema: ideationChatReplyLlmSchema,
      step: 'ideation_reply',
      schemaName: 'ideation_chat_reply',
      system: IDEATION_CHAT_REPLY_SYSTEM,
      user: buildReplyUserMessage({
        conversation: params.conversation,
        extractedContext: contextPayload,
      }),
    }),
    ideationChatStructuredOutput({
      schema: ideationChatTurnStateLlmSchema,
      step: 'ideation_turn_state',
      schemaName: 'ideation_chat_turn_state',
      system: IDEATION_CHAT_TURN_STATE_SYSTEM,
      user: buildTurnStateUserMessage({
        conversation: params.conversation,
        extractedContext: contextPayload,
        totalUserMessageCount: params.totalUserMessageCount,
      }),
    }),
  ]);

  let content = replyResult.content.trim();
  if (
    turnState.generationReady &&
    params.totalUserMessageCount >= 2 &&
    !content.toLowerCase().includes('generate')
  ) {
    content +=
      '\n\nI think we have enough to shape a strong LinkedIn post — use **Generate draft** when you are ready, or keep exploring.';
  }

  const assistantMessage: IdeationChatMessageDto = {
    id: `assistant-${randomUUID().slice(0, 8)}`,
    role: 'assistant',
    content,
    createdAt: new Date().toISOString(),
    followUpSuggestions: (turnState.followUpSuggestions ?? replyResult.followUpSuggestions)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4),
  };

  return {
    assistantMessage,
    extractedContext: normalizeContext(turnState),
    readinessScore: turnState.readinessScore,
    generationReady: turnState.generationReady,
  };
}

export async function runIdeationChatDevelopedSummary(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: IdeationChatExtractedContextDto;
}): Promise<IdeationChatDevelopedSummaryDto> {
  const raw = await ideationChatStructuredOutput({
    schema: ideationChatDevelopedSummaryLlmSchema,
    step: 'ideation_developed_summary',
    schemaName: 'ideation_chat_developed_summary',
    system: IDEATION_CHAT_DEVELOPED_SUMMARY_SYSTEM,
    user: buildDevelopedSummaryUserMessage({
      conversation: params.conversation,
      extractedContext: params.extractedContext as unknown as Record<string, unknown>,
    }),
  });

  return {
    overview: raw.overview.trim(),
    points: raw.points.map((p) => p.trim()).filter(Boolean),
  };
}

export async function runIdeationChatDraft(params: {
  conversation: IdeationChatLlmConversationContext;
  extractedContext: IdeationChatExtractedContextDto;
  developedSummary: IdeationChatDevelopedSummaryDto;
}): Promise<{ postText: string; hookLine: string; ctaLine: string }> {
  const raw = await ideationChatStructuredOutput({
    schema: ideationChatDraftLlmSchema,
    step: 'ideation_draft',
    schemaName: 'ideation_chat_draft',
    system: IDEATION_CHAT_DRAFT_SYSTEM,
    user: buildDraftUserMessage({
      conversation: params.conversation,
      extractedContext: params.extractedContext as unknown as Record<string, unknown>,
      developedSummary: params.developedSummary,
    }),
  });

  // Never cut: the editor shows what is too long
  const postText = raw.post_text.trim();

  return {
    postText,
    hookLine: raw.hook_line.trim(),
    ctaLine: (raw.cta_line ?? '').trim(),
  };
}
