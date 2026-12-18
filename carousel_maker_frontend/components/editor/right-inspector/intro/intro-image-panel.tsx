'use client';

import { useRef } from 'react';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp } from 'lucide-react';
import { createImageAssetFromFile } from '@/lib/editor/carousel-document/asset-utils';
import { getHeroImageVertical } from '@/lib/editor/carousel-document/hero-image-frame';
import type { IntroImageLayout } from '@/lib/editor/carousel-document/intro-layout';
import {
  DEFAULT_IMAGE_TRANSFORM,
  type HeroImageVertical,
  type ImageSide,
} from '@/lib/editor/carousel-document/intro-layout';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

const VERTICAL_OPTIONS = [
  { value: 'top' as const, label: 'Top', icon: ArrowUp },
  { value: 'bottom' as const, label: 'Bottom', icon: ArrowDown },
];

const SIDE_OPTIONS = [
  { value: 'left' as const, label: 'Left', icon: AlignLeft },
  { value: 'center' as const, label: 'Center', icon: AlignCenter },
  { value: 'right' as const, label: 'Right', icon: AlignRight },
];

interface IntroImagePanelProps {
  slideId: string;
  layout: IntroImageLayout;
}

export function IntroImagePanel({ slideId, layout }: IntroImagePanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const patchIntroLayout = useCarouselDocumentStore((s) => s.patchIntroLayout);
  const document = useCarouselDocumentStore((s) => s.document);
  const upsertAsset = useCarouselDocumentStore((s) => s.upsertAsset);

  const { heroImage } = layout;
  const vertical = getHeroImageVertical(heroImage);
  const imageUrl = heroImage.assetId
    ? document.assets[heroImage.assetId]?.dataUrl ?? null
    : null;

  const updateHero = (patch: Partial<typeof heroImage>) => {
    patchIntroLayout(slideId, (current) => {
      if (current.variant !== 'image') return current;
      return { ...current, heroImage: { ...current.heroImage, ...patch } };
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-[10px] font-medium text-muted-foreground">Image</p>
      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
        <p className="text-[10px] text-muted-foreground">
          Top or bottom with left, center, or right. Center uses a wide band; corners use a
          smaller frame. Drag and zoom on the canvas.
        </p>
        <button
          type="button"
          className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-xs"
          onClick={() => inputRef.current?.click()}
        >
          {imageUrl ? 'Replace image' : 'Upload image'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const asset = await createImageAssetFromFile(file, 'intro-hero');
            upsertAsset(asset);
            updateHero({ assetId: asset.id });
            e.target.value = '';
          }}
        />

        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">Vertical</p>
          <IconToggleRow
            showLabel
            options={VERTICAL_OPTIONS}
            value={vertical}
            onChange={(v: HeroImageVertical) => updateHero({ vertical: v })}
          />
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">Horizontal</p>
          <IconToggleRow
            showLabel
            options={SIDE_OPTIONS}
            value={heroImage.side}
            onChange={(side: ImageSide) => updateHero({ side })}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span>Zoom</span>
            <span className="tabular-nums">{Math.round(heroImage.transform.scale * 100)}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={200}
            value={Math.round(heroImage.transform.scale * 100)}
            onChange={(e) =>
              updateHero({
                transform: {
                  ...heroImage.transform,
                  scale: Number(e.target.value) / 100,
                },
              })
            }
            className="h-1.5 w-full accent-primary"
          />
        </div>

        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground"
          onClick={() => updateHero({ transform: { ...DEFAULT_IMAGE_TRANSFORM } })}
        >
          Reset pan and zoom
        </button>
      </div>
    </div>
  );
}
