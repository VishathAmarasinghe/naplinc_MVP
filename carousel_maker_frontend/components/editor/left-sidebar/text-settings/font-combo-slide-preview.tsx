'use client';

import { useEffect, useRef, useState } from 'react';
import { getCanvasFormat } from '@/lib/editor/canvas-format';
import { ptToDesignPx, TAGLINE_FIELD_CLASS } from '@/lib/editor/slide-typography';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import { cn } from '@/lib/utils';
import { useSlideFontSizes } from '@/hooks/use-slide-font-sizes';
import { SlideBackgroundLayer } from '@/components/editor/canvas/slide-background-layer';
import { useEditorStore } from '@/store/editor-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

const DESIGN_WIDTH = 1080;

interface FontComboSlidePreviewProps {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  className?: string;
}

/** Mini carousel slide preview using active palette + canvas aspect ratio. */
export function FontComboSlidePreview({
  headingFontFamily,
  headingFontWeight,
  bodyFontFamily,
  bodyFontWeight,
  className,
}: FontComboSlidePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);

  const canvasFormatId = useEditorStore((s) => s.canvasFormatId);
  const format = getCanvasFormat(canvasFormatId);
  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const textAlign = useSlideTypographyStore((s) => s.textAlign);
  const { bookendTitlePt, bodyPt, taglinePt } = useSlideFontSizes();

  const alignItems =
    textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start';
  const textAlignStyle =
    textAlign === 'center' ? 'center' : textAlign === 'right' ? 'right' : 'left';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / DESIGN_WIDTH);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const designHeight = DESIGN_WIDTH / format.aspectRatio;

  return (
    <div
      ref={containerRef}
      className={cn('relative w-full overflow-hidden', className)}
      style={{
        aspectRatio: `${format.designWidth} / ${format.designHeight}`,
        backgroundColor: background,
        color: textColor,
      }}
    >
      <SlideBackgroundLayer />
      <div
        className="absolute top-0 left-0 z-10 flex flex-col justify-center"
        style={{
          width: DESIGN_WIDTH,
          height: designHeight,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          padding: 48,
          boxSizing: 'border-box',
          color: textColor,
          alignItems,
          textAlign: textAlignStyle,
        }}
      >
        <p
          className={cn('max-w-[92%]', TAGLINE_FIELD_CLASS)}
          style={{
            fontSize: ptToDesignPx(taglinePt),
            marginBottom: 16,
            fontFamily: fontFamilyStyle(bodyFontFamily),
            fontWeight: bodyFontWeight,
          }}
        >
          And you will read this last
        </p>
        <h3
          className="max-w-[94%] font-bold leading-tight"
          style={{
            fontSize: ptToDesignPx(bookendTitlePt),
            fontFamily: fontFamilyStyle(headingFontFamily),
            fontWeight: headingFontWeight,
          }}
        >
          You will read this first
        </h3>
        <p
          className="mt-6 max-w-[90%] leading-relaxed opacity-90"
          style={{
            fontSize: ptToDesignPx(bodyPt),
            fontFamily: fontFamilyStyle(bodyFontFamily),
            fontWeight: bodyFontWeight,
          }}
        >
          Then you will read this
        </p>
      </div>
    </div>
  );
}
