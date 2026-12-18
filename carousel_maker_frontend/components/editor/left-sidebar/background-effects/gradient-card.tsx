'use client';

import type { CarouselGradient } from '@/lib/gradients';
import { buildGradientBackgroundStyle } from '@/lib/gradients';
import { cn } from '@/lib/utils';
import { useSlideThemeStore } from '@/store/slide-theme-store';

interface GradientCardProps {
  gradient: CarouselGradient;
  selected: boolean;
  onSelect: () => void;
}

export function GradientCard({ gradient, selected, onSelect }: GradientCardProps) {
  const background = useSlideThemeStore((s) => s.background);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  const previewStyle = buildGradientBackgroundStyle(gradient, background, accentColor);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <div
        className={cn(
          'relative aspect-[4/5] w-full min-h-[140px] overflow-hidden rounded-xl border border-border/60 shadow-sm transition-shadow',
          selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'group-hover:shadow-md'
        )}
        style={previewStyle}
        aria-hidden
      />
      <span className="line-clamp-2 text-center text-xs font-medium leading-snug text-foreground">
        {gradient.name}
      </span>
    </button>
  );
}
