'use client';

import * as React from 'react';
import { Box, Button, Paper, Stack, Typography, alpha, useTheme } from '@mui/material';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
export type GhostwriterCompleteStepProps = {
  draft: string;
  onStartOver: () => void;
  onOpenEditor?: () => void;
};

export function GhostwriterCompleteStep({
  draft,
  onStartOver,
  onOpenEditor,
}: GhostwriterCompleteStepProps) {
  const theme = useTheme();

  return (
    <Box>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
        <CheckCircleOutlineRoundedIcon color="primary" sx={{ fontSize: 32 }} />
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}>
          Your draft is ready
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65 }}>
        Continue in the editor to refine formatting, preview on LinkedIn, and publish.
      </Typography>

      <Paper
        variant="outlined"
        sx={{
          p: 2.5,
          borderRadius: 2,
          mb: 3,
          maxHeight: 360,
          overflow: 'auto',
          borderColor: alpha(theme.palette.primary.main, 0.12),
          bgcolor: alpha(theme.palette.background.default, 0.5),
        }}
      >
        <Typography
          component="pre"
          variant="body2"
          sx={{
            whiteSpace: 'pre-wrap',
            fontFamily: theme.typography.fontFamily,
            lineHeight: 1.65,
            m: 0,
          }}
        >
          {draft}
        </Typography>
      </Paper>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Button
          variant="contained"
          size="large"
          endIcon={<OpenInNewRoundedIcon />}
          onClick={onOpenEditor}
          disabled={!onOpenEditor}
          sx={{ textTransform: 'none', fontWeight: 600 }}
        >
          Open in editor
        </Button>
        <Button
          variant="outlined"
          startIcon={<ReplayRoundedIcon />}
          onClick={onStartOver}
          sx={{ textTransform: 'none' }}
        >
          Start over
        </Button>
      </Stack>
    </Box>
  );
}
