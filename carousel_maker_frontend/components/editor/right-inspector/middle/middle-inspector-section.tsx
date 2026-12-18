'use client';

import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { SlideInspectorTextField } from '@/components/editor/right-inspector/slide-inspector-text-field';
import { MiddleFullImagePanel } from '@/components/editor/right-inspector/middle/middle-full-image-panel';
import { MiddleImagePanel } from '@/components/editor/right-inspector/middle/middle-image-panel';
import { MiddleLayoutTabs } from '@/components/editor/right-inspector/middle/middle-layout-tabs';
import { getMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import {
  isMiddleSlideCounterVisible,
  middleLayoutVariantFromType,
  type MiddleLayoutVariant,
} from '@/lib/editor/middle-slide';
import type { EditorSlide } from '@/lib/editor/types';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

interface MiddleInspectorSectionProps {
  slide: EditorSlide;
}

export function MiddleInspectorSection({ slide }: MiddleInspectorSectionProps) {
  const setMiddleVariant = useCarouselDocumentStore((s) => s.setMiddleVariant);
  const patchSlideContent = useCarouselDocumentStore((s) => s.patchSlideContent);

  const variant = middleLayoutVariantFromType(slide.type);
  const layout = getMiddleLayout(slide);
  const isImageOnly = variant === 'image';
  const counterVisible = isMiddleSlideCounterVisible(slide);
  const hideCounterId = `${slide.id}-hide-counter`;

  return (
    <div className="space-y-4">
      <MiddleLayoutTabs
        value={variant}
        onChange={(v: MiddleLayoutVariant) => setMiddleVariant(slide.id, v)}
      />

      {!isImageOnly ? (
        <>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <label
                htmlFor={hideCounterId}
                className="text-xs font-medium text-foreground"
              >
                Hide counter
              </label>
              <p className="text-[10px] text-muted-foreground">
                Later slides renumber when this slide&apos;s counter is hidden.
              </p>
            </div>
            <Switch
              id={hideCounterId}
              size="sm"
              checked={!counterVisible}
              onCheckedChange={(hide) =>
                patchSlideContent(slide.id, { showCounter: !hide })
              }
              aria-label="Hide slide counter"
            />
          </div>
        </>
      ) : null}

      {variant === 'text_image' && layout.variant === 'text_image' ? (
        <>
          <Separator />
          <MiddleImagePanel slideId={slide.id} layout={layout} />
        </>
      ) : null}

      {variant === 'image' && layout.variant === 'image' ? (
        <>
          <Separator />
          <MiddleFullImagePanel slideId={slide.id} layout={layout} />
          <p className="text-[10px] text-muted-foreground">
            Image-only slides do not show a counter. Following slides renumber
            automatically.
          </p>
        </>
      ) : null}

      {!isImageOnly ? (
        <>
          <Separator />
          <div className="space-y-3">
            <p className="text-[10px] font-medium text-muted-foreground">Content</p>
            <SlideInspectorTextField
              slideId={slide.id}
              field="title"
              content={slide.content}
            />
            <SlideInspectorTextField
              slideId={slide.id}
              field="paragraph"
              content={slide.content}
              fieldClassName="min-h-24"
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
