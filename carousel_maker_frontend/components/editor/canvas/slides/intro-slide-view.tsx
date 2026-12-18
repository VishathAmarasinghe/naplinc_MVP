'use client';

import { SlideHandleBrand } from '@/components/editor/canvas/slide-handle-brand';
import { SlideCornerElement } from '@/components/editor/canvas/slide-chrome-elements';
import { IntroHeadshotBlock } from '@/components/editor/canvas/slides/intro-headshot-block';
import { IntroImageSlideView } from '@/components/editor/canvas/slides/intro-image-slide-view';
import {
  IntroSlideContent,
  useIntroSwipeLabel,
} from '@/components/editor/canvas/slides/intro-slide-content';
import { SlideBackgroundImageLayer } from '@/components/editor/canvas/slides/slide-background-image-layer';
import type { IntroSlideRenderContext } from '@/components/editor/canvas/slides/intro-slide-types';
import { getIntroLayout } from '@/lib/editor/carousel-document/intro-layout';
import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { cn } from '@/lib/utils';
import { getSlideContentPadding } from '@/lib/editor/slide-content-padding';
import { getSlideTextAlignClasses, ptToThumbnailPx } from '@/lib/editor/slide-typography';

export function IntroSlideView(ctx: IntroSlideRenderContext) {
  const layout = getIntroLayout(ctx.slide);
  const cornerStyle = useSlideChromeStore((s) => s.corner);
  const { swipeLabelEnabled, swipeLabelHtml } = useIntroSwipeLabel(ctx.slide);
  const contentPad = getSlideContentPadding(ctx.scale);
  const swipeFontSize = ptToThumbnailPx(ctx.taglinePt, ctx.width);

  const branding = ctx.document.branding;
  const headshotUrl = ctx.document.branding.headshotAssetId
    ? getAssetDataUrl(ctx.document, ctx.document.branding.headshotAssetId)
    : null;
  const logoUrl = ctx.document.branding.logoAssetId
    ? getAssetDataUrl(ctx.document, ctx.document.branding.logoAssetId)
    : null;

  const handleBrandProps = {
    brandType: branding.brandType,
    state: {
      brandType: branding.brandType,
      personal: branding.personal,
      business: branding.business,
    },
    headshotUrl,
    logoUrl,
    scale: ctx.scale,
    textColor: ctx.textColor,
    bodyFontFamily: ctx.bodyFontFamily,
    bodyFontWeight: ctx.bodyFontWeight,
    bodyPt: ctx.bodyPt,
    renderWidth: ctx.width,
  };

  const showBusinessTop =
    ctx.effective.showHandleIntro && branding.brandType === 'business';
  const showPersonalBrand =
    ctx.effective.showHandleIntro && branding.brandType === 'personal';
  const showPersonalTop =
    showPersonalBrand && branding.personal.orientation === 'top';
  const showPersonalBottom =
    showPersonalBrand && branding.personal.orientation === 'bottom';
  const showHandleAvatar = ctx.effective.showHandlePersonalAvatar;

  const alignClass = getSlideTextAlignClasses(ctx.effective.textAlign);

  const placement = ctx.effective.swipePlacement;
  const swipeInContent =
    placement === 'before_content' ||
    placement === 'after_content' ||
    placement === 'in_flow';

  const swipeCorner = (
    <SlideCornerElement
      elementStyle={cornerStyle}
      scale={ctx.scale}
      colors={ctx.chromeColors}
      slideId={ctx.slide.id}
      swipeHtml={swipeLabelHtml}
      swipeEnabled={swipeLabelEnabled}
      editable={ctx.isActive}
      fontSize={swipeFontSize}
      bodyFontFamily={ctx.bodyFontFamily}
      bodyFontWeight={ctx.bodyFontWeight}
      onCanvasSelect={ctx.onSelect}
    />
  );

  const beforeTaglineSwipe =
    placement === 'before_content' ? swipeCorner : undefined;
  const afterSwipe = placement === 'after_content' ? swipeCorner : undefined;
  const inFlowSwipe = placement === 'in_flow' ? swipeCorner : undefined;

  const headshotBlock =
    layout.variant === 'headshot' ? (
      <IntroHeadshotBlock
        document={ctx.document}
        headshot={layout.headshot}
        scale={ctx.scale}
        textAlign={ctx.effective.textAlign}
      />
    ) : null;

  return (
    <>
      <SlideBackgroundImageLayer document={ctx.document} slide={ctx.slide} />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {layout.variant === 'image' ? (
          <IntroImageSlideView {...ctx} />
        ) : (
          <div
            className="flex min-h-0 flex-1 flex-col"
            style={contentPad.style}
          >
            {showBusinessTop || showPersonalTop ? (
              <SlideHandleBrand
                {...handleBrandProps}
                showAvatar={showHandleAvatar}
                className="shrink-0"
                style={{ marginBottom: Math.max(8, 12 * ctx.scale) }}
              />
            ) : null}

            <div className={cn('flex min-h-0 flex-1 flex-col justify-center', alignClass)}>
              <div
                className="flex w-full max-w-full flex-col"
                style={{ gap: Math.max(6, 8 * ctx.scale) }}
              >
                {layout.variant === 'headshot' &&
                layout.headshot.position === 'above_content'
                  ? headshotBlock
                  : null}
                <IntroSlideContent
                  {...ctx}
                  beforeTagline={beforeTaglineSwipe}
                  afterParagraph={afterSwipe ?? inFlowSwipe}
                />
                {layout.variant === 'headshot' &&
                layout.headshot.position === 'below_content'
                  ? headshotBlock
                  : null}
              </div>
            </div>

            {!swipeInContent &&
            (placement === 'bottom_right' || placement === 'bottom_left') ? (
              <div
                className={cn(
                  'mt-auto flex w-full shrink-0 items-center gap-2',
                  placement === 'bottom_left'
                    ? 'flex-row-reverse justify-start'
                    : 'justify-between'
                )}
                style={{ paddingTop: Math.max(8, 12 * ctx.scale) }}
              >
                {showPersonalBottom ? (
                  <SlideHandleBrand
                    {...handleBrandProps}
                    showAvatar={showHandleAvatar}
                    className="min-w-0 shrink"
                  />
                ) : (
                  <span className="flex-1" aria-hidden />
                )}
                <div className="shrink-0">{swipeCorner}</div>
              </div>
            ) : showPersonalBottom ? (
              <SlideHandleBrand
                {...handleBrandProps}
                showAvatar={showHandleAvatar}
                className="mt-auto shrink-0"
                style={{ paddingTop: Math.max(8, 12 * ctx.scale) }}
              />
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
