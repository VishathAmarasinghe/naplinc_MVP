'use client';

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Rows2,
} from 'lucide-react';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import { MiddleSlideImageControls } from '@/components/editor/right-inspector/middle/middle-slide-image-controls';
import { MiddleSlideImageUploadRow } from '@/components/editor/right-inspector/middle/middle-slide-image-upload-row';
import { createImageAssetFromFile } from '@/lib/editor/carousel-document/asset-utils';
import {
  clearMiddleSlideImagePatch,
  type MiddleHorizontalPlacement,
  type MiddleImageOrientation,
  type MiddleSectionImageConfig,
  type MiddleTextImageLayout,
  type MiddleVerticalPlacement,
  patchMiddleSlideImage,
} from '@/lib/editor/carousel-document/middle-layout';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

const ORIENTATION_OPTIONS = [
  { value: 'horizontal' as const, label: 'Horizontal', icon: Rows2 },
  { value: 'vertical' as const, label: 'Vertical', icon: Columns2 },
];

const HORIZONTAL_PLACEMENT_OPTIONS = [
  { value: 'top' as const, label: 'Top', icon: ArrowUp },
  { value: 'bottom' as const, label: 'Bottom', icon: ArrowDown },
];

const VERTICAL_PLACEMENT_OPTIONS = [
  { value: 'left' as const, label: 'Left', icon: ArrowLeft },
  { value: 'right' as const, label: 'Right', icon: ArrowRight },
];

interface MiddleImagePanelProps {
  slideId: string;
  layout: MiddleTextImageLayout;
}

export function MiddleImagePanel({ slideId, layout }: MiddleImagePanelProps) {
  const patchMiddleLayout = useCarouselDocumentStore((s) => s.patchMiddleLayout);
  const document = useCarouselDocumentStore((s) => s.document);
  const upsertAsset = useCarouselDocumentStore((s) => s.upsertAsset);

  const { sectionImage } = layout;
  const imageUrl = sectionImage.assetId
    ? document.assets[sectionImage.assetId]?.dataUrl ?? null
    : null;

  const updateImage = (patch: Parameters<typeof patchMiddleSlideImage>[1]) => {
    patchMiddleLayout(slideId, (current) => patchMiddleSlideImage(current, patch));
  };

  const updateSection = (patch: Partial<MiddleSectionImageConfig>) => {
    patchMiddleLayout(slideId, (current) => {
      if (current.variant !== 'text_image') return current;
      return {
        ...current,
        sectionImage: { ...current.sectionImage, ...patch },
      };
    });
  };

  const placementOptions =
    sectionImage.orientation === 'horizontal'
      ? HORIZONTAL_PLACEMENT_OPTIONS
      : VERTICAL_PLACEMENT_OPTIONS;

  const placementValue =
    sectionImage.orientation === 'horizontal'
      ? (sectionImage.placement === 'top' || sectionImage.placement === 'bottom'
          ? sectionImage.placement
          : 'bottom')
      : sectionImage.placement === 'left' || sectionImage.placement === 'right'
        ? sectionImage.placement
        : 'left';

  return (
    <div className="space-y-3">
      <p className="text-[10px] font-medium text-muted-foreground">Image</p>
      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
        <MiddleSlideImageUploadRow
          hasImage={Boolean(imageUrl)}
          onFileSelected={async (file) => {
            const asset = await createImageAssetFromFile(file, 'middle-section');
            upsertAsset(asset);
            updateImage({ assetId: asset.id });
          }}
          onRemove={() => updateImage(clearMiddleSlideImagePatch())}
        />

        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">Orientation</p>
          <IconToggleRow
            showLabel
            options={ORIENTATION_OPTIONS}
            value={sectionImage.orientation}
            onChange={(orientation: MiddleImageOrientation) => {
              const placement =
                orientation === 'horizontal'
                  ? sectionImage.placement === 'top' ||
                    sectionImage.placement === 'bottom'
                    ? sectionImage.placement
                    : 'bottom'
                  : sectionImage.placement === 'left' ||
                      sectionImage.placement === 'right'
                    ? sectionImage.placement
                    : 'left';
              updateSection({ orientation, placement });
            }}
          />
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">
            {sectionImage.orientation === 'horizontal' ? 'Vertical band' : 'Horizontal band'}
          </p>
          <IconToggleRow
            showLabel
            options={placementOptions}
            value={placementValue}
            onChange={(placement: MiddleHorizontalPlacement | MiddleVerticalPlacement) =>
              updateSection({ placement })
            }
          />
        </div>

        <MiddleSlideImageControls
          image={sectionImage}
          onUpdate={updateImage}
          gapHelpText="Gap off spreads the image to the slide edges on the outer sides of the image section. Drag and scroll on the canvas to pan and zoom."
        />
      </div>
    </div>
  );
}
