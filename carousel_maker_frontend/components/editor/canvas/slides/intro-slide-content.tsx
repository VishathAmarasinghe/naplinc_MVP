'use client';

import { SlideCounterBadge } from '@/components/editor/canvas/slide-chrome-elements';
import { SlideRichTextField } from '@/components/editor/text-editing/slide-rich-text-field';
import {
  getSlideFieldHtml,
  isSlideTextFieldEnabled,
} from '@/lib/editor/slide-text';
import {
  getSlideTextAlignClasses,
  getTaglineFieldTypography,
  ptToThumbnailPx,
} from '@/lib/editor/slide-typography';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import { cn } from '@/lib/utils';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import type { IntroSlideRenderContext } from '@/components/editor/canvas/slides/intro-slide-types';

interface IntroSlideContentProps extends IntroSlideRenderContext {
  className?: string;
  style?: React.CSSProperties;
  /** Swipe / in-flow indicator above tagline (before_content placement). */
  beforeTagline?: React.ReactNode;
  afterParagraph?: React.ReactNode;
}

export function IntroSlideContent({
  slide,
  effective,
  width,
  scale,
  isActive,
  onSelect,
  bodyFontFamily,
  bodyFontWeight,
  headingFontFamily,
  headingFontWeight,
  uppercaseTitles,
  headingPt,
  bodyPt,
  taglinePt,
  chromeColors,
  counterLabel,
  counter,
  className,
  style,
  beforeTagline,
  afterParagraph,
}: IntroSlideContentProps) {
  const counterStyle = useSlideChromeStore((s) => s.counter);
  const { content } = slide;
  const nameFontSize = ptToThumbnailPx(taglinePt, width);
  const textGap = Math.max(6, 8 * scale);

  const alignClass = getSlideTextAlignClasses(effective.textAlign);
  const fieldTextAlign = effective.textAlign;

  const taglineEnabled =
    content.tagline !== undefined && isSlideTextFieldEnabled(content, 'tagline');
  const titleEnabled = isSlideTextFieldEnabled(content, 'title');
  const paragraphEnabled = isSlideTextFieldEnabled(content, 'paragraph');

  const taglineTypography = getTaglineFieldTypography({
    taglinePt,
    bodyFontFamily,
    bodyFontWeight,
    renderWidth: width,
  });

  return (
    <div
      className={cn('flex w-full max-w-full flex-col', alignClass, className)}
      style={{ gap: textGap, ...style }}
    >
      {beforeTagline ? (
        <div
          className="w-full"
          style={{ marginBottom: Math.max(8, 10 * scale) }}
        >
          {beforeTagline}
        </div>
      ) : null}

      {content.tagline !== undefined && taglineEnabled ? (
        <SlideRichTextField
          slideId={slide.id}
          field="tagline"
          html={content.tagline ?? ''}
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
          html={content.title}
          editable={isActive}
          enabled={titleEnabled}
          variant="canvas"
          textAlign={fieldTextAlign}
          onCanvasSelect={onSelect}
          className={cn('font-bold leading-tight', uppercaseTitles && 'uppercase')}
          style={{
            fontSize: ptToThumbnailPx(headingPt, width),
            fontFamily: fontFamilyStyle(headingFontFamily),
            fontWeight: headingFontWeight,
          }}
        />
      ) : null}

      {paragraphEnabled ? (
        <SlideRichTextField
          slideId={slide.id}
          field="paragraph"
          html={content.paragraph}
          editable={isActive}
          enabled={paragraphEnabled}
          variant="canvas"
          textAlign={fieldTextAlign}
          onCanvasSelect={onSelect}
          className={cn('leading-relaxed opacity-90', !isActive && 'line-clamp-4')}
          style={{
            fontSize: ptToThumbnailPx(bodyPt, width),
            fontFamily: fontFamilyStyle(bodyFontFamily),
            fontWeight: bodyFontWeight,
          }}
        />
      ) : null}

      {afterParagraph}
    </div>
  );
}

export function useIntroSwipeLabel(slide: IntroSlideRenderContext['slide']) {
  const swipeLabelEnabled = isSlideTextFieldEnabled(slide.content, 'swipeLabel');
  const swipeLabelHtml = getSlideFieldHtml(slide.content, 'swipeLabel');
  return { swipeLabelEnabled, swipeLabelHtml };
}
