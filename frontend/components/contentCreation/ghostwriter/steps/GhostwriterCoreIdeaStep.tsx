'use client';

import * as React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import {
  GHOSTWRITER_CORE_IDEA_HINT,
  GHOSTWRITER_CORE_IDEA_PROMPT,
} from '../ghostwriterConstants';

export type GhostwriterCoreIdeaStepProps = {
  value: string;
  onChange: (value: string) => void;
};

export function GhostwriterCoreIdeaStep({ value, onChange }: GhostwriterCoreIdeaStepProps) {
  const theme = useTheme();
  const showHint = !value.trim();

  return (
    <Box>
      <Typography
        variant="h5"
        component="h2"
        sx={{ fontWeight: 600, letterSpacing: '-0.02em', mb: 1 }}
      >
        {GHOSTWRITER_CORE_IDEA_PROMPT}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65, maxWidth: 520 }}>
        {GHOSTWRITER_CORE_IDEA_HINT}
      </Typography>

      <Box
        sx={{
          position: 'relative',
          borderRadius: 2,
          border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
          background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.05)} 0%, ${theme.palette.background.paper} 100%)`,
          minHeight: 200,
        }}
      >
        {showHint ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              position: 'absolute',
              top: 20,
              left: 20,
              right: 20,
              pointerEvents: 'none',
              lineHeight: 1.65,
            }}
          >
            e.g. How our team learned to ship faster by cutting scope…
          </Typography>
        ) : null}
        <Box
          component="textarea"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label="Core idea"
          sx={{
            display: 'block',
            width: '100%',
            minHeight: 200,
            p: 2.5,
            border: 'none',
            outline: 'none',
            resize: 'vertical',
            bgcolor: 'transparent',
            color: 'text.primary',
            fontFamily: theme.typography.fontFamily,
            fontSize: '1rem',
            lineHeight: 1.65,
            position: 'relative',
            zIndex: 1,
          }}
        />
      </Box>
    </Box>
  );
}
