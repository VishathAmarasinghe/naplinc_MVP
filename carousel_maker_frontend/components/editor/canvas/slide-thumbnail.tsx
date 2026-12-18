'use client';

import { useRef } from 'react';
import {
  getSlideFieldHtml,
  isSlideTextFieldEnabled,
  richHtmlToPlain,
} from '@/lib/editor/slide-text';
import { useSlideContentAutofit } from '@/hooks/use-slide-content-autofit';
import { cn } from '@/lib/utils';
import type { EditorSlide } from '@/lib/editor/types';
import { getSlideContentPadding } from '@/lib/editor/slide-content-padding';
import {
  getSlideTextAlignClasses,
  getSlideTitlePt,
  getTaglineFieldTypography,
  ptToThumbnailPx,
} from '@/lib/editor/slide-typography';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import { SlideBackgroundLayer } from '@/components/editor/canvas/slide-background-layer';
import { SlideCounterBadge } from '@/components/editor/canvas/slide-chrome-elements';
import { SlideHandleBrand } from '@/components/editor/canvas/slide-handle-brand';
import { IntroSlideView } from '@/components/editor/canvas/slides/intro-slide-view';
import { MiddleImageOnlySlideView } from '@/components/editor/canvas/slides/middle-image-only-slide-view';
import { MiddleTextImageSlideView } from '@/components/editor/canvas/slides/middle-text-image-slide-view';
import { SlideBackgroundImageLayer } from '@/components/editor/canvas/slides/slide-background-image-layer';
import { SlideRichTextField } from '@/components/editor/text-editing/slide-rich-text-field';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { getBookendLayout } from '@/lib/editor/carousel-document/intro-layout';
import { getMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import { getAssetDataUrl, resolveSlideLayout } from '@/lib/editor/layout-engine';
import { useSlideFontSizes } from '@/hooks/use-slide-font-sizes';
import { useSlideFontStore } from '@/store/slide-font-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

interface SlideThumbnailProps {
  slide: EditorSlide;
  width: number;
  height: number;
  counterLabel?: string;
  isSelected: boolean;
  isActive: boolean;
  onSelect: () => void;
}

export function SlideThumbnail({
  slide,
  width,
  height,
  counterLabel,
  isSelected,
  isActive,
  onSelect,
}: SlideThumbnailProps) {
  const isBookend = isBookendCategory(slide.category);
  const counter = Boolean(counterLabel);
  const scale = width / 1080;

  const document = useCarouselDocumentStore((s) => s.document);
  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const accentColor = useSlideThemeStore((s) => s.accentColor);
  const headingFontFamily = useSlideFontStore((s) => s.headingFontFamily);
  const headingFontWeight = useSlideFontStore((s) => s.headingFontWeight);
  const bodyFontFamily = useSlideFontStore((s) => s.bodyFontFamily);
  const bodyFontWeight = useSlideFontStore((s) => s.bodyFontWeight);
  const uppercaseTitles = useSlideTypographyStore((s) => s.uppercaseTitles);
  const scalePercent = useSlideTypographyStore((s) => s.scalePercent);
  const counterStyle = useSlideChromeStore((s) => s.counter);

  const slideRootRef = useRef<HTMLDivElement>(null);
  const contentRootRef = useRef<HTMLDivElement>(null);

  const fontSizes = useSlideFontSizes();
  const { bodyPt, taglinePt } = fontSizes;
  const titlePt = getSlideTitlePt(fontSizes, slide.category);

  useSlideContentAutofit(
    slideRootRef,
    contentRootRef,
    isActive,
    `${slide.id}:${scalePercent}:${slide.content.title}:${slide.content.paragraph}:${slide.content.tagline ?? ''}:${slide.content.swipeLabel ?? ''}`
  );
  const chromeColors = { accent: accentColor, background, text: textColor };

  const effective = resolveSlideLayout(document, slide.id);
  const bookendLayout = isBookend ? getBookendLayout(slide) : null;
  const middleLayout = !isBookend ? getMiddleLayout(slide) : null;
  const isMiddleTextImage =
    !isBookend && middleLayout?.variant === 'text_image';
  const isMiddleImageOnly =
    !isBookend && middleLayout?.variant === 'image';

  const alignClass = getSlideTextAlignClasses(effective.textAlign);
  const fieldTextAlign = effective.textAlign;

  const { content } = slide;
  const taglineEnabled =
    content.tagline !== undefined && isSlideTextFieldEnabled(content, 'tagline');
  const titleEnabled = isSlideTextFieldEnabled(content, 'title');
  const paragraphEnabled = isSlideTextFieldEnabled(content, 'paragraph');

  const taglineHtml = content.tagline ?? '';
  const titleHtml = content.title;
  const paragraphHtml = content.paragraph;
  const textGap = Math.max(6, 8 * scale);
  const contentPad = getSlideContentPadding(scale);
  const nameFontSize = ptToThumbnailPx(taglinePt, width);

  const taglineTypography = getTaglineFieldTypography({
    taglinePt,
    bodyFontFamily,
    bodyFontWeight,
    renderWidth: width,
  });

  const branding = document.branding;
  const headshotUrl = branding.headshotAssetId
    ? getAssetDataUrl(document, branding.headshotAssetId)
    : null;
  const logoUrl = branding.logoAssetId
    ? getAssetDataUrl(document, branding.logoAssetId)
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
    scale,
    textColor,
    bodyFontFamily,
    bodyFontWeight,
    bodyPt,
    renderWidth: width,
  };

  const showPersonalBrand =
    effective.showHandleIntro && branding.brandType === 'personal';
  const showHandleTop =
    effective.showHandleIntro &&
    (branding.brandType === 'business' ||
      (showPersonalBrand && branding.personal.orientation === 'top'));
  const showHandleBottom =
    showPersonalBrand && branding.personal.orientation === 'bottom';
  const showHandleAvatar = effective.showHandlePersonalAvatar;

  const introCtx = isBookend && bookendLayout
    ? {
        slide,
        document,
        layout: bookendLayout,
        effective,
        width,
        height,
        scale,
        isActive,
        isSelected,
        onSelect,
        textColor,
        accentColor,
        background,
        headingFontFamily,
        headingFontWeight,
        bodyFontFamily,
        bodyFontWeight,
        uppercaseTitles,
        headingPt: fontSizes.bookendTitlePt,
        bodyPt,
        taglinePt,
        chromeColors,
        counterLabel,
        counter,
      }
    : null;

  const middleCtx =
    !isBookend && middleLayout
      ? {
          slide,
          document,
          layout: middleLayout,
          effective,
          width,
          height,
          scale,
          isActive,
          isSelected,
          onSelect,
          textColor,
          accentColor,
          headingFontFamily,
          headingFontWeight,
          bodyFontFamily,
          bodyFontWeight,
          uppercaseTitles,
          titlePt,
          bodyPt,
          counterLabel,
          counter,
          chromeColors,
        }
      : null;

  return (
    <div
      ref={slideRootRef}
      role="button"
      tabIndex={isActive ? -1 : 0}
      aria-label={`Slide: ${richHtmlToPlain(slide.content.title)}`}
      aria-current={isActive ? 'true' : undefined}
      style={{
        width,
        height,
        backgroundColor: background,
        color: textColor,
        ['--slide-accent' as string]: accentColor,
      }}
      onClick={() => {
        if (!isActive) onSelect();
      }}
      onKeyDown={(e) => {
        if (!isActive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'relative flex shrink-0 flex-col overflow-hidden rounded-none shadow-md transition-[box-shadow,border-color] duration-200',
        'border-2 border-border',
        !isActive && 'cursor-pointer',
        isSelected
          ? 'z-10 border-primary ring-4 ring-primary/25'
          : 'z-0 hover:border-primary/40'
      )}
    >
      <SlideBackgroundLayer />
      {!isBookend ? (
        <SlideBackgroundImageLayer document={document} slide={slide} />
      ) : null}

      <div
        ref={contentRootRef}
        className="relative z-10 flex min-h-0 flex-1 flex-col"
      >
      {isBookend && introCtx ? (
        <IntroSlideView {...introCtx} />
      ) : isMiddleImageOnly && middleCtx ? (
        <MiddleImageOnlySlideView {...middleCtx} />
      ) : isMiddleTextImage && middleCtx ? (
        <MiddleTextImageSlideView {...middleCtx} />
      ) : (
        <div
          className={cn('flex min-h-0 flex-1 flex-col', alignClass)}
          style={contentPad.style}
        >
          {showHandleTop ? (
            <SlideHandleBrand
              {...handleBrandProps}
              showAvatar={showHandleAvatar}
              className="shrink-0"
              style={{ marginBottom: Math.max(8, 12 * scale) }}
            />
          ) : null}

          <div className={cn('flex min-h-0 flex-1 flex-col justify-center', alignClass)}>
            <div
              className={cn('flex w-full max-w-full flex-col', alignClass)}
              style={{ gap: textGap }}
            >
              {content.tagline !== undefined && taglineEnabled ? (
                <SlideRichTextField
                  slideId={slide.id}
                  field="tagline"
                  html={taglineHtml}
                  editable={isActive}
                  enabled={taglineEnabled}
                  variant="canvas"
                  textAlign={fieldTextAlign}
                  onCanvasSelect={onSelect}
                  className={taglineTypography.className}
                  style={taglineTypography.style}
                />
              ) : null}

              {counter && counterLabel ? (
                <SlideCounterBadge
                  label={counterLabel}
                  style={counterStyle}
                  scale={scale}
                  fontSize={nameFontSize}
                  colors={chromeColors}
                />
              ) : null}

              {titleEnabled ? (
                <SlideRichTextField
                  slideId={slide.id}
                  field="title"
                  html={titleHtml}
                  editable={isActive}
                  enabled={titleEnabled}
                  variant="canvas"
                  textAlign={fieldTextAlign}
                  onCanvasSelect={onSelect}
                  className={cn('font-bold leading-tight', uppercaseTitles && 'uppercase')}
                  style={{
                    fontSize: ptToThumbnailPx(titlePt, width),
                    fontFamily: fontFamilyStyle(headingFontFamily),
                    fontWeight: headingFontWeight,
                  }}
                />
              ) : null}

              {paragraphEnabled ? (
                <SlideRichTextField
                  slideId={slide.id}
                  field="paragraph"
                  html={paragraphHtml}
                  editable={isActive}
                  enabled={paragraphEnabled}
                  variant="canvas"
                  textAlign={fieldTextAlign}
                  onCanvasSelect={onSelect}
                  className={cn(
                    'leading-relaxed opacity-90',
                    !isActive && 'line-clamp-4'
                  )}
                  style={{
                    fontSize: ptToThumbnailPx(bodyPt, width),
                    fontFamily: fontFamilyStyle(bodyFontFamily),
                    fontWeight: bodyFontWeight,
                  }}
                />
              ) : null}
            </div>
          </div>

          {showHandleBottom ? (
            <SlideHandleBrand
              {...handleBrandProps}
              showAvatar={showHandleAvatar}
              className="mt-auto shrink-0"
              style={{ paddingTop: Math.max(8, 12 * scale) }}
            />
          ) : null}
        </div>
      )}
      </div>
    </div>
  );
}
