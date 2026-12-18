'use client';

import { Maximize2, Minimize2, Scan, Square, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import type {
  MiddleImageFitMode,
  MiddleSlideImageConfig,
} from '@/lib/editor/carousel-document/middle-layout';
import { DEFAULT_IMAGE_TRANSFORM } from '@/lib/editor/carousel-document/intro-layout';

const FIT_OPTIONS = [
  { value: 'fit' as const, label: 'Fit', icon: Scan },
  { value: 'fill' as const, label: 'Fill', icon: Maximize2 },
];

interface MiddleSlideImageControlsProps {
  image: MiddleSlideImageConfig;
  onUpdate: (patch: Partial<MiddleSlideImageConfig>) => void;
  gapHelpText?: string;
}

export function MiddleSlideImageControls({
  image,
  onUpdate,
  gapHelpText,
}: MiddleSlideImageControlsProps) {
  const nudgeZoom = (delta: number) => {
    const next = Math.min(2, Math.max(0.5, image.transform.scale + delta));
    onUpdate({
      transform: { ...image.transform, scale: next },
    });
  };

  return (
    <>
      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 flex-1 gap-1 px-2 text-xs"
          onClick={() => nudgeZoom(0.1)}
          aria-label="Zoom in"
        >
          <ZoomIn className="size-3.5" />
          Zoom in
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 flex-1 gap-1 px-2 text-xs"
          onClick={() => nudgeZoom(-0.1)}
          aria-label="Zoom out"
        >
          <ZoomOut className="size-3.5" />
          Zoom out
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Image sizing</p>
        <IconToggleRow
          showLabel
          options={FIT_OPTIONS}
          value={image.fitMode}
          onChange={(fitMode: MiddleImageFitMode) => onUpdate({ fitMode })}
        />
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Border gap</p>
        <IconToggleRow
          showLabel
          options={[
            { value: 'on' as const, label: 'Gap on', icon: Minimize2 },
            { value: 'off' as const, label: 'Gap off', icon: Square },
          ]}
          value={image.borderGap ? 'on' : 'off'}
          onChange={(v) => onUpdate({ borderGap: v === 'on' })}
        />
        {gapHelpText ? (
          <p className="text-[10px] text-muted-foreground">{gapHelpText}</p>
        ) : null}
      </div>

      <button
        type="button"
        className="text-xs text-muted-foreground hover:text-foreground"
        onClick={() => onUpdate({ transform: { ...DEFAULT_IMAGE_TRANSFORM } })}
      >
        Reset pan and zoom
      </button>
    </>
  );
}
