'use client';

import {
  buildChromeSurfaceStyle,
  buildCornerDimensions,
  buildCounterDimensions,
  type ChromeColorPair,
} from '@/lib/editor/build-chrome-style';
import type { CornerElementStyle, CounterStyle } from '@/lib/editor/slide-chrome';
import { SlideRichTextField } from '@/components/editor/text-editing/slide-rich-text-field';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import { cn } from '@/lib/utils';

interface SlideCounterBadgeProps {
  label: string;
  style: CounterStyle;
  scale: number;
  fontSize: number;
  colors: ChromeColorPair;
}

export function SlideCounterBadge({
  label,
  style,
  scale,
  fontSize,
  colors,
}: SlideCounterBadgeProps) {
  const surfaceStyle = buildChromeSurfaceStyle(
    style.fill,
    style.shape,
    style.borderRadius,
    scale,
    colors
  );
  const dimensions = buildCounterDimensions(style.shape, scale);

  return (
    <span
      className={cn(
        'mb-2 inline-flex shrink-0 items-center justify-center font-semibold leading-none',
        style.shape === 'circle' && 'rounded-full'
      )}
      style={{
        ...surfaceStyle,
        ...dimensions,
        fontSize,
      }}
      aria-hidden
    >
      {label}
    </span>
  );
}

interface SlideCornerElementProps {
  elementStyle: CornerElementStyle;
  scale: number;
  colors: ChromeColorPair;
  slideId: string;
  swipeHtml: string;
  swipeEnabled: boolean;
  editable: boolean;
  fontSize: number;
  bodyFontFamily: string;
  bodyFontWeight: string;
  onCanvasSelect?: () => void;
}

/** Rectangular corner badge with swipe label text inside. */
export function SlideCornerElement({
  elementStyle,
  scale,
  colors,
  slideId,
  swipeHtml,
  swipeEnabled,
  editable,
  fontSize,
  bodyFontFamily,
  bodyFontWeight,
  onCanvasSelect,
}: SlideCornerElementProps) {
  if (!elementStyle.enabled) return null;

  const surfaceStyle = buildChromeSurfaceStyle(
    elementStyle.fill,
    'rectangle',
    elementStyle.borderRadius,
    scale,
    colors
  );
  const dimensions = buildCornerDimensions(scale);

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center whitespace-nowrap"
      style={{
        ...surfaceStyle,
        ...dimensions,
        fontSize,
        width: 'max-content',
      }}
    >
      {swipeEnabled ? (
        <SlideRichTextField
          slideId={slideId}
          field="swipeLabel"
          html={swipeHtml}
          editable={editable}
          enabled={swipeEnabled}
          variant="canvas"
          onCanvasSelect={onCanvasSelect}
          className="whitespace-nowrap !break-normal text-center font-medium !outline-none hover:opacity-90 px-0 py-0"
          style={{
            fontSize,
            fontFamily: fontFamilyStyle(bodyFontFamily),
            fontWeight: bodyFontWeight,
            color: colors.text,
          }}
        />
      ) : (
        <span className="opacity-40" aria-hidden>
          &nbsp;
        </span>
      )}
    </span>
  );
}
