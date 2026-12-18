'use client';

import { SlideHandleBrand } from '@/components/editor/canvas/slide-handle-brand';
import { SlideCornerElement } from '@/components/editor/canvas/slide-chrome-elements';
import { IntroImageHero } from '@/components/editor/canvas/slides/intro-image-hero';
import {
  IntroSlideContent,
  useIntroSwipeLabel,
} from '@/components/editor/canvas/slides/intro-slide-content';
import type { IntroSlideRenderContext } from '@/components/editor/canvas/slides/intro-slide-types';
import { getIntroLayout } from '@/lib/editor/carousel-document/intro-layout';
import { getSlideTextAlignClasses } from '@/lib/editor/slide-typography';
import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { cn } from '@/lib/utils';
import { getSlideContentPadding } from '@/lib/editor/slide-content-padding';
import { ptToThumbnailPx } from '@/lib/editor/slide-typography';
import { useIsSlideTextEditing } from '@/hooks/use-slide-text-editing';

const Z_TEXT_LAYER = 10;
const Z_IMAGE_LAYER = 30;
const Z_TEXT_LAYER_EDITING = 40;

function IntroImageChromeFooter({
  ctx,
  effectiveSwipePlacement,
  swipeInContent,
  swipeCorner,
  showPersonalBottom,
  showBusinessBottom,
  handleBrandProps,
  showHandleAvatar,
  textGap,
}: {
  ctx: IntroSlideRenderContext;
  effectiveSwipePlacement: string;
  swipeInContent: boolean;
  swipeCorner: React.ReactNode;
  showPersonalBottom: boolean;
  showBusinessBottom: boolean;
  handleBrandProps: React.ComponentProps<typeof SlideHandleBrand>;
  showHandleAvatar: boolean;
  textGap: number;
}) {
  if (
    !swipeInContent &&
    (effectiveSwipePlacement === 'bottom_right' ||
      effectiveSwipePlacement === 'bottom_left')
  ) {
    return (
      <div
        className={cn(
          'mt-auto flex w-full shrink-0 items-center gap-2',
          effectiveSwipePlacement === 'bottom_left'
            ? 'flex-row-reverse justify-start'
            : 'justify-between'
        )}
        style={{ paddingTop: textGap }}
      >
        {showPersonalBottom || showBusinessBottom ? (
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
    );
  }

  if (showPersonalBottom || showBusinessBottom) {
    return (
      <SlideHandleBrand
        {...handleBrandProps}
        showAvatar={showHandleAvatar}
        className="mt-auto shrink-0"
        style={{ paddingTop: textGap }}
      />
    );
  }

  return null;
}

export function IntroImageSlideView(ctx: IntroSlideRenderContext) {
  const layout = getIntroLayout(ctx.slide);
  if (layout.variant !== 'image') return null;

  const cornerStyle = useSlideChromeStore((s) => s.corner);
  const { swipeLabelEnabled, swipeLabelHtml } = useIntroSwipeLabel(ctx.slide);
  const swipeFontSize = ptToThumbnailPx(ctx.taglinePt, ctx.width);
  const contentPad = getSlideContentPadding(ctx.scale);
  const textGap = Math.max(6, 8 * ctx.scale);

  const branding = ctx.document.branding;
  const headshotUrl = branding.headshotAssetId
    ? getAssetDataUrl(ctx.document, branding.headshotAssetId)
    : null;
  const logoUrl = branding.logoAssetId
    ? getAssetDataUrl(ctx.document, branding.logoAssetId)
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

  const showPersonalBottom =
    ctx.effective.showHandleIntro &&
    branding.brandType === 'personal' &&
    branding.personal.orientation === 'bottom';
  const showHandleAvatar = ctx.effective.showHandlePersonalAvatar;

  const showBusinessBottom =
    ctx.effective.showHandleIntro && branding.brandType === 'business';

  const { heroImage } = layout;
  const isCenter = heroImage.side === 'center';
  const isTextEditing = useIsSlideTextEditing(ctx.slide.id);
  const textLayerZ = isTextEditing ? Z_TEXT_LAYER_EDITING : Z_TEXT_LAYER;

  const effectiveSwipePlacement = ctx.effective.swipePlacement;
  const swipeInContent =
    effectiveSwipePlacement === 'before_content' ||
    effectiveSwipePlacement === 'after_content' ||
    effectiveSwipePlacement === 'in_flow';

  const alignClass = getSlideTextAlignClasses(ctx.effective.textAlign);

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
    effectiveSwipePlacement === 'before_content' ? swipeCorner : undefined;
  const afterSwipe =
    effectiveSwipePlacement === 'after_content' ? swipeCorner : undefined;
  const inFlowSwipe =
    effectiveSwipePlacement === 'in_flow' ? swipeCorner : undefined;

  const effectiveForContent = {
    ...ctx.effective,
    swipePlacement: effectiveSwipePlacement,
  };

  const heroProps = {
    slideId: ctx.slide.id,
    document: ctx.document,
    heroImage,
    slideWidth: ctx.width,
    slideHeight: ctx.height,
    scale: ctx.scale,
    isActive: ctx.isActive,
  };

  const chromeFooter = (
    <IntroImageChromeFooter
      ctx={ctx}
      effectiveSwipePlacement={effectiveSwipePlacement}
      swipeInContent={swipeInContent}
      swipeCorner={swipeCorner}
      showPersonalBottom={showPersonalBottom}
      showBusinessBottom={showBusinessBottom}
      handleBrandProps={handleBrandProps}
      showHandleAvatar={showHandleAvatar}
      textGap={textGap}
    />
  );

  /* Center: text inside padding; hero image overlay is full-bleed (not inset) */
  if (isCenter) {
    return (
      <div className="relative min-h-0 flex-1 w-full">
        <div
          className="absolute inset-0 flex min-h-0 flex-col"
          style={{ ...contentPad.style, zIndex: textLayerZ }}
        >
          <div
            className={cn(
              'flex min-h-0 w-full flex-1 flex-col items-center justify-center',
              alignClass
            )}
          >
            <IntroSlideContent
              {...ctx}
              effective={effectiveForContent}
              className={cn('w-full max-w-full', alignClass)}
              beforeTagline={beforeTaglineSwipe}
              afterParagraph={afterSwipe ?? inFlowSwipe}
            />
          </div>
          {chromeFooter}
        </div>

        <div
          className="pointer-events-none absolute inset-0"
          style={{ zIndex: Z_IMAGE_LAYER }}
        >
          <IntroImageHero {...heroProps} mode="overlay" interactive={!isTextEditing} />
        </div>
      </div>
    );
  }

  /* Left / right: text inside padding; image overlay on top (independent) */
  return (
    <div className="relative min-h-0 flex-1 w-full">
      <div
        className="absolute inset-0 flex min-h-0 flex-col"
        style={{ ...contentPad.style, zIndex: textLayerZ }}
      >
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col justify-center',
            alignClass
          )}
        >
          <IntroSlideContent
            {...ctx}
            effective={effectiveForContent}
            className={cn('w-full max-w-full', alignClass)}
            beforeTagline={beforeTaglineSwipe}
            afterParagraph={afterSwipe ?? inFlowSwipe}
          />
        </div>
        {chromeFooter}
      </div>

      <div
        className="pointer-events-none absolute inset-0"
        style={{ zIndex: Z_IMAGE_LAYER }}
      >
        <IntroImageHero {...heroProps} mode="overlay" interactive={!isTextEditing} />
      </div>
    </div>
  );
}
