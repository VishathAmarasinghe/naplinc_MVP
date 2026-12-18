'use client';

import * as React from 'react';
import { ideationChatService } from '@/services/ideationChatService';
import { consumeIdeationChatMessageStream } from '@/services/ideationChatStream';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import { sessionDtoToState } from '@/components/contentCreation/conversation/conversationSessionMapper';
import type { ConversationSessionState } from '@/components/contentCreation/conversation/types';

export function useEditorIdeationChat(params: {
  workspaceId: string | undefined;
  sessionId: string | undefined;
  runId: string | undefined;
  enabled: boolean;
}) {
  const [state, setState] = React.useState<ConversationSessionState | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isRegenerating, setIsRegenerating] = React.useState(false);
  const [conversationDirty, setConversationDirty] = React.useState(false);
  const streamAbortRef = React.useRef<AbortController | null>(null);

  const applyDto = React.useCallback((dto: Parameters<typeof sessionDtoToState>[0]) => {
    setState(sessionDtoToState(dto, { isAssistantTyping: false, isLoadingSummary: false }));
  }, []);

  React.useEffect(() => {
    if (!params.enabled || !params.workspaceId || !params.sessionId) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setConversationDirty(false);

    void ideationChatService
      .getSession(params.workspaceId, params.sessionId)
      .then((dto) => {
        if (!cancelled) applyDto(dto);
      })
      .catch((e: unknown) => {
        if (!cancelled) emitToast(APIService.getErrorMessage(e), 'error');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      setIsLoading(false);
    };
  }, [applyDto, params.enabled, params.sessionId, params.workspaceId]);

  React.useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const sendMessage = React.useCallback(
    async (text: string) => {
      if (!params.workspaceId || !params.sessionId || !state) return;

      const trimmed = text.trim();
      if (!trimmed) return;

      streamAbortRef.current?.abort();
      const abort = new AbortController();
      streamAbortRef.current = abort;

      const streamingId = `assistant-stream-${Date.now()}`;
      setConversationDirty(true);

      setState((s) => {
        if (!s) return s;
        return {
          ...s,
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
        };
      });

      try {
        await consumeIdeationChatMessageStream(
          params.workspaceId,
          params.sessionId,
          trimmed,
          (evt) => {
            if (evt.type === 'delta') {
              setState((s) => {
                if (!s) return s;
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === streamingId ? { ...m, content: m.content + evt.text } : m
                  ),
                };
              });
            } else if (evt.type === 'meta') {
              setState((s) => {
                if (!s) return s;
                return {
                  ...s,
                  extractedContext: evt.extractedContext,
                  readinessScore: evt.readinessScore,
                  generationReady: evt.generationReady,
                };
              });
            } else if (evt.type === 'done') {
              applyDto(evt.session);
            }
          },
          { signal: abort.signal }
        );
      } catch (e: unknown) {
        if (abort.signal.aborted) return;
        emitToast(APIService.getErrorMessage(e), 'error');
        setState((s) => {
          if (!s) return s;
          return {
            ...s,
            isAssistantTyping: false,
            messages: s.messages.filter((m) => m.id !== streamingId),
          };
        });
      } finally {
        if (streamAbortRef.current === abort) {
          streamAbortRef.current = null;
        }
      }
    },
    [applyDto, params.sessionId, params.workspaceId, state]
  );

  const regeneratePost = React.useCallback(async (): Promise<string | null> => {
    if (!params.workspaceId || !params.sessionId || !params.runId) return null;

    setIsRegenerating(true);
    try {
      const result = await ideationChatService.regenerateIntoRun(
        params.workspaceId,
        params.sessionId,
        params.runId
      );
      applyDto(result.session);
      setConversationDirty(false);
      emitToast('Post updated from conversation.', 'success');
      return result.postText;
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
      return null;
    } finally {
      setIsRegenerating(false);
    }
  }, [applyDto, params.runId, params.sessionId, params.workspaceId]);

  return {
    state,
    isLoading,
    isRegenerating,
    conversationDirty,
    sendMessage,
    regeneratePost,
  };
}
