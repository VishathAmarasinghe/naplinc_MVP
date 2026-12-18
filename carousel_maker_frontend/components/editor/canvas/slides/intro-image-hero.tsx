'use client';

import { useCallback, useRef, useState } from 'react';
import { computeHeroImageFrameMetrics } from '@/lib/editor/carousel-document/hero-image-frame';
import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import type { HeroImageLayoutConfig } from '@/lib/editor/carousel-document/intro-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { cn } from '@/lib/utils';

export type IntroImageHeroMode = 'overlay' | 'flow';

interface IntroImageHeroProps {
  slideId: string;
  document: CarouselDocument;
  heroImage: HeroImageLayoutConfig;
  slideWidth: number;
  slideHeight: number;
  scale: number;
  isActive: boolean;
  /** When false, image does not capture pointer events (e.g. while editing slide text). */
  interactive?: boolean;
  /** overlay = absolute corner/center on top of text; flow = in document with text (center only) */
  mode?: IntroImageHeroMode;
  className?: string;
}

export function IntroImageHero({
  slideId,
  document,
  heroImage,
  slideWidth,
  slideHeight,
  scale,
  isActive,
  interactive = true,
  mode = 'overlay',
  className,
}: IntroImageHeroProps) {
  const canInteract = isActive && interactive;
  const patchIntroLayout = useCarouselDocumentStore((s) => s.patchIntroLayout);
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [frameVisible, setFrameVisible] = useState(false);
  const url = getAssetDataUrl(document, heroImage.assetId);

  const metrics = computeHeroImageFrameMetrics(heroImage, slideWidth, slideHeight);
  const { frameWidth, frameHeight } = metrics;

  const updateTransform = useCallback(
    (patch: Partial<HeroImageLayoutConfig['transform']>) => {
      patchIntroLayout(slideId, (current) => {
        if (current.variant !== 'image') return current;
        return {
          ...current,
          heroImage: {
            ...current.heroImage,
            transform: { ...current.heroImage.transform, ...patch },
          },
        };
      });
    },
    [patchIntroLayout, slideId]
  );

  const showFrame = frameVisible;

  const onPointerDown = (e: React.PointerEvent) => {
    if (!canInteract) return;
    setFrameVisible(true);
    if (!url) return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      x: heroImage.transform.x,
      y: heroImage.transform.y,
      startX: e.clientX,
      startY: e.clientY,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = (e.clientX - dragRef.current.startX) / scale;
    const dy = (e.clientY - dragRef.current.startY) / scale;
    updateTransform({
      x: dragRef.current.x + dx,
      y: dragRef.current.y + dy,
    });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!canInteract) return;
    e.stopPropagation();
    setFrameVisible(true);
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    const next = Math.min(2, Math.max(0.5, heroImage.transform.scale + delta));
    updateTransform({ scale: next });
  };

  const frameStyle =
    mode === 'flow'
      ? { width: frameWidth, height: frameHeight, maxWidth: '100%' }
      : metrics.style;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg transition-[border-color,background-color] duration-150',
        canInteract ? 'pointer-events-auto' : 'pointer-events-none',
        mode === 'overlay' && 'absolute',
        showFrame && canInteract
          ? 'border border-dashed border-white/40 bg-black/10'
          : 'border border-transparent bg-transparent',
        className
      )}
      style={frameStyle}
      onPointerEnter={() => {
        if (canInteract) setFrameVisible(true);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => {
        onPointerUp();
        if (!dragRef.current) setFrameVisible(false);
      }}
      onWheel={onWheel}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="absolute left-1/2 top-1/2 max-w-none select-none"
          style={{
            transform: `translate(calc(-50% + ${heroImage.transform.x}px), calc(-50% + ${heroImage.transform.y}px)) scale(${heroImage.transform.scale})`,
            transformOrigin: 'center',
            maxHeight: 'none',
            height: frameHeight * 0.9,
            width: 'auto',
            pointerEvents: 'none',
          }}
          draggable={false}
        />
      ) : showFrame ? (
        <div className="flex h-full w-full items-center justify-center px-2 text-center text-[10px] text-muted-foreground">
          Image
        </div>
      ) : null}
    </div>
  );
}
