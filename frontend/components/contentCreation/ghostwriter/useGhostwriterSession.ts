'use client';

import * as React from 'react';
import { ghostwriterService } from '@/services/ghostwriterService';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import { sessionDtoToState } from './ghostwriterSessionMapper';
import type {
  GhostwriterFlowPhase,
  GhostwriterPostTypeId,
  GhostwriterQuestion,
  GhostwriterSessionState,
  GhostwriterUnderstandingSummary,
} from './types';

function createInitialSession(): GhostwriterSessionState {
  return {
    sessionId: '',
    phase: 'post_type',
    postType: null,
    coreIdea: '',
    answers: [],
    currentQuestion: null,
    questionIndex: 0,
    totalQuestionsAsked: 0,
    summary: null,
    generatedDraft: null,
    isLoadingQuestion: false,
    isLoadingSummary: false,
  };
}

export function useGhostwriterSession(workspaceId: string | undefined) {
  const [state, setState] = React.useState<GhostwriterSessionState>(createInitialSession);
  const [postGenerationRunId, setPostGenerationRunId] = React.useState<string | null>(null);

  const applyDto = React.useCallback(
    (
      dto: Parameters<typeof sessionDtoToState>[0],
      overrides?: Parameters<typeof sessionDtoToState>[1]
    ) => {
      setState(sessionDtoToState(dto, overrides));
      if (dto.postGenerationRunId) {
        setPostGenerationRunId(dto.postGenerationRunId);
      }
    },
    []
  );

  const setPhase = React.useCallback((phase: GhostwriterFlowPhase) => {
    setState((s) => ({ ...s, phase }));
  }, []);

  const selectPostType = React.useCallback((postType: GhostwriterPostTypeId) => {
    setState((s) => ({
      ...s,
      postType,
    }));
  }, []);

  const confirmPostType = React.useCallback(async () => {
    if (!workspaceId || !state.postType) {
      emitToast('Select a workspace to start AI Ghostwriter.', 'warning');
      return;
    }

    try {
      const dto = await ghostwriterService.createSession(workspaceId, state.postType);
      applyDto(dto);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
    }
  }, [applyDto, state.postType, workspaceId]);

  const submitCoreIdea = React.useCallback(
    async (coreIdea: string) => {
      const trimmed = coreIdea.trim();
      if (!trimmed || !workspaceId || !state.sessionId) return;

      setState((s) => ({
        ...s,
        coreIdea: trimmed,
        phase: 'questions',
        isLoadingQuestion: true,
        currentQuestion: null,
      }));

      try {
        const dto = await ghostwriterService.submitCoreIdea(workspaceId, state.sessionId, trimmed);
        applyDto(dto);
      } catch (e: unknown) {
        setState((s) => ({ ...s, isLoadingQuestion: false }));
        emitToast(APIService.getErrorMessage(e), 'error');
      }
    },
    [applyDto, state.sessionId, workspaceId]
  );

  const submitAnswer = React.useCallback(
    async (question: GhostwriterQuestion, value: string | string[]) => {
      if (!workspaceId || !state.sessionId) return;

      const normalized =
        typeof value === 'string'
          ? value.trim()
          : value.map((v) => v.trim()).filter(Boolean);

      if (
        (typeof normalized === 'string' && !normalized) ||
        (Array.isArray(normalized) && normalized.length === 0)
      ) {
        return;
      }

      setState((s) => ({
        ...s,
        currentQuestion: null,
        isLoadingQuestion: true,
        isLoadingSummary: false,
      }));

      try {
        const dto = await ghostwriterService.submitAnswer(workspaceId, state.sessionId, {
          questionId: question.id,
          prompt: question.prompt,
          value: normalized,
        });

        if (dto.phase === 'summary') {
          applyDto(dto, { isLoadingSummary: false });
        } else {
          applyDto(dto);
        }
      } catch (e: unknown) {
        setState((s) => ({ ...s, isLoadingQuestion: false }));
        emitToast(APIService.getErrorMessage(e), 'error');
      }
    },
    [applyDto, state.sessionId, workspaceId]
  );

  const regenerateSummary = React.useCallback(async () => {
    if (!workspaceId || !state.sessionId) return;

    setState((s) => ({ ...s, isLoadingSummary: true }));
    try {
      const dto = await ghostwriterService.regenerateSummary(workspaceId, state.sessionId);
      applyDto(dto, { isLoadingSummary: false });
    } catch (e: unknown) {
      setState((s) => ({ ...s, isLoadingSummary: false }));
      emitToast(APIService.getErrorMessage(e), 'error');
    }
  }, [applyDto, state.sessionId, workspaceId]);

  const updateSummary = React.useCallback(
    async (summary: GhostwriterUnderstandingSummary) => {
      setState((s) => ({
        ...s,
        summary,
      }));

      if (!workspaceId || !state.sessionId) return;

      try {
        await ghostwriterService.updateSummary(workspaceId, state.sessionId, summary);
      } catch {
        /* local edit still allowed */
      }
    },
    [state.sessionId, workspaceId]
  );

  const confirmSummaryAndGenerate = React.useCallback(async () => {
    if (!workspaceId || !state.sessionId || !state.summary?.sections.length) return;

    setState((s) => ({ ...s, phase: 'generating' }));

    try {
      if (state.summary) {
        await ghostwriterService.updateSummary(workspaceId, state.sessionId, state.summary);
      }

      const result = await ghostwriterService.generateDraft(workspaceId, state.sessionId);
      applyDto(result.session);
      setPostGenerationRunId(result.runId);
    } catch (e: unknown) {
      setState((s) => ({ ...s, phase: 'summary' }));
      emitToast(APIService.getErrorMessage(e), 'error');
    }
  }, [applyDto, state.sessionId, state.summary, workspaceId]);

  const goBackToQuestions = React.useCallback(async () => {
    if (!workspaceId || !state.sessionId) return;

    setState((s) => ({
      ...s,
      phase: 'questions',
      summary: null,
      isLoadingQuestion: true,
      currentQuestion: null,
    }));

    try {
      const dto = await ghostwriterService.backToQuestions(workspaceId, state.sessionId);
      applyDto(dto);
    } catch (e: unknown) {
      setState((s) => ({ ...s, isLoadingQuestion: false }));
      emitToast(APIService.getErrorMessage(e), 'error');
    }
  }, [applyDto, state.sessionId, workspaceId]);

  const resetSession = React.useCallback(() => {
    setState(createInitialSession());
    setPostGenerationRunId(null);
  }, []);

  return {
    state,
    postGenerationRunId,
    selectPostType,
    confirmPostType,
    submitCoreIdea,
    submitAnswer,
    regenerateSummary,
    updateSummary,
    confirmSummaryAndGenerate,
    goBackToQuestions,
    resetSession,
    setPhase,
  };
}
