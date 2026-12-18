'use client';

import { MiddleSectionImage } from '@/components/editor/canvas/slides/middle-section-image';
import { MiddleSlideTextBlock } from '@/components/editor/canvas/slides/middle-slide-text-block';
import type { MiddleSlideRenderContext } from '@/components/editor/canvas/slides/middle-slide-types';
import {
  computeMiddleImageHolderMetrics,
  computeMiddleSplitLayoutMetrics,
} from '@/lib/editor/carousel-document/middle-image-frame';
import { getMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import { getSlideContentPadding } from '@/lib/editor/slide-content-padding';
import { getSlideTextAlignClasses } from '@/lib/editor/slide-typography';
import {
  useIsSlideTextEditing,
  useIsSlideTextFocused,
} from '@/hooks/use-slide-text-editing';
import { cn } from '@/lib/utils';

const Z_TEXT_LAYER = 10;
const Z_TEXT_LAYER_EDITING = 20;

export function MiddleTextImageSlideView(ctx: MiddleSlideRenderContext) {
  const layout = getMiddleLayout(ctx.slide);
  if (layout.variant !== 'text_image') return null;

  const { sectionImage } = layout;
  const split = computeMiddleSplitLayoutMetrics(
    sectionImage,
    ctx.width,
    ctx.height
  );
  const holder = computeMiddleImageHolderMetrics(split, ctx.width, ctx.height);
  const contentPad = getSlideContentPadding(ctx.scale);
  const alignClass = getSlideTextAlignClasses(ctx.effective.textAlign);
  const isTextEditing = useIsSlideTextEditing(ctx.slide.id);
  const isTextFocused = useIsSlideTextFocused(ctx.slide.id);
  const textLayerZ = isTextEditing ? Z_TEXT_LAYER_EDITING : Z_TEXT_LAYER;
  const imageInteractive = ctx.isActive && !isTextFocused;

  const imageSectionStyle = split.isHorizontal
    ? { flex: `0 0 ${split.imageSectionSize}px`, minHeight: 0 }
    : { flex: `0 0 ${split.imageSectionSize}px`, minWidth: 0 };

  const textSectionStyle = split.isHorizontal
    ? { flex: `0 0 ${split.textSectionSize}px`, minHeight: 0, width: '100%' }
    : {
        flex: `0 0 ${split.textSectionSize}px`,
        minWidth: 0,
        width: split.textSectionSize,
        maxWidth: split.textSectionSize,
      };

  const imageBlock = (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden',
        split.isHorizontal ? 'w-full' : 'h-full min-h-0',
        isTextFocused && 'pointer-events-none'
      )}
      style={imageSectionStyle}
      aria-hidden={isTextFocused}
    >
      <MiddleSectionImage
        slideId={ctx.slide.id}
        document={ctx.document}
        sectionImage={sectionImage}
        holderWidth={holder.holderWidth}
        holderHeight={holder.holderHeight}
        holderStyle={holder.holderStyle}
        scale={ctx.scale}
        isActive={ctx.isActive}
        interactive={imageInteractive}
      />
    </div>
  );

  const textBlock = (
    <div
      className={cn(
        'relative isolate flex h-full min-h-0 min-w-0 shrink-0 flex-col justify-center overflow-y-auto',
        alignClass
      )}
      style={{ ...textSectionStyle, ...contentPad.style, zIndex: textLayerZ }}
      onPointerDown={() => {
        if (!ctx.isActive) {
          ctx.onSelect();
        }
      }}
    >
      <MiddleSlideTextBlock ctx={ctx} constrainToColumn />
    </div>
  );

  return (
    <div
      className="relative flex h-full min-h-0 flex-1"
      style={{ flexDirection: split.flexDirection }}
    >
      {split.imageFirst ? (
        <>
          {imageBlock}
          {textBlock}
        </>
      ) : (
        <>
          {textBlock}
          {imageBlock}
        </>
      )}
    </div>
  );
}
