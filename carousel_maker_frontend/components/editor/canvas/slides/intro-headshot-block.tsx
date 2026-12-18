'use client';

import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import {
  INTRO_HEADSHOT_SIZE_BASE,
  INTRO_HEADSHOT_SIZE_MIN,
  type HeadshotLayoutConfig,
} from '@/lib/editor/carousel-document/intro-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { cn } from '@/lib/utils';

interface IntroHeadshotBlockProps {
  document: CarouselDocument;
  headshot: HeadshotLayoutConfig;
  scale: number;
  textAlign: 'left' | 'center' | 'right';
}

export function IntroHeadshotBlock({
  document,
  headshot,
  scale,
  textAlign,
}: IntroHeadshotBlockProps) {
  const url = getAssetDataUrl(document, headshot.assetId);
  const baseSize = Math.max(
    INTRO_HEADSHOT_SIZE_MIN,
    INTRO_HEADSHOT_SIZE_BASE * scale * (headshot.sizePercent / 100)
  );
  const alignClass =
    textAlign === 'center'
      ? 'justify-center'
      : textAlign === 'right'
        ? 'justify-end'
        : 'justify-start';

  const radius =
    headshot.shape === 'circle'
      ? '9999px'
      : `${Math.max(0, headshot.borderRadius * scale)}px`;

  return (
    <div className={cn('flex w-full', alignClass)}>
      <span
        className="inline-block shrink-0 overflow-hidden"
        style={{
          width: baseSize,
          height: baseSize,
          borderRadius: radius,
          border: `${Math.max(1, headshot.borderWidth * scale)}px solid ${headshot.borderColor}`,
        }}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="block h-full w-full bg-current opacity-20" aria-hidden />
        )}
      </span>
    </div>
  );
}
