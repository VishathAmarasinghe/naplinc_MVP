'use client';

import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import AutorenewRoundedIcon from '@mui/icons-material/AutorenewRounded';
import { CircularProgress, Stack, Typography } from '@mui/material';

interface PlanGenerationLoadingStateProps {
  activeStepIndex: number;
}

const LOADING_STEPS = ['Understanding your topic', 'Structuring content ideas', 'Generating post titles'];

export function PlanGenerationLoadingState({ activeStepIndex }: PlanGenerationLoadingStateProps) {
  return (
    <Stack spacing={2.5} sx={{ py: 1 }}>
      <Stack spacing={0.5}>
        <Typography variant="h6" fontWeight={600}>
          Creating your content plan...
        </Typography>
        <Typography variant="body2" color="text.secondary">
          This usually takes a few seconds. Please keep this window open.
        </Typography>
      </Stack>

      <Stack spacing={1.5}>
        {LOADING_STEPS.map((label, index) => {
          const isDone = index < activeStepIndex;
          const isActive = index === activeStepIndex;

          return (
            <Stack key={label} direction="row" spacing={1.25} alignItems="center">
              {isDone ? (
                <CheckCircleRoundedIcon color="success" fontSize="small" />
              ) : isActive ? (
                <CircularProgress size={18} />
              ) : (
                <AutorenewRoundedIcon color="disabled" fontSize="small" />
              )}
              <Typography variant="body2" color={isDone || isActive ? 'text.primary' : 'text.secondary'}>
                {label}
              </Typography>
            </Stack>
          );
        })}
      </Stack>
    </Stack>
  );
}
