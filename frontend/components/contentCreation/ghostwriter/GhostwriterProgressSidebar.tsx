'use client';

import * as React from 'react';
import { Box, LinearProgress, Typography, alpha, useTheme } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { GHOSTWRITER_PROGRESS_STEPS } from './ghostwriterConstants';
import type { GhostwriterProgressStepId, GhostwriterSessionState } from './types';

export type StepStatus = 'pending' | 'active' | 'complete';

const STEP_INDICATOR_SIZE = 28;
const STEP_LIST_GAP = 1;
const STEP_ROW_MIN_HEIGHT = 56;

export function resolveStepStatus(
  stepId: GhostwriterProgressStepId,
  state: GhostwriterSessionState
): StepStatus {
  const { phase, postType, coreIdea, totalQuestionsAsked, summary } = state;

  const completePostType = !!postType;
  const completeCoreIdea = !!coreIdea.trim();
  const inQuestions = phase === 'questions';
  const pastQuestions =
    phase === 'summary' || phase === 'generating' || phase === 'complete';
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
  state: GhostwriterSessionState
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
  const theme = useTheme();

  if (status === 'complete') {
    return (
      <Box
        sx={{
          width: STEP_INDICATOR_SIZE,
          height: STEP_INDICATOR_SIZE,
          borderRadius: '50%',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          boxShadow: `0 0 0 4px ${alpha(theme.palette.primary.main, 0.15)}`,
        }}
      >
        <CheckRoundedIcon sx={{ fontSize: 17 }} />
      </Box>
    );
  }

  if (status === 'active') {
    return (
      <Box
        sx={{
          width: STEP_INDICATOR_SIZE,
          height: STEP_INDICATOR_SIZE,
          borderRadius: '50%',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.paper',
          border: `2px solid ${theme.palette.primary.main}`,
          color: 'primary.main',
          fontWeight: 700,
          fontSize: '0.8125rem',
          boxShadow: `0 0 0 4px ${alpha(theme.palette.primary.main, 0.12)}`,
        }}
      >
        {stepNumber}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: STEP_INDICATOR_SIZE,
        height: STEP_INDICATOR_SIZE,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: alpha(theme.palette.action.hover, 0.35),
        border: `1px solid ${theme.palette.divider}`,
        color: 'text.disabled',
        fontWeight: 600,
        fontSize: '0.8125rem',
      }}
    >
      {stepNumber}
    </Box>
  );
}

export type GhostwriterProgressSidebarProps = {
  state: GhostwriterSessionState;
};

export function GhostwriterProgressSidebar({ state }: GhostwriterProgressSidebarProps) {
  const theme = useTheme();
  const listGapPx = theme.spacing(STEP_LIST_GAP);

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
    <Box
      component="aside"
      sx={{
        width: { xs: '100%', md: 248, lg: 272 },
        flexShrink: 0,
        pr: { md: 3 },
        pb: { xs: 2, md: 0 },
      }}
    >
      <Box sx={{ mb: 3 }}>
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            letterSpacing: '-0.01em',
            color: 'text.primary',
            mb: 0.5,
          }}
        >
          Create your post
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          {completedCount} of {GHOSTWRITER_PROGRESS_STEPS.length} steps complete
        </Typography>
        <LinearProgress
          variant="determinate"
          value={progressValue}
          sx={{
            height: 6,
            borderRadius: 3,
            bgcolor: alpha(theme.palette.primary.main, 0.08),
            '& .MuiLinearProgress-bar': {
              borderRadius: 3,
              backgroundImage: `linear-gradient(90deg, ${theme.palette.primary.main}, ${theme.palette.primary.light})`,
            },
          }}
        />
      </Box>

      <Box
        component="ol"
        sx={{
          m: 0,
          p: 0,
          listStyle: 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: STEP_LIST_GAP,
        }}
      >
        {stepStatuses.map((step, index) => {
          const isLast = index === stepStatuses.length - 1;
          const nextStatus = !isLast ? stepStatuses[index + 1]?.status : null;
          const connectorFilled =
            step.status === 'complete' ||
            (step.status === 'active' && nextStatus !== 'pending');

          return (
            <Box
              component="li"
              key={step.id}
              sx={{
                position: 'relative',
                minHeight: STEP_ROW_MIN_HEIGHT,
              }}
            >
              {!isLast ? (
                <Box
                  aria-hidden
                  sx={{
                    position: 'absolute',
                    left: STEP_INDICATOR_SIZE / 2 - 1,
                    top: STEP_INDICATOR_SIZE,
                    height: `calc(100% - ${STEP_INDICATOR_SIZE}px + ${listGapPx})`,
                    width: 2,
                    borderRadius: 1,
                    bgcolor: alpha(theme.palette.divider, 0.9),
                    overflow: 'hidden',
                    zIndex: 0,
                  }}
                >
                  <Box
                    sx={{
                      width: '100%',
                      height: connectorFilled ? '100%' : '0%',
                      bgcolor: 'primary.main',
                      opacity: connectorFilled ? 0.5 : 0,
                      transition: 'height 0.35s ease',
                      borderRadius: 1,
                    }}
                  />
                </Box>
              ) : null}

              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 1.75,
                  minHeight: STEP_ROW_MIN_HEIGHT,
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <StepIndicator stepNumber={index + 1} status={step.status} />

                <Box sx={{ pt: 0.35, minWidth: 0, flex: 1 }}>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: step.status === 'active' ? 700 : step.status === 'complete' ? 600 : 500,
                      color:
                        step.status === 'pending'
                          ? 'text.disabled'
                          : 'text.primary',
                      lineHeight: 1.35,
                      letterSpacing: step.status === 'active' ? '-0.01em' : 0,
                    }}
                  >
                    {step.label}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      display: 'block',
                      mt: 0.35,
                      minHeight: '1.25rem',
                      color: step.subtitle
                        ? step.status === 'active'
                          ? 'primary.main'
                          : 'text.secondary'
                        : 'transparent',
                      fontWeight: step.status === 'active' ? 500 : 400,
                      lineHeight: 1.4,
                      visibility: step.subtitle ? 'visible' : 'hidden',
                    }}
                  >
                    {step.subtitle ?? '\u00A0'}
                  </Typography>
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
