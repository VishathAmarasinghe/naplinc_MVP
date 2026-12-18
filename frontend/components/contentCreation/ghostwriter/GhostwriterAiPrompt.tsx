'use client';

import * as React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';

export type GhostwriterAiPromptProps = {
  children: React.ReactNode;
  /** e.g. "Question 2 of 5" */
  meta?: string;
  loading?: boolean;
};

/** AI interviewer prompt — not a chat thread; single focused question block. */
export function GhostwriterAiPrompt({ children, meta, loading }: GhostwriterAiPromptProps) {
  const theme = useTheme();

  return (
    <Box sx={{ width: '100%', mb: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.5 }}>
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1.25,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: 'primary.main',
            flexShrink: 0,
          }}
        >
          {loading ? (
            <Loader size={22} />
          ) : (
            <AutoAwesomeOutlinedIcon sx={{ fontSize: 20 }} />
          )}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              fontWeight: 600,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'text.secondary',
            }}
          >
            AI Ghostwriter
          </Typography>
          {meta ? (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              {meta}
            </Typography>
          ) : null}
        </Box>
      </Box>
      {loading && typeof children === 'string' ? (
        <Shimmer
          as="p"
          className="text-lg font-semibold leading-snug tracking-tight sm:text-xl"
        >
          {children}
        </Shimmer>
      ) : (
        <Typography
          variant="h6"
          component="p"
          sx={{
            fontWeight: 600,
            letterSpacing: '-0.02em',
            lineHeight: 1.45,
            color: 'text.primary',
            fontSize: { xs: '1.125rem', sm: '1.25rem' },
          }}
        >
          {children}
        </Typography>
      )}
    </Box>
  );
}
