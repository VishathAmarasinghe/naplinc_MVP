'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import { TextPostEditorPreviewView } from '@/components/contentCreation/TextPostEditorPreviewView';
import { ConversationChatArea } from './ConversationChatArea';
import { ConversationContextPanel } from './ConversationContextPanel';
import { ConversationGeneratingView } from './ConversationGeneratingView';
import { ConversationHeader } from './ConversationHeader';
import { ConversationInputBar } from './ConversationInputBar';
import { ConversationReadyBar } from './ConversationReadyBar';
import { ConversationSummaryLoadingView } from './ConversationSummaryLoadingView';
import { ConversationUnderstandingPanel } from './ConversationUnderstandingPanel';
import { useConversationSession } from './useConversationSession';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export function ConversationView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;
  const isMobile = useIsMobile();
  const [contextCollapsedChoice, setContextCollapsed] = React.useState<boolean | null>(null);
  // On phones the panel would squeeze out the chat, so it starts closed there.
  const contextCollapsed = contextCollapsedChoice ?? isMobile;
  const [inputKey, setInputKey] = React.useState(0);

  const {
    state,
    previewState,
    sendMessage,
    openUnderstanding,
    continueChatting,
    confirmAndGenerate,
    resetSession,
    closeEditor,
    isBootstrapping,
  } = useConversationSession(workspaceId);

  const isEditorOpen = Boolean(previewState && workspaceId);

  React.useLayoutEffect(() => {
    setHideChrome(isEditorOpen);
  }, [isEditorOpen, setHideChrome]);

  React.useLayoutEffect(() => {
    const urlSaysImmersive = isFromScratchImmersiveSearchParams(searchParams);
    if (isEditorOpen === urlSaysImmersive) return;

    const next = new URLSearchParams(searchParams.toString());
    if (isEditorOpen) {
      next.set(FROM_SCRATCH_IMMERSIVE_PARAM, FROM_SCRATCH_IMMERSIVE_VALUE);
      next.delete('view');
    } else {
      next.delete(FROM_SCRATCH_IMMERSIVE_PARAM);
      next.delete('view');
    }
    const q = next.toString();
    const href = q ? `${pathname}?${q}` : pathname;
    router.replace(href, { scroll: false });
  }, [isEditorOpen, pathname, router, searchParams]);

  React.useEffect(() => {
    return () => setHideChrome(false);
  }, [setHideChrome]);

  const handleSend = React.useCallback(
    (text: string) => {
      void sendMessage(text);
      setInputKey((k) => k + 1);
    },
    [sendMessage],
  );

  if (isEditorOpen && previewState && workspaceId) {
    return (
      <div className="flex-1 min-h-0 min-w-0 h-full w-full flex flex-col overflow-hidden">
        <TextPostEditorPreviewView
          key={previewState.runId}
          workspaceId={workspaceId}
          runId={previewState.runId}
          initialPostText={previewState.initialPostText}
          validation={previewState.validation}
          initialQualityReview={previewState.initialQualityReview ?? null}
          onBackToInputs={() => {
            closeEditor();
            resetSession();
          }}
        />
      </div>
    );
  }

  if (state.phase === 'generating') {
    return (
      <div className="flex flex-col h-full min-h-0">
        <ConversationHeader
          readinessScore={state.readinessScore}
          generationReady={state.generationReady}
        />
        <ConversationGeneratingView />
      </div>
    );
  }

  if (state.phase === 'understanding') {
    return (
      <div className="flex flex-col h-full min-h-0">
        <ConversationHeader
          readinessScore={state.readinessScore}
          generationReady={state.generationReady}
        />
        {state.isLoadingSummary || !state.developedSummary ? (
          <ConversationSummaryLoadingView />
        ) : (
          <ConversationUnderstandingPanel
            summary={state.developedSummary}
            onContinueChatting={continueChatting}
            onGeneratePost={() => void confirmAndGenerate()}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <ConversationHeader
        readinessScore={state.readinessScore}
        generationReady={state.generationReady}
      />

      <div
        className={cn('flex-1 min-h-0 flex overflow-hidden', isMobile ? 'flex-col' : 'flex-row')}
      >
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <ConversationChatArea
            messages={state.messages}
            isAssistantTyping={state.isAssistantTyping}
            isSessionLoading={isBootstrapping}
            onSendSuggestion={handleSend}
          />
          <ConversationReadyBar
            generationReady={state.generationReady}
            readinessScore={state.readinessScore}
            disabled={state.isAssistantTyping || isBootstrapping || !state.sessionId}
            onGenerateDraft={() => void openUnderstanding()}
          />
          <ConversationInputBar
            key={inputKey}
            disabled={state.isAssistantTyping || isBootstrapping || !state.sessionId}
            onSend={handleSend}
          />
        </div>

        <ConversationContextPanel
          context={state.extractedContext}
          readinessScore={state.readinessScore}
          collapsed={contextCollapsed}
          onToggleCollapsed={() => setContextCollapsed(!contextCollapsed)}
        />
      </div>
    </div>
  );
}
