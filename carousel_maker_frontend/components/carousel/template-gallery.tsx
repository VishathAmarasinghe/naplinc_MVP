'use client';

import type { GalleryTemplate } from '@vb/schema';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FILTERS, filtered, loadTemplates, tagName, useTemplates, valuesOf, type Filter } from '@/lib/carousel/templates';
import { cn } from '@/lib/utils';

export const Wait = ({ children }: { children: React.ReactNode }) => <p role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> {children}</p>;

/** The list from the server, or what to show while there is none. */
export function WithTemplates({ children }: { children: (list: GalleryTemplate[]) => React.ReactNode }) {
  const { list, failed } = useTemplates();
  useEffect(() => { void loadTemplates(); }, []);
  if (failed) return <div role="alert" className="flex items-center justify-between gap-3 text-sm text-destructive">The templates could not be loaded.<Button size="sm" variant="secondary" onClick={() => void loadTemplates()}>Try again</Button></div>;
  return list ? children(list) : <Wait>Loading the templates</Wait>;
}

export function SlidePicture({ src, alt, className }: { src: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- drawn by the backend at the size it is shown
  return <img src={src} alt={alt} loading="lazy" className={cn('aspect-4/5 w-full bg-muted object-cover', className)} />;
}

/** Every template with the picture of its first slide, and filters that never lead to an empty page. */
export function TemplateGallery({ onOpen }: { onOpen: (t: GalleryTemplate) => void }) {
  const [by, setBy] = useState<Filter>({});
  return (
    <WithTemplates>
      {(list) => (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            {FILTERS.map(({ key, name }) => (
              <label key={key} className="space-y-1 text-xs text-muted-foreground">{name}
                <select value={by[key] ?? ''} onChange={(e) => setBy({ ...by, [key]: e.target.value || undefined })} className="block h-8 w-44 rounded-lg border border-border bg-background px-2 text-sm text-foreground">
                  <option value="">All</option>
                  {valuesOf(list, by, key).map((v) => <option key={v} value={v}>{tagName(v)}</option>)}
                </select>
              </label>
            ))}
            {Object.values(by).some(Boolean) ? <Button variant="ghost" size="sm" onClick={() => setBy({})}>Show all</Button> : null}
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {filtered(list, by).map((t) => (
              <li key={t.slug}>
                <button type="button" data-template={t.slug} onClick={() => onOpen(t)} className="block w-full space-y-1.5 text-left">
                  <SlidePicture src={t.slides[0]!.picture} alt="" className="rounded-lg border border-border transition-shadow hover:shadow-lg" />
                  <span className="block truncate text-sm font-medium">{t.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </WithTemplates>
  );
}

/** One template with all its slides. What can be done with it stands above them. */
export function TemplatePage({ template: t, onBack, children }: { template: GalleryTemplate; onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft /> All templates</Button>
      <div className="space-y-1"><h3 className="text-base font-semibold">{t.name}</h3><p className="text-sm text-muted-foreground">{t.about}</p></div>
      {children}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {t.slides.map((s) => <li key={s.id} className="space-y-1.5"><SlidePicture src={s.picture} alt={s.use} className="rounded-lg border border-border" /><p className="text-xs text-muted-foreground">{s.use}</p></li>)}
      </ul>
    </div>
  );
}
