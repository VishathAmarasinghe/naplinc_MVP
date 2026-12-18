'use client';

import { useRef } from 'react';
import { Input } from '@/components/ui/input';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import { PanelBottom, PanelTop, Square, Circle } from 'lucide-react';
import { createImageAssetFromFile } from '@/lib/editor/carousel-document/asset-utils';
import type { IntroHeadshotLayout } from '@/lib/editor/carousel-document/intro-layout';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { applyDocumentToLegacyStores } from '@/lib/editor/carousel-document/to-legacy-stores';

const POSITION_OPTIONS = [
  { value: 'above_content' as const, label: 'Above content', icon: PanelTop },
  { value: 'below_content' as const, label: 'Below content', icon: PanelBottom },
];

const SHAPE_OPTIONS = [
  { value: 'circle' as const, label: 'Circle', icon: Circle },
  { value: 'square' as const, label: 'Square', icon: Square },
];

interface IntroHeadshotPanelProps {
  slideId: string;
  layout: IntroHeadshotLayout;
}

export function IntroHeadshotPanel({ slideId, layout }: IntroHeadshotPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const patchIntroLayout = useCarouselDocumentStore((s) => s.patchIntroLayout);
  const document = useCarouselDocumentStore((s) => s.document);
  const upsertAsset = useCarouselDocumentStore((s) => s.upsertAsset);
  const removeAsset = useCarouselDocumentStore((s) => s.removeAsset);

  const { headshot } = layout;
  const imageUrl = headshot.assetId
    ? document.assets[headshot.assetId]?.dataUrl ?? null
    : null;

  const updateHeadshot = (patch: Partial<typeof headshot>) => {
    patchIntroLayout(slideId, (current) => {
      if (current.variant !== 'headshot') return current;
      return { ...current, headshot: { ...current.headshot, ...patch } };
    });
  };

  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <p className="text-[10px] text-muted-foreground">
        Headshot on this slide replaces the Handle Intro avatar while active.
      </p>
      <button
        type="button"
        className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-xs"
        onClick={() => inputRef.current?.click()}
      >
        {imageUrl ? 'Replace headshot' : 'Upload headshot'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const asset = await createImageAssetFromFile(file, 'intro-headshot');
          upsertAsset(asset);
          updateHeadshot({ assetId: asset.id });
          const doc = useCarouselDocumentStore.getState().document;
          useCarouselDocumentStore.getState().patchDocument({
            branding: { ...doc.branding, headshotAssetId: asset.id },
          });
          applyDocumentToLegacyStores(useCarouselDocumentStore.getState().document);
          e.target.value = '';
        }}
      />
      {imageUrl ? (
        <div className="mx-auto h-20 w-20 overflow-hidden rounded-full border-2 border-border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="" className="h-full w-full object-cover" />
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Position</p>
        <IconToggleRow
          options={POSITION_OPTIONS}
          value={headshot.position}
          onChange={(position) => updateHeadshot({ position })}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span>Size</span>
          <span className="tabular-nums">{headshot.sizePercent}%</span>
        </div>
        <input
          type="range"
          min={40}
          max={160}
          value={headshot.sizePercent}
          onChange={(e) => updateHeadshot({ sizePercent: Number(e.target.value) })}
          className="h-1.5 w-full accent-primary"
        />
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Shape</p>
        <IconToggleRow
          options={SHAPE_OPTIONS}
          value={headshot.shape}
          onChange={(shape) => updateHeadshot({ shape })}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] text-muted-foreground">Border color</label>
          <Input
            type="color"
            value={headshot.borderColor}
            onChange={(e) => updateHeadshot({ borderColor: e.target.value })}
            className="h-8 w-full cursor-pointer p-0"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] text-muted-foreground">Border width</label>
          <Input
            type="number"
            min={0}
            max={12}
            value={headshot.borderWidth}
            onChange={(e) => updateHeadshot({ borderWidth: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span>Border radius</span>
          <span className="tabular-nums">{headshot.borderRadius}px</span>
        </div>
        <input
          type="range"
          min={0}
          max={48}
          disabled={headshot.shape === 'circle'}
          value={headshot.shape === 'circle' ? 9999 : headshot.borderRadius}
          onChange={(e) => updateHeadshot({ borderRadius: Number(e.target.value) })}
          className="h-1.5 w-full accent-primary disabled:opacity-40"
        />
      </div>
    </div>
  );
}
