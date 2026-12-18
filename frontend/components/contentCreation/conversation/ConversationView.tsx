'use client';

import * as React from 'react';
import { Box, useMediaQuery, useTheme } from '@mui/material';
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

export function ConversationView() {
  const theme = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [contextCollapsed, setContextCollapsed] = React.useState(false);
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
    [sendMessage]
  );

  if (isEditorOpen && previewState && workspaceId) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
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
      </Box>
    );
  }

  if (state.phase === 'generating') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <ConversationHeader
          readinessScore={state.readinessScore}
          generationReady={state.generationReady}
        />
        <ConversationGeneratingView />
      </Box>
    );
  }

  if (state.phase === 'understanding') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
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
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <ConversationHeader
        readinessScore={state.readinessScore}
        generationReady={state.generationReady}
      />

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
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
        </Box>

        <ConversationContextPanel
          context={state.extractedContext}
          readinessScore={state.readinessScore}
          collapsed={contextCollapsed}
          onToggleCollapsed={() => setContextCollapsed((c) => !c)}
        />
      </Box>
    </Box>
  );
}
