'use client';

import { SlideCornerElement } from '@/components/editor/canvas/slide-chrome-elements';
import { useIntroSwipeLabel } from '@/components/editor/canvas/slides/intro-slide-content';
import type { IntroSlideRenderContext } from '@/components/editor/canvas/slides/intro-slide-types';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { cn } from '@/lib/utils';
import { ptToThumbnailPx } from '@/lib/editor/slide-typography';

export function IntroSwipeIndicator(ctx: IntroSlideRenderContext) {
  const cornerStyle = useSlideChromeStore((s) => s.corner);
  const { swipeLabelEnabled, swipeLabelHtml } = useIntroSwipeLabel(ctx.slide);
  const nameFontSize = ptToThumbnailPx(ctx.taglinePt, ctx.width);
  const placement = ctx.effective.swipePlacement;

  const corner = (
    <SlideCornerElement
      elementStyle={cornerStyle}
      scale={ctx.scale}
      colors={ctx.chromeColors}
      slideId={ctx.slide.id}
      swipeHtml={swipeLabelHtml}
      swipeEnabled={swipeLabelEnabled}
      editable={ctx.isActive}
      fontSize={nameFontSize}
      bodyFontFamily={ctx.bodyFontFamily}
      bodyFontWeight={ctx.bodyFontWeight}
      onCanvasSelect={ctx.onSelect}
    />
  );

  if (placement === 'bottom_right' || placement === 'bottom_left') {
    return (
      <div
        className={cn(
          'mt-auto flex w-full shrink-0 items-center gap-2',
          placement === 'bottom_left' ? 'justify-start flex-row-reverse' : 'justify-end'
        )}
        style={{ paddingTop: Math.max(8, 12 * ctx.scale) }}
      >
        {placement === 'bottom_left' ? corner : <span className="flex-1" aria-hidden />}
        {placement === 'bottom_right' ? corner : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'shrink-0',
        ctx.effective.textAlign === 'center' && 'flex justify-center',
        ctx.effective.textAlign === 'right' && 'flex justify-end'
      )}
    >
      {corner}
    </div>
  );
}
