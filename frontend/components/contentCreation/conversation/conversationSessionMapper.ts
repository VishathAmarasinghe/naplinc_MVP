import type { IdeationChatSessionApiDto } from '@/services/ideationChatService';
import type { ConversationSessionState } from './types';

function normalizeMessages(
  messages: IdeationChatSessionApiDto['messages']
): IdeationChatSessionApiDto['messages'] {
  return messages.map((m) => {
    const { isStreaming: _streaming, ...rest } = m;
    return rest;
  });
}

export function sessionDtoToState(
  dto: IdeationChatSessionApiDto,
  overrides?: Partial<Pick<ConversationSessionState, 'isAssistantTyping' | 'isLoadingSummary'>>
): ConversationSessionState {
  return {
    sessionId: dto.sessionId,
    phase: dto.phase,
    messages: normalizeMessages(dto.messages),
    extractedContext: dto.extractedContext,
    generationReady: dto.generationReady,
    readinessScore: dto.readinessScore,
    developedSummary: dto.developedSummary,
    generatedDraft: dto.generatedDraft,
    postGenerationRunId: dto.postGenerationRunId,
    isAssistantTyping: overrides?.isAssistantTyping ?? false,
    isLoadingSummary: overrides?.isLoadingSummary ?? false,
  };
}
