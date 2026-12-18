'use client';

import { createImageAssetFromFile } from '@/lib/editor/carousel-document/asset-utils';
import {
  clearMiddleSlideImagePatch,
  type MiddleImageOnlyLayout,
  patchMiddleSlideImage,
} from '@/lib/editor/carousel-document/middle-layout';
import { MiddleSlideImageControls } from '@/components/editor/right-inspector/middle/middle-slide-image-controls';
import { MiddleSlideImageUploadRow } from '@/components/editor/right-inspector/middle/middle-slide-image-upload-row';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

interface MiddleFullImagePanelProps {
  slideId: string;
  layout: MiddleImageOnlyLayout;
}

export function MiddleFullImagePanel({ slideId, layout }: MiddleFullImagePanelProps) {
  const patchMiddleLayout = useCarouselDocumentStore((s) => s.patchMiddleLayout);
  const document = useCarouselDocumentStore((s) => s.document);
  const upsertAsset = useCarouselDocumentStore((s) => s.upsertAsset);

  const { fullImage } = layout;
  const imageUrl = fullImage.assetId
    ? (document.assets[fullImage.assetId]?.dataUrl ?? null)
    : null;

  const updateImage = (patch: Parameters<typeof patchMiddleSlideImage>[1]) => {
    patchMiddleLayout(slideId, (current) => patchMiddleSlideImage(current, patch));
  };

  const handleUpload = async (file: File) => {
    const asset = await createImageAssetFromFile(file, 'middle-full');
    upsertAsset(asset);
    updateImage({ assetId: asset.id });
  };

  const handleRemove = () => {
    updateImage(clearMiddleSlideImagePatch());
  };

  return (
    <div className="space-y-3">
      <p className="text-[10px] font-medium text-muted-foreground">Image</p>
      <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
        <MiddleSlideImageUploadRow
          hasImage={Boolean(imageUrl)}
          onFileSelected={handleUpload}
          onRemove={handleRemove}
        />

        <MiddleSlideImageControls
          image={fullImage}
          onUpdate={updateImage}
          gapHelpText="Gap off fills the slide edge to edge. Drag and scroll on the canvas to pan and zoom."
        />
      </div>
    </div>
  );
}
