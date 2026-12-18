'use client';

import * as React from 'react';
import { Box, Stack, Typography, alpha, useTheme } from '@mui/material';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { GHOSTWRITER_GENERATION_STAGES } from '../ghostwriterConstants';

export type GhostwriterGeneratingStepProps = {
  active?: boolean;
};

export function GhostwriterGeneratingStep({ active = true }: GhostwriterGeneratingStepProps) {
  const theme = useTheme();
  const [stageIndex, setStageIndex] = React.useState(0);

  React.useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => {
      setStageIndex((i) => (i + 1) % GHOSTWRITER_GENERATION_STAGES.length);
    }, 1400);
    return () => window.clearInterval(interval);
  }, [active]);

  const stage = GHOSTWRITER_GENERATION_STAGES[stageIndex];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        py: { xs: 6, sm: 10 },
        px: 2,
      }}
    >
      <Loader size={40} />
      <Typography
        variant="h5"
        sx={{ mt: 3, mb: 1, fontWeight: 600, letterSpacing: '-0.02em' }}
      >
        Writing your post
      </Typography>
      <Box sx={{ mt: 0.5 }}>
        <Shimmer as="span" className="text-base font-medium">
          {stage}
        </Shimmer>
      </Box>
      <Stack spacing={0.75} sx={{ mt: 4, width: '100%', maxWidth: 320 }}>
        {GHOSTWRITER_GENERATION_STAGES.map((label, i) => (
          <Box
            key={label}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              opacity: i <= stageIndex ? 1 : 0.35,
              transition: 'opacity 0.3s ease',
            }}
          >
            <Box
              sx={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                bgcolor:
                  i <= stageIndex
                    ? 'primary.main'
                    : alpha(theme.palette.text.primary, 0.2),
              }}
            />
            <Typography variant="body2" color="text.secondary">
              {label.replace('…', '')}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
