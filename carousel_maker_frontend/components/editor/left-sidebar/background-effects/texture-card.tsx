'use client';

import type { CarouselTexture } from '@/lib/textures';
import {
  buildTexturePreviewOverlayStyle,
  buildTexturePreviewStyle,
} from '@/lib/textures';
import {
  getTextureDefaultOpacity,
  resolveTextureForegroundColor,
} from '@/lib/textures/catalog';
import { cn } from '@/lib/utils';
import { useSlideThemeStore } from '@/store/slide-theme-store';

interface TextureCardProps {
  texture: CarouselTexture;
  selected: boolean;
  onSelect: () => void;
}

export function TextureCard({ texture, selected, onSelect }: TextureCardProps) {
  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  const previewOpacity = getTextureDefaultOpacity(texture);
  const foreground = resolveTextureForegroundColor(
    texture,
    background,
    textColor,
    accentColor,
    null
  );

  const baseStyle = buildTexturePreviewStyle(texture, background, foreground, previewOpacity);
  const overlayStyle = buildTexturePreviewOverlayStyle(texture, foreground, previewOpacity);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <div
        className={cn(
          'relative aspect-[4/5] w-full min-h-[140px] overflow-hidden rounded-xl border border-border/60 shadow-sm transition-shadow',
          selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'group-hover:shadow-md'
        )}
        style={baseStyle}
        aria-hidden
      >
        <div className="absolute inset-0" style={overlayStyle} />
      </div>
      <span className="line-clamp-2 text-center text-xs font-medium leading-snug text-foreground">
        {texture.name}
      </span>
    </button>
  );
}
