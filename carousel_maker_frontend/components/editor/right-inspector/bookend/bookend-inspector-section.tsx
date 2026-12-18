'use client';

import { useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SlideInspectorTextField } from '@/components/editor/right-inspector/slide-inspector-text-field';
import { IntroBackgroundImageField } from '@/components/editor/right-inspector/intro/intro-background-image-field';
import { IntroHeadshotPanel } from '@/components/editor/right-inspector/intro/intro-headshot-panel';
import { IntroImagePanel } from '@/components/editor/right-inspector/intro/intro-image-panel';
import { IntroLayoutTabs } from '@/components/editor/right-inspector/intro/intro-layout-tabs';
import { IntroSwipePlacement } from '@/components/editor/right-inspector/intro/intro-swipe-placement';
import {
  getBookendLayout,
  type IntroLayoutVariant,
  type IntroSlideLayout,
} from '@/lib/editor/carousel-document/intro-layout';
import {
  getBookendFooterTextFields,
  getCtaPlacementLabel,
} from '@/lib/editor/slide-text';
import type { EditorSlide } from '@/lib/editor/types';
import {
  coerceSwipePlacementForHandleIntro,
  getDisabledSwipePlacementsForHandleIntro,
} from '@/lib/editor/handle-intro-swipe-placement';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

interface BookendInspectorSectionProps {
  slide: EditorSlide;
}

export function BookendInspectorSection({ slide }: BookendInspectorSectionProps) {
  const document = useCarouselDocumentStore((s) => s.document);
  const setIntroVariant = useCarouselDocumentStore((s) => s.setIntroVariant);
  const setSwipePlacement = useCarouselDocumentStore((s) => s.setSwipePlacement);
  const patchIntroLayout = useCarouselDocumentStore((s) => s.patchIntroLayout);
  const getDocumentJson = useCarouselDocumentStore((s) => s.getDocumentJson);

  const isOutro = slide.category === 'outro';
  const footerFields = getBookendFooterTextFields(slide.category);
  const placementTitle = getCtaPlacementLabel(slide.category);

  const docSlide = useMemo(
    () => document.slides.find((s) => s.id === slide.id),
    [document.slides, slide.id]
  );

  const layout = getBookendLayout(slide);
  const variant = layout.variant;

  const storedSwipePlacement = layout.swipePlacement ?? document.swipe.placement;
  const disabledSwipePlacements = docSlide
    ? getDisabledSwipePlacementsForHandleIntro(document, docSlide)
    : [];
  const swipePlacementValue = docSlide
    ? coerceSwipePlacementForHandleIntro(storedSwipePlacement, document, docSlide)
    : storedSwipePlacement;

  useEffect(() => {
    if (!docSlide) return;
    const coerced = coerceSwipePlacementForHandleIntro(
      storedSwipePlacement,
      document,
      docSlide
    );
    if (coerced !== storedSwipePlacement) {
      setSwipePlacement(slide.id, coerced);
    }
  }, [
    docSlide,
    document,
    slide.id,
    storedSwipePlacement,
    setSwipePlacement,
    disabledSwipePlacements.length,
  ]);

  const patchLayout = (patch: Partial<IntroSlideLayout>) => {
    patchIntroLayout(slide.id, (current) => ({ ...current, ...patch }) as IntroSlideLayout);
  };

  const bgConfig =
    layout.backgroundImage ?? {
      assetId: null,
      opacity: 0.4,
      scope: 'slide' as const,
    };

  return (
    <div className="space-y-4">
      <IntroLayoutTabs
        value={variant}
        slideCategory={slide.category}
        onChange={(v: IntroLayoutVariant) => setIntroVariant(slide.id, v)}
      />

      <Separator />

      {variant === 'image' && layout.variant === 'image' ? (
        <>
          <IntroImagePanel slideId={slide.id} layout={layout} />
          <Separator />
        </>
      ) : null}

      <div className="space-y-3">
        <p className="text-[10px] font-medium text-muted-foreground">Content</p>
        {slide.content.tagline !== undefined ? (
          <SlideInspectorTextField
            slideId={slide.id}
            field="tagline"
            content={slide.content}
            slideCategory={slide.category}
          />
        ) : null}
        <SlideInspectorTextField
          slideId={slide.id}
          field="title"
          content={slide.content}
          slideCategory={slide.category}
        />
        <SlideInspectorTextField
          slideId={slide.id}
          field="paragraph"
          content={slide.content}
          fieldClassName="min-h-24"
          slideCategory={slide.category}
        />
        {footerFields.map((field) => (
          <SlideInspectorTextField
            key={field}
            slideId={slide.id}
            field={field}
            content={slide.content}
            slideCategory={slide.category}
          />
        ))}
      </div>

      <IntroSwipePlacement
        title={placementTitle}
        isOutro={isOutro}
        value={swipePlacementValue}
        onChange={(placement) => setSwipePlacement(slide.id, placement)}
        disabledPlacements={disabledSwipePlacements}
      />

      <IntroBackgroundImageField
        slideId={slide.id}
        config={bgConfig}
        onChange={(patch) => patchLayout({ backgroundImage: { ...bgConfig, ...patch } })}
      />

      {variant === 'headshot' && layout.variant === 'headshot' ? (
        <IntroHeadshotPanel slideId={slide.id} layout={layout} />
      ) : null}

      <Separator />

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full text-xs"
        onClick={() => {
          void navigator.clipboard.writeText(getDocumentJson(true));
        }}
      >
        Copy carousel JSON
      </Button>
    </div>
  );
}
