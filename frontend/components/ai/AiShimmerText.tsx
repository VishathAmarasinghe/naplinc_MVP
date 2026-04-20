'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import { alpha, keyframes, useTheme } from '@mui/material/styles';

const sweep = keyframes`
  0% {
    background-position: 200% center;
  }
  100% {
    background-position: -200% center;
  }
`;

export type AiShimmerTextProps = {
  children: React.ReactNode;
  /** When false, renders as normal secondary text (no animation). */
  active?: boolean;
  /** Optional override; defaults to primary gradient from theme. */
  gradientStops?: [string, string, string];
  className?: string;
};

/**
 * Animated text gradient for streaming / loading copy; not an MUI component.
 */
export function AiShimmerText({
  children,
  active = true,
  gradientStops,
  className,
}: AiShimmerTextProps) {
  const theme = useTheme();

  if (!active) {
    return (
      <Box component="span" className={className} sx={{ color: 'text.secondary' }}>
        {children}
      </Box>
    );
  }

  const main = theme.palette.primary.main;
  const light = theme.palette.primary.light;
  const dark = theme.palette.primary.dark;
  const [a, b, c] = gradientStops ?? [alpha(light, 0.85), main, alpha(dark, 0.9)];

  return (
    <Box
      component="span"
      className={className}
      sx={{
        display: 'inline',
        backgroundImage: `linear-gradient(90deg, ${a} 0%, ${b} 42%, ${c} 50%, ${b} 58%, ${a} 100%)`,
        backgroundSize: '220% 100%',
        backgroundClip: 'text',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        color: 'transparent',
        animation: `${sweep} 2.2s ease-in-out infinite`,
      }}
    >
      {children}
    </Box>
  );
}
