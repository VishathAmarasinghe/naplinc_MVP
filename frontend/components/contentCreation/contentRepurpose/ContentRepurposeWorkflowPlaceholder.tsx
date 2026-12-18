'use client';

import * as React from 'react';
import { Box, Paper, Stack, Typography, alpha, useTheme } from '@mui/material';
import type { ContentRepurposeSourceConfig } from '../contentRepurposeRoutes';
import { ContentRepurposeSourceIcon } from './ContentRepurposeSourceCard';

export type ContentRepurposeWorkflowPlaceholderProps = {
  source: ContentRepurposeSourceConfig;
};

export function ContentRepurposeWorkflowPlaceholder({
  source,
}: ContentRepurposeWorkflowPlaceholderProps) {
  const theme = useTheme();

  return (
    <Box sx={{ maxWidth: 720, mx: 'auto' }}>
      <Paper variant="outlined" sx={{ borderRadius: 1.5, boxShadow: 'none', p: { xs: 2.5, sm: 3 } }}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
          <ContentRepurposeSourceIcon sourceId={source.id} size={48} />
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
            This workflow is coming soon.
          </Typography>
        </Stack>
        <Box
          sx={{
            py: 2,
            px: 2,
            borderRadius: 1,
            bgcolor: alpha(theme.palette.primary.main, 0.06),
            border: `1px dashed ${alpha(theme.palette.primary.main, 0.2)}`,
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
            This workflow is coming next: source input, AI extraction, transformation intent, and
            draft generation — then the LinkedIn editor preview.
          </Typography>
        </Box>
      </Paper>
    </Box>
  );
}
