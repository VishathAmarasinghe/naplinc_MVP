'use client';

import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCarousel } from '@/lib/carousel/store';
import { pointingAt, takeLook, useTemplates } from '@/lib/carousel/templates';
import { useUi } from '@/lib/carousel/ui';
import { PictureButton, Some } from './filling';
import { SlidePicture, WithTemplates } from './template-gallery';

/** Templates in the Design tab: a click takes the look. Their slides are taken in the gallery, where the result is seen first. */
export function TemplateSection() {
  const theme = useCarousel((s) => s.view!.design.theme);
  const taking = useTemplates((s) => s.taking);
  return (
    <WithTemplates>
      {(list) => (
        <>
          <p className="text-xs text-muted-foreground">Colours, fonts, background and decoration. Your slides stay as they are.</p>
          <Some list={list} first={6} className="grid grid-cols-3 gap-2">
            {(t) => (
              <PictureButton key={t.slug} label={`Look of ${t.name}`} on={theme === t.look.slug} onClick={() => void takeLook(t)} {...pointingAt(t)}>
                <span className="relative block"><SlidePicture src={t.slides[0]!.picture} alt="" />{taking === t.slug ? <span className="absolute inset-0 flex items-center justify-center bg-background/60"><LoaderCircle className="size-5 animate-spin" /></span> : null}</span>
              </PictureButton>
            )}
          </Some>
          <Button variant="secondary" className="w-full" onClick={() => useUi.setState({ templates: { slug: list.find((t) => t.look.slug === theme)?.slug ?? null } })}>Take the slides of a template too</Button>
        </>
      )}
    </WithTemplates>
  );
}
