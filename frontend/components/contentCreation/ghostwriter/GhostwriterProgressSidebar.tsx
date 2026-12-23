'use client';

import * as React from 'react';
import { GHOSTWRITER_PROGRESS_STEPS } from './ghostwriterConstants';
import type { GhostwriterProgressStepId, GhostwriterSessionState } from './types';
import { CheckIcon } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export type StepStatus = 'pending' | 'active' | 'complete';

const STEP_INDICATOR_SIZE = 28;
const STEP_ROW_MIN_HEIGHT = 56;

export function resolveStepStatus(
  stepId: GhostwriterProgressStepId,
  state: GhostwriterSessionState,
): StepStatus {
  const { phase, postType, coreIdea, totalQuestionsAsked, summary } = state;

  const completePostType = !!postType;
  const completeCoreIdea = !!coreIdea.trim();
  const inQuestions = phase === 'questions';
  const pastQuestions = phase === 'summary' || phase === 'generating' || phase === 'complete';
  const inGenerate = phase === 'summary' || phase === 'generating' || phase === 'complete';

  switch (stepId) {
    case 'post_type':
      if (completePostType) return 'complete';
      if (phase === 'post_type') return 'active';
      return 'pending';
    case 'core_idea':
      if (completeCoreIdea) return 'complete';
      if (phase === 'core_idea') return 'active';
      return 'pending';
    case 'key_details':
      if (pastQuestions && totalQuestionsAsked > 0) return 'complete';
      if (inQuestions) return 'active';
      return 'pending';
    case 'tone_style':
      if (pastQuestions && summary) return 'complete';
      if (inQuestions && totalQuestionsAsked >= 4) return 'active';
      if (phase === 'summary') return 'complete';
      return 'pending';
    case 'generate':
      if (phase === 'complete') return 'complete';
      if (inGenerate) return 'active';
      return 'pending';
    default:
      return 'pending';
  }
}

function getStepSubtitle(
  stepId: GhostwriterProgressStepId,
  status: StepStatus,
  state: GhostwriterSessionState,
): string | undefined {
  if (status !== 'active') return undefined;

  switch (stepId) {
    case 'post_type':
      return 'Choose a format';
    case 'core_idea':
      return 'Share your topic';
    case 'key_details':
      return state.totalQuestionsAsked > 0
        ? `${state.totalQuestionsAsked} question${state.totalQuestionsAsked === 1 ? '' : 's'} answered`
        : 'AI follow-ups';
    case 'tone_style':
      return 'Refining voice & audience';
    case 'generate':
      if (state.phase === 'generating') return 'Writing your draft';
      if (state.phase === 'summary') return 'Review understanding';
      if (state.phase === 'complete') return 'Draft ready';
      return 'Almost there';
    default:
      return undefined;
  }
}

function computeProgressValue(statuses: StepStatus[]): number {
  let value = 0;
  const stepWeight = 100 / statuses.length;

  statuses.forEach((status) => {
    if (status === 'complete') value += stepWeight;
    else if (status === 'active') value += stepWeight * 0.45;
  });

  return Math.min(100, Math.round(value));
}

type StepIndicatorProps = {
  stepNumber: number;
  status: StepStatus;
};

function StepIndicator({ stepNumber, status }: StepIndicatorProps) {
  if (status === 'complete') {
    return (
      <div
        className="rounded-full shrink-0 flex items-center justify-center bg-primary text-primary-foreground shadow-sm"
        style={{ width: STEP_INDICATOR_SIZE, height: STEP_INDICATOR_SIZE }}
      >
        <CheckIcon className="size-4.5" />
      </div>
    );
  }

  if (status === 'active') {
    return (
      <div
        className="rounded-full shrink-0 flex items-center justify-center bg-card border-2 border-primary text-primary font-semibold text-sm shadow-sm"
        style={{ width: STEP_INDICATOR_SIZE, height: STEP_INDICATOR_SIZE }}
      >
        {stepNumber}
      </div>
    );
  }

  return (
    <div
      className="rounded-full shrink-0 flex items-center justify-center bg-muted/35 border text-muted-foreground/70 font-medium text-sm"
      style={{ width: STEP_INDICATOR_SIZE, height: STEP_INDICATOR_SIZE }}
    >
      {stepNumber}
    </div>
  );
}

export type GhostwriterProgressSidebarProps = {
  state: GhostwriterSessionState;
};

export function GhostwriterProgressSidebar({ state }: GhostwriterProgressSidebarProps) {
  const stepStatuses = GHOSTWRITER_PROGRESS_STEPS.map((step) => {
    const status = resolveStepStatus(step.id, state);
    return {
      ...step,
      status,
      subtitle: getStepSubtitle(step.id, status, state),
    };
  });

  const progressValue = computeProgressValue(stepStatuses.map((s) => s.status));
  const completedCount = stepStatuses.filter((s) => s.status === 'complete').length;

  return (
    <aside className="w-full pb-4 @3xl/page:pb-0">
      <div className="@3xl/page:mb-6">
        <h6 className="text-sm font-semibold text-foreground mb-1">Create your post</h6>
        <span className="text-xs text-muted-foreground block mb-3">
          {completedCount} of {GHOSTWRITER_PROGRESS_STEPS.length} steps complete
        </span>
        <Progress value={progressValue} />
      </div>

      {/* Narrow screens keep only the progress bar so the question stays in view. */}
      <ol className="m-0 hidden list-none flex-col gap-2 p-0 @3xl/page:flex">
        {stepStatuses.map((step, index) => {
          const isLast = index === stepStatuses.length - 1;
          const nextStatus = !isLast ? stepStatuses[index + 1]?.status : null;
          const connectorFilled =
            step.status === 'complete' || (step.status === 'active' && nextStatus !== 'pending');

          return (
            <li className="relative" style={{ minHeight: STEP_ROW_MIN_HEIGHT }} key={step.id}>
              {!isLast ? (
                <div
                  className="absolute w-0.5 rounded-lg bg-border/90 overflow-hidden z-0"
                  style={{
                    left: STEP_INDICATOR_SIZE / 2 - 1,
                    top: STEP_INDICATOR_SIZE,
                    height: `calc(100% - ${STEP_INDICATOR_SIZE}px + 0.5rem)`,
                  }}
                  aria-hidden
                >
                  <div
                    className={cn(
                      'w-full bg-primary rounded-lg',
                      connectorFilled ? 'h-full' : 'h-[0%]',
                      connectorFilled ? 'opacity-50' : 'opacity-0',
                    )}
                  />
                </div>
              ) : null}

              <div
                className="flex items-start gap-3.5 relative z-1"
                style={{ minHeight: STEP_ROW_MIN_HEIGHT }}
              >
                <StepIndicator stepNumber={index + 1} status={step.status} />

                <div className="pt-0.5 min-w-0 flex-1">
                  <p
                    className={cn(
                      'text-sm',
                      step.status === 'active' ? 'font-semibold' : 'font-medium',
                      step.status === 'pending' ? 'text-muted-foreground/70' : 'text-foreground',
                    )}
                  >
                    {step.label}
                  </p>
                  <span
                    className={cn(
                      'text-xs block mt-0.5 min-h-[1.25rem]',
                      step.status === 'active'
                        ? 'font-medium text-primary'
                        : 'text-muted-foreground',
                      !step.subtitle && 'invisible',
                    )}
                  >
                    {step.subtitle ?? '\u00A0'}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
