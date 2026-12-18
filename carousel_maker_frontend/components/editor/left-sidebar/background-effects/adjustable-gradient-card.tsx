'use client';

import {
  buildAdjustableGradientCss,
  LINEAR_HORIZONTAL_ANGLE,
  LINEAR_VERTICAL_ANGLE,
  type AdjustableGradientKind,
  type LinearGradientSettings,
  type RadialGradientSettings,
} from '@/lib/gradients/adjustable-gradient';
import { cn } from '@/lib/utils';
import { useSlideThemeStore } from '@/store/slide-theme-store';

interface AdjustableGradientCardProps {
  name: string;
  kind: AdjustableGradientKind;
  settings: LinearGradientSettings | RadialGradientSettings;
  selected: boolean;
  onSelect: () => void;
}

export function AdjustableGradientCard({
  name,
  kind,
  settings,
  selected,
  onSelect,
}: AdjustableGradientCardProps) {
  const background = useSlideThemeStore((s) => s.background);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  const previewStyle = {
    background: buildAdjustableGradientCss(kind, settings, background, accentColor),
  };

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
        {name}
      </span>
    </button>
  );
}

export function isLinearVerticalSelected(
  kind: string | null,
  linear: LinearGradientSettings
): boolean {
  return kind === 'linear' && linear.angle === LINEAR_VERTICAL_ANGLE;
}

export function isLinearHorizontalSelected(
  kind: string | null,
  linear: LinearGradientSettings
): boolean {
  return kind === 'linear' && linear.angle === LINEAR_HORIZONTAL_ANGLE;
}
