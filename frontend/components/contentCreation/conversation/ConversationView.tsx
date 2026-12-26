'use client';

import * as React from 'react';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { OpenRunAsPost } from '@/components/posts/OpenRunAsPost';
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
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;
  const isMobile = useIsMobile();
  const [contextCollapsedChoice, setContextCollapsed] = React.useState<boolean | null>(null);
  // On phones the panel would squeeze out the chat, so it starts closed there.
  const contextCollapsed = contextCollapsedChoice ?? isMobile;
  const [inputKey, setInputKey] = React.useState(0);

  const {
    state,
    finishedRunId,
    sendMessage,
    openUnderstanding,
    continueChatting,
    confirmAndGenerate,
    isBootstrapping,
  } = useConversationSession(workspaceId);

  const handleSend = React.useCallback(
    (text: string) => {
      void sendMessage(text);
      setInputKey((k) => k + 1);
    },
    [sendMessage],
  );

  if (finishedRunId && workspaceId) {
    return <OpenRunAsPost workspaceId={workspaceId} runId={finishedRunId} />;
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
