'use client';

import { useCallback, useRef, useState } from 'react';
import { MiddleSlideImagePlaceholder } from '@/components/editor/canvas/slides/middle-slide-image-placeholder';
import { getAssetDataUrl } from '@/lib/editor/layout-engine';
import type {
  MiddleImageFitMode,
  MiddleSlideImageConfig,
} from '@/lib/editor/carousel-document/middle-layout';
import { patchMiddleSlideImage } from '@/lib/editor/carousel-document/middle-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { cn } from '@/lib/utils';

interface MiddleSlideImageProps {
  slideId: string;
  document: CarouselDocument;
  image: MiddleSlideImageConfig;
  holderWidth: number;
  holderHeight: number;
  holderStyle?: React.CSSProperties;
  scale: number;
  isActive: boolean;
  interactive?: boolean;
  /** Rounded holder when border gap is on (split layouts). */
  roundedHolder?: boolean;
  className?: string;
}

function imageBaseStyle(
  fitMode: MiddleImageFitMode,
  holderWidth: number,
  holderHeight: number
): React.CSSProperties {
  if (fitMode === 'fill') {
    return {
      width: holderWidth,
      height: holderHeight,
      objectFit: 'cover',
    };
  }
  return {
    maxWidth: holderWidth,
    maxHeight: holderHeight,
    width: 'auto',
    height: 'auto',
    objectFit: 'contain',
  };
}

export function MiddleSlideImage({
  slideId,
  document,
  image,
  holderWidth,
  holderHeight,
  holderStyle,
  scale,
  isActive,
  interactive = true,
  roundedHolder = false,
  className,
}: MiddleSlideImageProps) {
  const canInteract = isActive && interactive;
  const patchMiddleLayout = useCarouselDocumentStore((s) => s.patchMiddleLayout);
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(
    null
  );
  const [frameVisible, setFrameVisible] = useState(false);
  const url = getAssetDataUrl(document, image.assetId);
  const isEmpty = !url;
  const rounded = roundedHolder && image.borderGap;

  const updateTransform = useCallback(
    (patch: Partial<MiddleSlideImageConfig['transform']>) => {
      patchMiddleLayout(slideId, (current) =>
        patchMiddleSlideImage(current, {
          transform: { ...image.transform, ...patch },
        })
      );
    },
    [patchMiddleLayout, slideId, image.transform]
  );

  const showEditFrame = frameVisible && canInteract && !isEmpty;

  const onPointerDown = (e: React.PointerEvent) => {
    if (!canInteract) return;
    if (!isEmpty) setFrameVisible(true);
    if (!url) return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      x: image.transform.x,
      y: image.transform.y,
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
    if (!canInteract || isEmpty) return;
    e.stopPropagation();
    setFrameVisible(true);
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    const next = Math.min(2, Math.max(0.5, image.transform.scale + delta));
    updateTransform({ scale: next });
  };

  const transform = image.transform;

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden',
        canInteract ? 'pointer-events-auto' : 'pointer-events-none',
        showEditFrame
          ? 'border border-dashed border-white/40 bg-black/10'
          : isEmpty
            ? 'border border-transparent bg-transparent'
            : image.borderGap || roundedHolder
              ? 'border border-transparent'
              : '',
        rounded && !isEmpty && 'rounded-lg',
        className
      )}
      style={{ ...holderStyle, width: holderWidth, height: holderHeight }}
      onPointerEnter={() => {
        if (canInteract && !isEmpty) setFrameVisible(true);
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
            ...imageBaseStyle(image.fitMode, holderWidth, holderHeight),
            transform: `translate(calc(-50% + ${transform.x}px), calc(-50% + ${transform.y}px)) scale(${transform.scale})`,
            transformOrigin: 'center',
            pointerEvents: 'none',
          }}
          draggable={false}
        />
      ) : (
        <MiddleSlideImagePlaceholder
          holderWidth={holderWidth}
          holderHeight={holderHeight}
          rounded={rounded || roundedHolder}
          className={cn(image.borderGap && roundedHolder && 'rounded-lg')}
        />
      )}
    </div>
  );
}
