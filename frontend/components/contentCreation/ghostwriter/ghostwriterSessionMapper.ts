import type { GhostwriterSessionApiDto } from '@/services/ghostwriterService';
import type { GhostwriterSessionState } from './types';

export function sessionDtoToState(
  dto: GhostwriterSessionApiDto,
  overrides?: Partial<Pick<GhostwriterSessionState, 'isLoadingQuestion' | 'isLoadingSummary'>>
): GhostwriterSessionState {
  return {
    sessionId: dto.sessionId,
    phase: dto.phase,
    postType: dto.postType,
    coreIdea: dto.coreIdea,
    answers: dto.answers,
    currentQuestion: dto.currentQuestion,
    questionIndex: dto.questionIndex,
    totalQuestionsAsked: dto.totalQuestionsAsked,
    summary: dto.summary,
    generatedDraft: dto.generatedDraft,
    isLoadingQuestion: overrides?.isLoadingQuestion ?? false,
    isLoadingSummary: overrides?.isLoadingSummary ?? false,
  };
}
