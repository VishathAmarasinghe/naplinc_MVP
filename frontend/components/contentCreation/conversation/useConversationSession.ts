'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { ideationChatService } from '@/services/ideationChatService';
import { consumeIdeationChatMessageStream } from '@/services/ideationChatStream';
import { postGenerationService } from '@/services/postGenerationService';
import { APIService } from '@/services/api';
import { previewFromSavedRun } from '@/components/contentCreation/postGenerationHistoryUtils';
import type { SavedRunPreviewState } from '@/components/contentCreation/postGenerationHistoryUtils';
import { emitToast } from '@/utils/toastEvents';
import { sessionDtoToState } from './conversationSessionMapper';
import type { ConversationSessionState } from './types';

const INITIAL_CLIENT_STATE: Omit<ConversationSessionState, 'sessionId'> = {
  phase: 'chat',
  messages: [],
  extractedContext: {
    topic: null,
    audience: null,
    mainInsight: null,
    tone: null,
    hookIdeas: [],
  },
  generationReady: false,
  readinessScore: 0,
  isAssistantTyping: false,
  isLoadingSummary: false,
  developedSummary: null,
  generatedDraft: null,
  postGenerationRunId: null,
};

export function useConversationSession(workspaceId: string | undefined) {
  const searchParams = useSearchParams();
  const linkedSessionId = searchParams.get('sessionId')?.trim() || '';

  const [state, setState] = React.useState<ConversationSessionState>({
    sessionId: '',
    ...INITIAL_CLIENT_STATE,
  });
  const [previewState, setPreviewState] = React.useState<SavedRunPreviewState | null>(null);
  const [isBootstrapping, setIsBootstrapping] = React.useState(false);
  const sessionIdRef = React.useRef(state.sessionId);
  sessionIdRef.current = state.sessionId;
  const streamAbortRef = React.useRef<AbortController | null>(null);

  const applyDto = React.useCallback(
    (
      dto: Parameters<typeof sessionDtoToState>[0],
      overrides?: Parameters<typeof sessionDtoToState>[1]
    ) => {
      setState(sessionDtoToState(dto, overrides));
    },
    []
  );

  /** Opening full-screen chat (?sessionId=) must exit the immersive editor on the same route. */
  React.useEffect(() => {
    if (!linkedSessionId) return;
    setPreviewState(null);
    setState((s) => (s.phase === 'complete' ? { ...s, phase: 'chat' } : s));
  }, [linkedSessionId]);

  React.useEffect(() => {
    if (!workspaceId) {
      setIsBootstrapping(false);
      return;
    }

    let cancelled = false;
    setIsBootstrapping(true);

    const load = linkedSessionId
      ? ideationChatService.getSession(workspaceId, linkedSessionId)
      : ideationChatService.createSession(workspaceId);

    void load
      .then((dto) => {
        if (!cancelled) applyDto(dto);
      })
      .catch((e: unknown) => {
        if (!cancelled) emitToast(APIService.getErrorMessage(e), 'error');
      })
      .finally(() => {
        if (!cancelled) setIsBootstrapping(false);
      });

    return () => {
      cancelled = true;
      setIsBootstrapping(false);
    };
  }, [applyDto, linkedSessionId, workspaceId]);

  React.useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const sendMessage = React.useCallback(
    async (text: string) => {
      const sessionId = sessionIdRef.current;
      if (!workspaceId || !sessionId) {
        emitToast('Select a workspace to chat.', 'warning');
        return;
      }

      const trimmed = text.trim();
      if (!trimmed) return;

      streamAbortRef.current?.abort();
      const abort = new AbortController();
      streamAbortRef.current = abort;

      const streamingId = `assistant-stream-${Date.now()}`;

      setState((s) => ({
        ...s,
        phase: 'chat',
        isAssistantTyping: true,
        messages: [
          ...s.messages,
          {
            id: `user-${Date.now()}`,
            role: 'user',
            content: trimmed,
            createdAt: new Date().toISOString(),
          },
          {
            id: streamingId,
            role: 'assistant',
            content: '',
            createdAt: new Date().toISOString(),
            isStreaming: true,
          },
        ],
      }));

      try {
        await consumeIdeationChatMessageStream(
          workspaceId,
          sessionId,
          trimmed,
          (evt) => {
            if (evt.type === 'delta') {
              setState((s) => ({
                ...s,
                messages: s.messages.map((m) =>
                  m.id === streamingId ? { ...m, content: m.content + evt.text } : m
                ),
              }));
            } else if (evt.type === 'meta') {
              setState((s) => ({
                ...s,
                extractedContext: evt.extractedContext,
                readinessScore: evt.readinessScore,
                generationReady: evt.generationReady,
              }));
            } else if (evt.type === 'done') {
              applyDto(evt.session, { isAssistantTyping: false });
            }
          },
          { signal: abort.signal }
        );
      } catch (e: unknown) {
        if (abort.signal.aborted) return;
        emitToast(APIService.getErrorMessage(e), 'error');
        setState((s) => ({
          ...s,
          isAssistantTyping: false,
          messages: s.messages.filter((m) => m.id !== streamingId),
        }));
      } finally {
        setState((s) => ({ ...s, isAssistantTyping: false }));
        if (streamAbortRef.current === abort) {
          streamAbortRef.current = null;
        }
      }
    },
    [applyDto, workspaceId]
  );

  const openUnderstanding = React.useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!workspaceId || !sessionId) return;

    setState((s) => ({
      ...s,
      phase: 'understanding',
      isLoadingSummary: true,
    }));

    try {
      const dto = await ideationChatService.prepareSummary(workspaceId, sessionId);
      applyDto(dto, { isLoadingSummary: false });
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
      setState((s) => ({ ...s, phase: 'chat', isLoadingSummary: false }));
    }
  }, [applyDto, workspaceId]);

  const continueChatting = React.useCallback(() => {
    setState((s) => ({ ...s, phase: 'chat' }));
  }, []);

  const confirmAndGenerate = React.useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!workspaceId || !sessionId) return;

    setState((s) => ({ ...s, phase: 'generating' }));

    try {
      const result = await ideationChatService.generateDraft(workspaceId, sessionId);
      applyDto(result.session);

      const run = await postGenerationService.getRun(workspaceId, result.runId);
      const preview = previewFromSavedRun(run);
      if (!preview) {
        emitToast('Could not open editor for this draft.', 'error');
        setState((s) => ({ ...s, phase: 'understanding' }));
        return;
      }

      setPreviewState(preview);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
      setState((s) => ({ ...s, phase: 'understanding' }));
    }
  }, [applyDto, workspaceId]);

  const resetSession = React.useCallback(async () => {
    streamAbortRef.current?.abort();
    setPreviewState(null);
    if (!workspaceId) {
      setState({ sessionId: '', ...INITIAL_CLIENT_STATE });
      return;
    }

    setIsBootstrapping(true);
    try {
      const dto = await ideationChatService.createSession(workspaceId);
      applyDto(dto);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
    } finally {
      setIsBootstrapping(false);
    }
  }, [applyDto, workspaceId]);

  const closeEditor = React.useCallback(() => {
    setPreviewState(null);
    setState((s) => ({ ...s, phase: 'chat' }));
  }, []);

  return {
    state,
    previewState,
    isBootstrapping,
    sendMessage,
    openUnderstanding,
    continueChatting,
    confirmAndGenerate,
    resetSession,
    closeEditor,
  };
}
