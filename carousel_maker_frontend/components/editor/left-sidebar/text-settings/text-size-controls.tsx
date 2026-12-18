'use client';

import { AArrowDown, AArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  FONT_SCALE_SLIDER_MAX,
  FONT_SCALE_SLIDER_MIN,
  type FontSizePreset,
} from '@/lib/editor/slide-typography';
import { editorToolClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

export function TextSizeControls() {
  const sizePreset = useSlideTypographyStore((s) => s.sizePreset);
  const scalePercent = useSlideTypographyStore((s) => s.scalePercent);
  const setSizePreset = useSlideTypographyStore((s) => s.setSizePreset);
  const setScalePercent = useSlideTypographyStore((s) => s.setScalePercent);

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">Size</p>
      <div className="flex gap-2">
        <PresetButton
          active={sizePreset === 'small'}
          label="Default small"
          onClick={() => setSizePreset('small')}
        >
          <AArrowDown className="size-4" />
        </PresetButton>
        <PresetButton
          active={sizePreset === 'large'}
          label="Default large"
          onClick={() => setSizePreset('large')}
        >
          <AArrowUp className="size-4" />
        </PresetButton>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Scale all text</span>
          <span className="font-medium text-primary">{scalePercent}%</span>
        </div>
        <input
          type="range"
          min={FONT_SCALE_SLIDER_MIN}
          max={FONT_SCALE_SLIDER_MAX}
          step={1}
          value={scalePercent}
          onChange={(e) => setScalePercent(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-primary"
          aria-label="Scale all font sizes"
        />
      </div>
    </div>
  );
}

function PresetButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn('flex-1 shadow-none', editorToolClass(active))}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
