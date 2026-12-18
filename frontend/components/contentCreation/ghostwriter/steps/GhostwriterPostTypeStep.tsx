'use client';

import * as React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import { GHOSTWRITER_POST_TYPES } from '../ghostwriterConstants';
import type { GhostwriterPostTypeId } from '../types';

export type GhostwriterPostTypeStepProps = {
  selected: GhostwriterPostTypeId | null;
  onSelect: (id: GhostwriterPostTypeId) => void;
};

export function GhostwriterPostTypeStep({ selected, onSelect }: GhostwriterPostTypeStepProps) {
  const theme = useTheme();

  return (
    <Box>
      <Typography
        variant="h5"
        component="h2"
        sx={{ fontWeight: 600, letterSpacing: '-0.02em', mb: 1 }}
      >
        What kind of post are you creating?
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65, maxWidth: 520 }}>
        This helps the AI ask the right follow-up questions — one at a time, focused on your story.
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
          gap: 1.5,
        }}
      >
        {GHOSTWRITER_POST_TYPES.map((type) => {
          const isSelected = selected === type.id;
          return (
            <Box
              key={type.id}
              component="button"
              type="button"
              onClick={() => onSelect(type.id)}
              sx={{
                textAlign: 'left',
                cursor: 'pointer',
                border: '1px solid',
                borderColor: isSelected ? 'primary.main' : 'divider',
                borderRadius: 2,
                p: 2.25,
                bgcolor: isSelected
                  ? alpha(theme.palette.primary.main, 0.06)
                  : 'background.paper',
                backgroundImage: isSelected
                  ? `linear-gradient(145deg, ${alpha(theme.palette.primary.main, 0.08)} 0%, transparent 55%)`
                  : 'none',
                transition: 'border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease',
                '&:hover': {
                  borderColor: 'primary.main',
                  boxShadow: `0 6px 20px ${alpha(theme.palette.primary.main, 0.1)}`,
                  transform: 'translateY(-2px)',
                },
                '&:focus-visible': {
                  outline: `2px solid ${theme.palette.primary.main}`,
                  outlineOffset: 2,
                },
              }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.75 }}>
                {type.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55, fontSize: '0.875rem' }}>
                {type.description}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
