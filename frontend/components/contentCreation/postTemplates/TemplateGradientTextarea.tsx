'use client';

import * as React from 'react';
import { Box, Paper, Typography, alpha, useTheme } from '@mui/material';

export type TemplateGradientTextareaProps = {
  sectionTitle: string;
  value: string;
  onChange: (value: string) => void;
  prompt: string;
  example?: string;
  ariaLabel: string;
  minHeight?: number;
  error?: boolean;
  helperText?: string;
};

export function TemplateGradientTextarea({
  sectionTitle,
  value,
  onChange,
  prompt,
  example,
  ariaLabel,
  minHeight = 200,
  error,
  helperText,
}: TemplateGradientTextareaProps) {
  const theme = useTheme();
  const showHint = !value.trim();

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, boxShadow: 'none' }}>
      <Typography
        variant="caption"
        component="p"
        sx={{
          mb: 1.5,
          fontWeight: 700,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          textAlign: 'left',
        }}
      >
        {sectionTitle}
      </Typography>

      <Box
        sx={{
          position: 'relative',
          borderRadius: 1,
          border: `1px solid ${error ? theme.palette.error.main : alpha(theme.palette.primary.main, 0.1)}`,
          background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${alpha(theme.palette.primary.light, 0.03)} 42%, ${theme.palette.background.paper} 100%)`,
          minHeight,
        }}
      >
        {showHint ? (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              px: 2.25,
              py: 2,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          >
            <Typography
              variant="body1"
              color="text.secondary"
              sx={{ lineHeight: 1.65, fontSize: '0.95rem', textAlign: 'left' }}
            >
              {prompt}
            </Typography>
            {example ? (
              <Typography
                variant="body2"
                sx={{
                  mt: 2.5,
                  lineHeight: 1.65,
                  color: alpha(theme.palette.text.secondary, 0.75),
                  fontSize: '0.9rem',
                  textAlign: 'left',
                  whiteSpace: 'pre-line',
                }}
              >
                <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                  Example:
                </Box>
                {'\n'}
                {example}
              </Typography>
            ) : null}
          </Box>
        ) : null}

        <Box
          component="textarea"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label={ariaLabel}
          placeholder={showHint ? undefined : prompt}
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'block',
            width: '100%',
            minHeight,
            p: 2.25,
            border: 'none',
            outline: 'none',
            resize: 'vertical',
            bgcolor: 'transparent',
            color: 'text.primary',
            fontFamily: theme.typography.fontFamily,
            fontSize: '0.95rem',
            lineHeight: 1.65,
          }}
        />
      </Box>
      {helperText ? (
        <Typography
          variant="caption"
          color={error ? 'error' : 'text.secondary'}
          sx={{ mt: 1, display: 'block', textAlign: 'left' }}
        >
          {helperText}
        </Typography>
      ) : null}
    </Paper>
  );
}
