import type { CSSProperties } from 'react';
import type {
  MiddleImageOrientation,
  MiddleImagePlacement,
  MiddleSectionImageConfig,
} from '@/lib/editor/carousel-document/middle-layout';
import { getMiddleImagePlacement } from '@/lib/editor/carousel-document/middle-layout';

/** Each section (text / image) takes half the slide. */
export const MIDDLE_SECTION_SPLIT_RATIO = 0.5;

/** Gap between image holder and slide outer edge when border gap is on. */
export const MIDDLE_IMAGE_BORDER_GAP_RATIO = 0.04;

export interface MiddleSplitLayoutMetrics {
  orientation: MiddleImageOrientation;
  placement: MiddleImagePlacement;
  isHorizontal: boolean;
  imageFirst: boolean;
  /** Flex direction for the slide root. */
  flexDirection: 'column' | 'row';
  imageSectionSize: number;
  textSectionSize: number;
  borderGapPx: number;
  outerPadding: { top: number; right: number; bottom: number; left: number };
}

export function computeMiddleSplitLayoutMetrics(
  config: MiddleSectionImageConfig,
  slideWidth: number,
  slideHeight: number
): MiddleSplitLayoutMetrics {
  const orientation = config.orientation;
  const placement = getMiddleImagePlacement(config);
  const isHorizontal = orientation === 'horizontal';
  const borderGapPx = config.borderGap
    ? Math.round(
        (isHorizontal ? slideHeight : slideWidth) * MIDDLE_IMAGE_BORDER_GAP_RATIO
      )
    : 0;

  const imageSectionSize = isHorizontal
    ? slideHeight * MIDDLE_SECTION_SPLIT_RATIO
    : slideWidth * MIDDLE_SECTION_SPLIT_RATIO;
  const textSectionSize = isHorizontal
    ? slideHeight - imageSectionSize
    : slideWidth - imageSectionSize;

  const imageFirst =
    (isHorizontal && placement === 'top') ||
    (!isHorizontal && placement === 'left');

  const outerPadding = { top: 0, right: 0, bottom: 0, left: 0 };

  if (config.borderGap) {
    if (isHorizontal) {
      outerPadding.left = borderGapPx;
      outerPadding.right = borderGapPx;
      if (placement === 'top') {
        outerPadding.top = borderGapPx;
      } else {
        outerPadding.bottom = borderGapPx;
      }
    } else {
      outerPadding.top = borderGapPx;
      outerPadding.bottom = borderGapPx;
      if (placement === 'left') {
        outerPadding.left = borderGapPx;
      } else {
        outerPadding.right = borderGapPx;
      }
    }
  }

  return {
    orientation,
    placement,
    isHorizontal,
    imageFirst,
    flexDirection: isHorizontal ? 'column' : 'row',
    imageSectionSize,
    textSectionSize,
    borderGapPx,
    outerPadding,
  };
}

export interface MiddleImageHolderMetrics {
  holderWidth: number;
  holderHeight: number;
  holderStyle: CSSProperties;
}

export function computeMiddleImageHolderMetrics(
  metrics: MiddleSplitLayoutMetrics,
  slideWidth: number,
  slideHeight: number
): MiddleImageHolderMetrics {
  const { outerPadding, isHorizontal, imageSectionSize } = metrics;

  if (!metrics.borderGapPx) {
    const holderWidth = metrics.isHorizontal ? slideWidth : imageSectionSize;
    const holderHeight = metrics.isHorizontal ? imageSectionSize : slideHeight;
    return {
      holderWidth: Math.max(1, holderWidth),
      holderHeight: Math.max(1, holderHeight),
      holderStyle: {
        width: '100%',
        height: '100%',
      },
    };
  }

  const holderWidth = metrics.isHorizontal
    ? slideWidth - outerPadding.left - outerPadding.right
    : imageSectionSize - outerPadding.left - outerPadding.right;
  const holderHeight = metrics.isHorizontal
    ? imageSectionSize - outerPadding.top - outerPadding.bottom
    : slideHeight - outerPadding.top - outerPadding.bottom;

  return {
    holderWidth: Math.max(1, holderWidth),
    holderHeight: Math.max(1, holderHeight),
    holderStyle: {
      width: holderWidth,
      height: holderHeight,
      marginTop: outerPadding.top,
      marginRight: outerPadding.right,
      marginBottom: outerPadding.bottom,
      marginLeft: outerPadding.left,
    },
  };
}
