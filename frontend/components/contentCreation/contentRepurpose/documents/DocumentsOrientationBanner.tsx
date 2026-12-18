'use client';

import * as React from 'react';
import { Box, IconButton, Paper, Stack, Typography, alpha, useTheme } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';

const STEPS = [
  { n: 1, label: 'Review what AI found in your documents' },
  { n: 2, label: 'Chat or add notes — send items to your post brief' },
  { n: 3, label: 'Continue to generate your LinkedIn post' },
];

export type DocumentsOrientationBannerProps = {
  onDismiss: () => void;
};

export function DocumentsOrientationBanner({ onDismiss }: DocumentsOrientationBannerProps) {
  const theme = useTheme();

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 3,
        borderRadius: 1.5,
        position: 'relative',
        bgcolor: alpha(theme.palette.primary.main, 0.04),
        borderColor: alpha(theme.palette.primary.main, 0.2),
      }}
    >
      <IconButton
        size="small"
        aria-label="Dismiss guide"
        onClick={onDismiss}
        sx={{ position: 'absolute', top: 8, right: 8 }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>

      <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ pr: 4 }}>
        <AutoAwesomeOutlinedIcon sx={{ color: 'primary.main', mt: 0.25 }} />
        <Box>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>
            Document intelligence ready
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, mb: 1.5 }}>
            We analyzed your files and found themes, insights, and angles. Explore on the left, then
            add what matters into your <strong>post brief</strong> on the right. When you are ready,
            generate your LinkedIn post.
          </Typography>
          <Stack spacing={0.75}>
            {STEPS.map((step) => (
              <Typography key={step.n} variant="caption" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                <Box component="span" sx={{ fontWeight: 700, color: 'primary.main', mr: 1 }}>
                  {step.n}.
                </Box>
                {step.label}
              </Typography>
            ))}
          </Stack>
        </Box>
      </Stack>
    </Paper>
  );
}
