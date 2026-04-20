'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import { keyframes } from '@mui/material/styles';

const barPulse = keyframes`
  0%, 100% {
    opacity: 0.12;
  }
  50% {
    opacity: 1;
  }
`;

export type AiRadialLoaderProps = {
  /** Outer box size in pixels (default 32). */
  size?: number;
  /** MUI palette key or CSS color; defaults to primary.main. */
  color?: 'primary' | 'secondary' | string;
};

/**
 * Twelve-bar radial “processing” indicator (chat-style), not from MUI.
 * Uses theme primary by default.
 */
export function AiRadialLoader({ size = 32, color = 'primary' }: AiRadialLoaderProps) {
  const cx = size / 2;
  const cy = size / 2;
  const barW = Math.max(3, Math.round(size * 0.125));
  const barH = Math.round(size * 0.28);
  const barX = cx - barW / 2;
  const barY = Math.round(size * 0.08);
  const rx = Math.max(1, barW * 0.35);
  const cycle = 1.08;

  const colorSx =
    color === 'primary' || color === 'secondary'
      ? { color: `${color}.main` as const }
      : { color };

  return (
    <Box
      component="span"
      role="status"
      aria-label="Loading"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        flexShrink: 0,
        ...colorSx,
      }}
    >
      <Box
        component="svg"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        sx={{ display: 'block', overflow: 'visible' }}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <Box
            component="g"
            key={i}
            transform={`rotate(${i * 30} ${cx} ${cy})`}
            sx={{ transformOrigin: `${cx}px ${cy}px` }}
          >
            <Box
              component="rect"
              x={barX}
              y={barY}
              width={barW}
              height={barH}
              rx={rx}
              fill="currentColor"
              sx={{
                animation: `${barPulse} ${cycle}s linear infinite`,
                animationDelay: `${(i / 12) * cycle}s`,
              }}
            />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
