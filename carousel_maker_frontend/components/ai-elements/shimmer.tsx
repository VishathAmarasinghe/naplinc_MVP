'use client';

import type { CSSProperties, ElementType } from 'react';
import { memo } from 'react';
import { cn } from '@/lib/utils';

/**
 * AI Elements Shimmer (elements.ai-sdk.dev/components/shimmer): text with a light sweeping across it while something is
 * working. The sweep is a CSS animation (`vb-shimmer` in index.css) instead of the motion package.
 */
export type TextShimmerProps = { children: string; as?: ElementType; className?: string; duration?: number; spread?: number };

function ShimmerComponent({ children, as: Component = 'p', className, duration = 2, spread = 2 }: TextShimmerProps) {
  const style = {
    '--spread': `${(children?.length ?? 0) * spread}px`,
    backgroundImage: 'linear-gradient(90deg,#0000 calc(50% - var(--spread)),var(--color-background),#0000 calc(50% + var(--spread))), linear-gradient(var(--color-muted-foreground), var(--color-muted-foreground))',
    animationDuration: `${duration}s`,
  } as CSSProperties;
  return (
    <Component className={cn('vb-shimmer relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent [background-repeat:no-repeat,padding-box]', className)} style={style}>
      {children}
    </Component>
  );
}

export const Shimmer = memo(ShimmerComponent);
