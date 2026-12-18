'use client';

import * as React from 'react';
import { Paper, Stack, Typography, alpha, useTheme } from '@mui/material';
import type { PostBrief } from '../documents/documentsTypes';
import { briefItemCount } from '../documents/postBriefHelpers';

export type RepurposeGenerateBriefSummaryProps = {
  brief: PostBrief;
};

export function RepurposeGenerateBriefSummary({ brief }: RepurposeGenerateBriefSummaryProps) {
  const theme = useTheme();
  const count = briefItemCount(brief);

  if (count === 0 && !brief.direction) {
    return null;
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: 1.5,
        bgcolor: alpha(theme.palette.primary.main, 0.04),
        borderColor: alpha(theme.palette.primary.main, 0.15),
      }}
    >
      <Typography
        variant="caption"
        fontWeight={700}
        sx={{ letterSpacing: '0.06em', textTransform: 'uppercase', mb: 1, display: 'block' }}
      >
        From your post brief ({count} item{count === 1 ? '' : 's'})
      </Typography>
      {brief.direction ? (
        <Typography variant="body2" sx={{ mb: 1, fontWeight: 600 }}>
          Direction: {brief.direction}
        </Typography>
      ) : null}
      {brief.items.length > 0 ? (
        <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.25 }}>
          {brief.items.map((item) => (
            <Typography
              key={item.id}
              component="li"
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.5 }}
            >
              {item.text}
            </Typography>
          ))}
        </Stack>
      ) : null}
    </Paper>
  );
}
