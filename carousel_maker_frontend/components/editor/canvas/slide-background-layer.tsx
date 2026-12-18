'use client';

import { useSlideBackgroundLayers } from '@/hooks/use-slide-background-effect';
import { cn } from '@/lib/utils';
import { useSlideBackgroundStore } from '@/store/slide-background-store';

interface SlideBackgroundLayerProps {
  className?: string;
}

/**
 * Dedicated bottom layer for pattern/gradient/texture effects so they always sit
 * behind text, counters, and all other slide content.
 */
export function SlideBackgroundLayer({ className }: SlideBackgroundLayerProps) {
  const effectType = useSlideBackgroundStore((s) => s.effectType);
  const { base, overlay } = useSlideBackgroundLayers();

  if (!effectType) return null;

  if (overlay) {
    return (
      <div className={cn('pointer-events-none absolute inset-0 z-0', className)} aria-hidden>
        <div className="absolute inset-0" style={base} />
        <div className="absolute inset-0" style={overlay} />
      </div>
    );
  }

  return (
    <div
      className={cn('pointer-events-none absolute inset-0 z-0', className)}
      style={base}
      aria-hidden
    />
  );
}
