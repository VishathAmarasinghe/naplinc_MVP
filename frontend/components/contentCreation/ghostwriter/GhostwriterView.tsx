'use client';

import * as React from 'react';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth/authSelectors';
import { OpenRunAsPost } from '@/components/posts/OpenRunAsPost';
import { MAX_GHOSTWRITER_QUESTIONS } from './ghostwriterConstants';
import { GhostwriterProgressSidebar } from './GhostwriterProgressSidebar';
import { GhostwriterAiPrompt } from './GhostwriterAiPrompt';
import { useGhostwriterSession } from './useGhostwriterSession';
import { GhostwriterPostTypeStep } from './steps/GhostwriterPostTypeStep';
import { GhostwriterCoreIdeaStep } from './steps/GhostwriterCoreIdeaStep';
import { GhostwriterQuestionStep } from './steps/GhostwriterQuestionStep';
import { GhostwriterSummaryStep } from './steps/GhostwriterSummaryStep';
import { GhostwriterGeneratingStep } from './steps/GhostwriterGeneratingStep';
import { ArrowRightIcon } from 'lucide-react';
import { PageTitle } from '@/components/layout/PageTitle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function GhostwriterView() {
  const { user } = useAppSelector(selectAuth);
  const workspaceId = user?.activeWorkspaceId as string | undefined;
  const [coreIdeaDraft, setCoreIdeaDraft] = React.useState('');
  const [isConfirmingPostType, setIsConfirmingPostType] = React.useState(false);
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
        return workspaceId && postGenerationRunId ? (
          <OpenRunAsPost workspaceId={workspaceId} runId={postGenerationRunId} />
        ) : null;

      default:
        return null;
    }
  };

  const showPostTypeFooter = state.phase === 'post_type' && state.postType;
  const showCoreIdeaFooter = state.phase === 'core_idea';

  return (
    <div className="w-full">
      <PageTitle
        className="mb-5 @3xl/page:mb-6"
        title="AI Ghostwriter"
        description="A guided interview — Our Nappy AI asks focused questions, one at a time, then analyses your answers and writes your LinkedIn post."
      />

      <div className="flex flex-col @3xl/page:flex-row gap-0 @3xl/page:gap-8 items-start rounded-xl @3xl/page:overflow-hidden @3xl/page:border @3xl/page:bg-card">
        <div className="w-full @3xl/page:w-68 @5xl/page:w-72 shrink-0 p-0 @3xl/page:p-6 @3xl/page:pt-6 pb-4 @3xl/page:border-r @3xl/page:pb-6">
          <GhostwriterProgressSidebar state={state} />
        </div>

        <div className={cn('w-full min-w-0 flex-1 pb-6 @3xl/page:p-8')}>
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
