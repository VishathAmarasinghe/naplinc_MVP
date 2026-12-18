'use client';

import * as React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import type { GhostwriterSelectOption } from './types';

export type AnswerCardItem = {
  id: string;
  label: string;
  description?: string;
};

function toCardItems(
  options?: GhostwriterSelectOption[],
  suggestions?: string[]
): AnswerCardItem[] {
  if (options?.length) {
    return options.map((o) => ({
      id: o.id,
      label: o.label,
      description: o.description,
    }));
  }
  if (suggestions?.length) {
    return suggestions.map((s, i) => ({
      id: `suggestion_${i}`,
      label: s,
    }));
  }
  return [];
}

export type GhostwriterAnswerCardsProps = {
  options?: GhostwriterSelectOption[];
  suggestions?: string[];
  selectedIds: string[];
  selectedLabels: string[];
  onToggle: (item: AnswerCardItem) => void;
  disabled?: boolean;
};

/**
 * Selectable answer cards for suggestions and structured choices.
 * Uses label matching for suggestion strings (ids are synthetic).
 */
export function GhostwriterAnswerCards({
  options,
  suggestions,
  selectedIds,
  selectedLabels,
  onToggle,
  disabled = false,
}: GhostwriterAnswerCardsProps) {
  const theme = useTheme();
  const items = toCardItems(options, suggestions);

  if (items.length === 0) return null;

  const isSelected = (item: AnswerCardItem) => {
    if (options?.length) {
      return selectedIds.includes(item.id);
    }
    return selectedLabels.includes(item.label);
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: items.length <= 2 ? 'repeat(2, 1fr)' : 'repeat(2, 1fr)',
        },
        gap: 1.5,
        width: '100%',
      }}
    >
      {items.map((item) => {
        const selected = isSelected(item);
        return (
          <Box
            key={item.id}
            component="button"
            type="button"
            disabled={disabled}
            onClick={() => onToggle(item)}
            sx={{
              position: 'relative',
              textAlign: 'left',
              cursor: disabled ? 'not-allowed' : 'pointer',
              border: '1px solid',
              borderColor: selected
                ? 'primary.main'
                : alpha(theme.palette.divider, 0.9),
              borderRadius: 2,
              p: 2,
              bgcolor: selected
                ? alpha(theme.palette.primary.main, 0.06)
                : 'background.paper',
              transition:
                'border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease',
              opacity: disabled ? 0.6 : 1,
              '&:hover': disabled
                ? {}
                : {
                    borderColor: selected ? 'primary.main' : alpha(theme.palette.primary.main, 0.35),
                    boxShadow: `0 4px 14px ${alpha(theme.palette.primary.main, 0.08)}`,
                    transform: 'translateY(-1px)',
                  },
              '&:focus-visible': {
                outline: `2px solid ${theme.palette.primary.main}`,
                outlineOffset: 2,
              },
            }}
          >
            {selected ? (
              <Box
                sx={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckRoundedIcon sx={{ fontSize: 14 }} />
              </Box>
            ) : null}
            <Typography
              variant="subtitle2"
              sx={{
                fontWeight: 600,
                pr: selected ? 3 : 0,
                lineHeight: 1.4,
                color: 'text.primary',
              }}
            >
              {item.label}
            </Typography>
            {item.description ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.75, lineHeight: 1.5, fontSize: '0.8125rem' }}
              >
                {item.description}
              </Typography>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
