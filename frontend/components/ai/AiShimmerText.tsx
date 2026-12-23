'use client';

import * as React from 'react';
import { Shimmer } from './shimmer';
import { cn } from '@/lib/utils';

export type AiShimmerTextProps = {
  children: string;
  /** When false, renders as normal secondary text (no animation). */
  active?: boolean;
  className?: string;
};

/** Animated text for streaming / loading copy. */
export function AiShimmerText({ children, active = true, className }: AiShimmerTextProps) {
  if (!active) {
    return <span className={cn('text-muted-foreground', className)}>{children}</span>;
  }

  return (
    <Shimmer as="span" className={className}>
      {children}
    </Shimmer>
  );
}
