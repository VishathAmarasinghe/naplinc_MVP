'use client';

import { MiddleSlideImage } from '@/components/editor/canvas/slides/middle-slide-image';
import type { MiddleSectionImageConfig } from '@/lib/editor/carousel-document/middle-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';

interface MiddleSectionImageProps {
  slideId: string;
  document: CarouselDocument;
  sectionImage: MiddleSectionImageConfig;
  holderWidth: number;
  holderHeight: number;
  holderStyle?: React.CSSProperties;
  scale: number;
  isActive: boolean;
  interactive?: boolean;
  className?: string;
}

export function MiddleSectionImage({
  slideId,
  document,
  sectionImage,
  holderWidth,
  holderHeight,
  holderStyle,
  scale,
  isActive,
  interactive = true,
  className,
}: MiddleSectionImageProps) {
  return (
    <MiddleSlideImage
      slideId={slideId}
      document={document}
      image={sectionImage}
      holderWidth={holderWidth}
      holderHeight={holderHeight}
      holderStyle={holderStyle}
      scale={scale}
      isActive={isActive}
      interactive={interactive}
      roundedHolder
      className={className}
    />
  );
}
