'use client';

import * as React from 'react';
import { Box, Button, Stack, Typography, alpha, useTheme } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import {
  FROM_SCRATCH_IMMERSIVE_PARAM,
  FROM_SCRATCH_IMMERSIVE_VALUE,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { postGenerationService } from '@/services/postGenerationService';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';
import { TextPostEditorPreviewView } from '@/components/contentCreation/TextPostEditorPreviewView';
import { previewFromSavedRun } from '@/components/contentCreation/postGenerationHistoryUtils';
import type { SavedRunPreviewState } from '@/components/contentCreation/postGenerationHistoryUtils';
import { MAX_GHOSTWRITER_QUESTIONS } from './ghostwriterConstants';
import { GhostwriterProgressSidebar } from './GhostwriterProgressSidebar';
import { GhostwriterAiPrompt } from './GhostwriterAiPrompt';
import { useGhostwriterSession } from './useGhostwriterSession';
import { GhostwriterPostTypeStep } from './steps/GhostwriterPostTypeStep';
import { GhostwriterCoreIdeaStep } from './steps/GhostwriterCoreIdeaStep';
import { GhostwriterQuestionStep } from './steps/GhostwriterQuestionStep';
import { GhostwriterSummaryStep } from './steps/GhostwriterSummaryStep';
import { GhostwriterGeneratingStep } from './steps/GhostwriterGeneratingStep';
import { GhostwriterCompleteStep } from './steps/GhostwriterCompleteStep';

export function GhostwriterView() {
  const theme = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { setHideChrome } = useLayoutChrome();
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;
  const [coreIdeaDraft, setCoreIdeaDraft] = React.useState('');
  const [isConfirmingPostType, setIsConfirmingPostType] = React.useState(false);
  const [previewState, setPreviewState] = React.useState<SavedRunPreviewState | null>(null);

  const isEditorOpen = Boolean(previewState);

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

  const {
    state,
    postGenerationRunId,
    selectPostType,
    confirmPostType,
    submitCoreIdea,
    submitAnswer,
    updateSummary,
    confirmSummaryAndGenerate,
    goBackToQuestions,
    regenerateSummary,
    resetSession,
  } = useGhostwriterSession(workspaceId);

  const handlePostTypeContinue = async () => {
    if (!state.postType) return;
    setIsConfirmingPostType(true);
    try {
      await confirmPostType();
    } finally {
      setIsConfirmingPostType(false);
    }
  };

  const handleOpenEditor = React.useCallback(async () => {
    if (!workspaceId || !postGenerationRunId) return;
    try {
      const run = await postGenerationService.getRun(workspaceId, postGenerationRunId);
      const preview = previewFromSavedRun(run);
      if (!preview) {
        emitToast('Could not open editor for this draft.', 'error');
        return;
      }
      setPreviewState(preview);
    } catch (e: unknown) {
      emitToast(APIService.getErrorMessage(e), 'error');
    }
  }, [postGenerationRunId, workspaceId]);

  const handleCoreIdeaContinue = async () => {
    await submitCoreIdea(coreIdeaDraft);
  };


  const renderMainContent = () => {
    switch (state.phase) {
      case 'post_type':
        return (
          <GhostwriterPostTypeStep
            selected={state.postType}
            onSelect={selectPostType}
          />
        );

      case 'core_idea':
        return (
          <GhostwriterCoreIdeaStep value={coreIdeaDraft} onChange={setCoreIdeaDraft} />
        );

      case 'questions':
        if (state.isLoadingQuestion) {
          return (
            <Box sx={{ py: 4 }}>
              <GhostwriterAiPrompt loading meta="Preparing next question">
                Thinking about what to ask next…
              </GhostwriterAiPrompt>
            </Box>
          );
        }
        if (state.currentQuestion) {
          return (
            <GhostwriterQuestionStep
              key={state.currentQuestion.id}
              question={state.currentQuestion}
              questionNumber={state.totalQuestionsAsked + 1}
              totalCap={MAX_GHOSTWRITER_QUESTIONS}
              onSubmit={(value) => submitAnswer(state.currentQuestion!, value)}
              disabled={state.isLoadingQuestion}
            />
          );
        }
        return null;

      case 'summary':
        return (
          <GhostwriterSummaryStep
            summary={state.summary}
            loading={state.isLoadingSummary}
            onEditSummary={updateSummary}
            onRegenerate={regenerateSummary}
            onContinue={confirmSummaryAndGenerate}
            onBack={goBackToQuestions}
          />
        );

      case 'generating':
        return <GhostwriterGeneratingStep />;

      case 'complete':
        return (
          <GhostwriterCompleteStep
            draft={state.generatedDraft ?? ''}
            onStartOver={() => {
              setCoreIdeaDraft('');
              setPreviewState(null);
              resetSession();
            }}
            onOpenEditor={
              workspaceId && postGenerationRunId ? handleOpenEditor : undefined
            }
          />
        );

      default:
        return null;
    }
  };

  const showPostTypeFooter = state.phase === 'post_type' && state.postType;
  const showCoreIdeaFooter = state.phase === 'core_idea';

  if (previewState && workspaceId) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          height: '100%',
          width: '100%',
          maxWidth: '100%',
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
          onBackToInputs={() => setPreviewState(null)}
        />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: 1100,
        mx: 'auto',
      }}
    >
      <Stack spacing={1} sx={{ mb: { xs: 2.5, md: 3 } }}>
        <Typography
          variant="h5"
          component="h1"
          sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}
        >
          AI Ghostwriter
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65, maxWidth: 560 }}>
          A guided interview — Our Nappy AI asks focused questions, one at a time, then analyses your answers and writes your
          LinkedIn post.
        </Typography>
      </Stack>

      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          gap: { xs: 0, md: 4 },
          alignItems: 'flex-start',
          borderRadius: 2,
          border: { md: `1px solid ${theme.palette.divider}` },
          bgcolor: { md: alpha(theme.palette.background.paper, 0.6) },
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            width: { xs: '100%', md: 272, lg: 288 },
            flexShrink: 0,
            p: { xs: 0, md: 3 },
            pt: { md: 3 },
            pb: { xs: 2, md: 3 },
            bgcolor: {
              md: alpha(theme.palette.primary.main, 0.02),
            },
            borderRight: { md: `1px solid ${theme.palette.divider}` },
          }}
        >
          <GhostwriterProgressSidebar state={state} />
        </Box>

        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            p: { xs: 0, md: 4 },
            pb: { xs: 3, md: 4 },
            width: '100%',
            maxWidth: { md: state.phase === 'summary' ? 720 : 640 },
          }}
        >
          {renderMainContent()}

          {showPostTypeFooter ? (
            <Box sx={{ mt: 3 }}>
              <Button
                variant="contained"
                size="large"
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={handlePostTypeContinue}
                disabled={isConfirmingPostType}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {isConfirmingPostType ? 'Starting…' : 'Continue'}
              </Button>
            </Box>
          ) : null}

          {showCoreIdeaFooter ? (
            <Box sx={{ mt: 3 }}>
              <Button
                variant="contained"
                size="large"
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={handleCoreIdeaContinue}
                disabled={!coreIdeaDraft.trim() || state.isLoadingQuestion}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Continue
              </Button>
            </Box>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}
