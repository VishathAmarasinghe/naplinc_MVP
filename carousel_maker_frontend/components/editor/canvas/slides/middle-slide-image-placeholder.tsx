'use client';

import { ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MiddleSlideImagePlaceholderProps {
  holderWidth: number;
  holderHeight: number;
  rounded?: boolean;
  className?: string;
}

export function MiddleSlideImagePlaceholder({
  holderWidth,
  holderHeight,
  rounded = false,
  className,
}: MiddleSlideImagePlaceholderProps) {
  const iconSize = Math.max(
    20,
    Math.min(56, Math.round(Math.min(holderWidth, holderHeight) * 0.22))
  );

  return (
    <div
      className={cn(
        'flex h-full w-full flex-col items-center justify-center border border-dashed border-white/40 bg-black/10',
        rounded && 'rounded-lg',
        className
      )}
      aria-hidden
    >
      <ImageIcon
        className="text-white/45"
        style={{ width: iconSize, height: iconSize }}
        strokeWidth={1.5}
      />
    </div>
  );
}
