'use client';

import { SlideCounterBadge } from '@/components/editor/canvas/slide-chrome-elements';
import { SlideRichTextField } from '@/components/editor/text-editing/slide-rich-text-field';
import {
  getSlideFieldHtml,
  isSlideTextFieldEnabled,
} from '@/lib/editor/slide-text';
import {
  getSlideTextAlignClasses,
  ptToThumbnailPx,
} from '@/lib/editor/slide-typography';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import { cn } from '@/lib/utils';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import type { MiddleSlideRenderContext } from '@/components/editor/canvas/slides/middle-slide-types';

interface MiddleSlideTextBlockProps {
  ctx: MiddleSlideRenderContext;
  /** Force fields to fill and wrap inside the text column (text+image layouts). */
  constrainToColumn?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function MiddleSlideTextBlock({
  ctx,
  constrainToColumn = false,
  className,
  style,
}: MiddleSlideTextBlockProps) {
  const counterStyle = useSlideChromeStore((s) => s.counter);
  const { slide, effective, width, scale, isActive, onSelect } = ctx;
  const { content } = slide;

  const titleEnabled = isSlideTextFieldEnabled(content, 'title');
  const paragraphEnabled = isSlideTextFieldEnabled(content, 'paragraph');
  const alignClass = getSlideTextAlignClasses(effective.textAlign);
  const fieldTextAlign = effective.textAlign;
  const textGap = Math.max(6, 8 * ctx.scale);
  const nameFontSize = ptToThumbnailPx(ctx.bodyPt, width);
  const canvasWidth = constrainToColumn ? 'full' : 'fit';

  return (
    <div
      className={cn(
        'flex min-h-0 w-full max-w-full flex-col justify-center',
        constrainToColumn ? 'h-full min-w-0 flex-1' : 'overflow-hidden',
        alignClass,
        className
      )}
      style={style}
    >
      <div
        className={cn(
          'flex w-full min-w-0 max-w-full flex-col',
          constrainToColumn && 'break-words [overflow-wrap:anywhere]',
          alignClass
        )}
        style={{ gap: textGap }}
      >
        {ctx.counter && ctx.counterLabel ? (
          <SlideCounterBadge
            label={ctx.counterLabel}
            style={counterStyle}
            scale={scale}
            fontSize={nameFontSize}
            colors={ctx.chromeColors}
          />
        ) : null}

        {titleEnabled ? (
          <SlideRichTextField
            slideId={slide.id}
            field="title"
            html={getSlideFieldHtml(content, 'title')}
            editable={isActive}
            enabled={titleEnabled}
            variant="canvas"
            canvasWidth={canvasWidth}
            containOutline={constrainToColumn}
            textAlign={fieldTextAlign}
            onCanvasSelect={onSelect}
            className={cn('font-bold leading-tight', ctx.uppercaseTitles && 'uppercase')}
            style={{
              fontSize: ptToThumbnailPx(ctx.titlePt, width),
              fontFamily: fontFamilyStyle(ctx.headingFontFamily),
              fontWeight: ctx.headingFontWeight,
            }}
          />
        ) : null}

        {paragraphEnabled ? (
          <SlideRichTextField
            slideId={slide.id}
            field="paragraph"
            html={getSlideFieldHtml(content, 'paragraph')}
            editable={isActive}
            enabled={paragraphEnabled}
            variant="canvas"
            canvasWidth={canvasWidth}
            containOutline={constrainToColumn}
            textAlign={fieldTextAlign}
            onCanvasSelect={onSelect}
            className={cn('leading-relaxed opacity-90', !isActive && 'line-clamp-4')}
            style={{
              fontSize: ptToThumbnailPx(ctx.bodyPt, width),
              fontFamily: fontFamilyStyle(ctx.bodyFontFamily),
              fontWeight: ctx.bodyFontWeight,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
