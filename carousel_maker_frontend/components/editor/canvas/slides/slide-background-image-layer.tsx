'use client';

import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { getBookendLayout, isIntroSlideLayout } from '@/lib/editor/carousel-document/intro-layout';
import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import type { EditorSlide } from '@/lib/editor/types';

interface SlideBackgroundImageLayerProps {
  document: CarouselDocument;
  slide: EditorSlide;
}

function resolveBackgroundConfig(document: CarouselDocument, slide: EditorSlide) {
  if (isBookendCategory(slide.category) && isIntroSlideLayout(slide.layout)) {
    return slide.layout.backgroundImage ?? getBookendLayout(slide).backgroundImage;
  }
  const layout = slide.layout as { backgroundImage?: { assetId: string | null; opacity: number } };
  return layout?.backgroundImage;
}

export function SlideBackgroundImageLayer({ document, slide }: SlideBackgroundImageLayerProps) {
  const config = resolveBackgroundConfig(document, slide);
  if (!config?.assetId) return null;

  const url = getAssetDataUrl(document, config.assetId);
  if (!url) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[1]"
      aria-hidden
      style={{
        backgroundImage: `url(${url})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        opacity: config.opacity,
      }}
    />
  );
}
