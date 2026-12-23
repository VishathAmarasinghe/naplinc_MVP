'use client';

import * as React from 'react';
export type AiRadialLoaderProps = {
  /** Outer box size in pixels (default 32). */
  size?: number;
  /** `primary`, `secondary` or any CSS color. */
  color?: 'primary' | 'secondary' | string;
};

/**
 * Twelve-bar radial “processing” indicator (chat-style).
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

  const cssColor = color === 'primary' || color === 'secondary' ? `var(--${color})` : color;

  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size, color: cssColor }}
      role="status"
      aria-label="Loading"
    >
      <svg
        className="block overflow-visible"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 30} ${cx} ${cy})`}>
            <rect
              width={barW}
              height={barH}
              className="animate-pulse"
              style={{ animationDuration: `${cycle}s`, animationDelay: `${(i / 12) * cycle}s` }}
              x={barX}
              y={barY}
              rx={rx}
              fill="currentColor"
            />
          </g>
        ))}
      </svg>
    </span>
  );
}
