'use client';

import { useRef } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { createImageAssetFromFile } from '@/lib/editor/carousel-document/asset-utils';
import type { BackgroundImageConfig } from '@/lib/editor/carousel-document/intro-layout';
import { DEFAULT_BACKGROUND_IMAGE } from '@/lib/editor/carousel-document/intro-layout';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

interface IntroBackgroundImageFieldProps {
  slideId: string;
  config: BackgroundImageConfig;
  onChange: (patch: Partial<BackgroundImageConfig>) => void;
}

export function IntroBackgroundImageField({
  slideId,
  config,
  onChange,
}: IntroBackgroundImageFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const document = useCarouselDocumentStore((s) => s.document);
  const applyToAll = useCarouselDocumentStore((s) => s.applyBackgroundToAllSlides);
  const upsertAsset = useCarouselDocumentStore((s) => s.upsertAsset);
  const removeAsset = useCarouselDocumentStore((s) => s.removeAsset);

  const imageUrl = config.assetId ? document.assets[config.assetId]?.dataUrl ?? null : null;

  return (
    <div className="space-y-3">
      <p className="text-[10px] font-medium text-muted-foreground">Background image</p>
      <button
        type="button"
        className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary/40"
        onClick={() => inputRef.current?.click()}
      >
        {imageUrl ? 'Replace background image' : 'Upload background image'}
      </button>
      {imageUrl ? (
        <button
          type="button"
          className="text-xs text-destructive hover:underline"
          onClick={() => {
            if (config.assetId) removeAsset(config.assetId);
            onChange({ assetId: null });
          }}
        >
          Remove background
        </button>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const asset = await createImageAssetFromFile(file, 'bg');
          upsertAsset(asset);
          onChange({ assetId: asset.id });
          e.target.value = '';
        }}
      />
      {imageUrl ? (
        <div className="overflow-hidden rounded-lg border border-border bg-muted/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="" className="h-24 w-full object-cover" />
        </div>
      ) : null}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`bg-opacity-${slideId}`} className="text-xs font-medium">
            Opacity
          </label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {Math.round(config.opacity * 100)}%
          </span>
        </div>
        <input
          id={`bg-opacity-${slideId}`}
          type="range"
          min={0}
          max={100}
          value={Math.round(config.opacity * 100)}
          onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
          className="h-1.5 w-full accent-primary"
        />
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-xs">
        <Checkbox
          checked={config.scope === 'document'}
          onCheckedChange={(checked) => {
            const scope = checked === true ? 'document' : 'slide';
            onChange({ scope });
            if (scope === 'document') applyToAll(slideId);
          }}
        />
        <span>Apply background to all slides</span>
      </label>
    </div>
  );
}

export function defaultBackgroundConfig(): BackgroundImageConfig {
  return { ...DEFAULT_BACKGROUND_IMAGE };
}
