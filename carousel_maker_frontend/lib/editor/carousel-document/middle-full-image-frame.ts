import type { CSSProperties } from 'react';
import type { MiddleSlideImageConfig } from '@/lib/editor/carousel-document/middle-layout';
import { MIDDLE_IMAGE_BORDER_GAP_RATIO } from '@/lib/editor/carousel-document/middle-image-frame';

export interface MiddleFullImageHolderMetrics {
  holderWidth: number;
  holderHeight: number;
  holderStyle: CSSProperties;
}

export function computeMiddleFullImageHolderMetrics(
  config: MiddleSlideImageConfig,
  slideWidth: number,
  slideHeight: number
): MiddleFullImageHolderMetrics {
  if (!config.borderGap) {
    return {
      holderWidth: slideWidth,
      holderHeight: slideHeight,
      holderStyle: {
        width: '100%',
        height: '100%',
      },
    };
  }

  const gap = Math.round(
    Math.min(slideWidth, slideHeight) * MIDDLE_IMAGE_BORDER_GAP_RATIO
  );
  const holderWidth = Math.max(1, slideWidth - gap * 2);
  const holderHeight = Math.max(1, slideHeight - gap * 2);

  return {
    holderWidth,
    holderHeight,
    holderStyle: {
      width: holderWidth,
      height: holderHeight,
      margin: gap,
    },
  };
}
