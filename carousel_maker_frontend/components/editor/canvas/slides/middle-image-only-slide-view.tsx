'use client';

import { MiddleSlideImage } from '@/components/editor/canvas/slides/middle-slide-image';
import type { MiddleSlideRenderContext } from '@/components/editor/canvas/slides/middle-slide-types';
import { computeMiddleFullImageHolderMetrics } from '@/lib/editor/carousel-document/middle-full-image-frame';
import { getMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';

export function MiddleImageOnlySlideView(ctx: MiddleSlideRenderContext) {
  const layout = getMiddleLayout(ctx.slide);
  if (layout.variant !== 'image') return null;

  const { fullImage } = layout;
  const holder = computeMiddleFullImageHolderMetrics(
    fullImage,
    ctx.width,
    ctx.height
  );

  return (
    <div className="relative flex h-full min-h-0 flex-1 items-center justify-center">
      <MiddleSlideImage
        slideId={ctx.slide.id}
        document={ctx.document}
        image={fullImage}
        holderWidth={holder.holderWidth}
        holderHeight={holder.holderHeight}
        holderStyle={holder.holderStyle}
        scale={ctx.scale}
        isActive={ctx.isActive}
        roundedHolder={fullImage.borderGap}
        className="max-h-full max-w-full"
      />
    </div>
  );
}
