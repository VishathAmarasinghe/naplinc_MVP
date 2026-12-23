'use client';

import * as React from 'react';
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
import { ArrowRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function GhostwriterView() {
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
        return <GhostwriterPostTypeStep selected={state.postType} onSelect={selectPostType} />;

      case 'core_idea':
        return <GhostwriterCoreIdeaStep value={coreIdeaDraft} onChange={setCoreIdeaDraft} />;

      case 'questions':
        if (state.isLoadingQuestion) {
          return (
            <div className="py-8">
              <GhostwriterAiPrompt loading meta="Preparing next question">
                Thinking about what to ask next…
              </GhostwriterAiPrompt>
            </div>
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
            onOpenEditor={workspaceId && postGenerationRunId ? handleOpenEditor : undefined}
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
      <div className="flex-1 min-h-0 min-w-0 h-full w-full max-w-full flex flex-col overflow-hidden">
        <TextPostEditorPreviewView
          key={previewState.runId}
          workspaceId={workspaceId}
          runId={previewState.runId}
          initialPostText={previewState.initialPostText}
          validation={previewState.validation}
          initialQualityReview={previewState.initialQualityReview ?? null}
          onBackToInputs={() => setPreviewState(null)}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-275 mx-auto">
      <div className="flex flex-col gap-2 mb-5 md:mb-6">
        <h1 className="text-xl tracking-tight font-medium">AI Ghostwriter</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-140">
          A guided interview — Our Nappy AI asks focused questions, one at a time, then analyses
          your answers and writes your LinkedIn post.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-0 md:gap-8 items-start overflow-hidden rounded-xl md:border md:bg-card">
        <div className="w-full md:w-68 lg:w-72 shrink-0 p-0 md:p-6 md:pt-6 pb-4 md:border-r md:pb-6">
          <GhostwriterProgressSidebar state={state} />
        </div>

        <div
          className={cn(
            'w-full min-w-0 flex-1 pb-6 md:p-8',
            state.phase === 'summary' ? 'md:max-w-180' : 'md:max-w-160',
          )}
        >
          {renderMainContent()}

          {showPostTypeFooter ? (
            <div className="mt-6">
              <Button size="lg" onClick={handlePostTypeContinue} disabled={isConfirmingPostType}>
                {isConfirmingPostType ? 'Starting…' : 'Continue'}{' '}
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
          ) : null}

          {showCoreIdeaFooter ? (
            <div className="mt-6">
              <Button
                size="lg"
                onClick={handleCoreIdeaContinue}
                disabled={!coreIdeaDraft.trim() || state.isLoadingQuestion}
              >
                Continue <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
