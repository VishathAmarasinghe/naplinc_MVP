'use client';

import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { makeReadable, showText, useReading } from '@/lib/carousel/reading';
import { useCarousel } from '@/lib/carousel/store';

/** In the top bar, so that it is seen from every panel. What can be done about it opens with a click. */
export function HardToRead() {
  const texts = useReading((s) => s.texts);
  const pages = useCarousel((s) => s.view!.design.pages);
  if (!texts.length) return null;
  const can = texts.filter((t) => t.use);
  return (
    <Popover>
      <span role="status" className="flex">
        <PopoverTrigger data-hard-to-read className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 text-xs font-medium whitespace-nowrap hover:bg-amber-500/20">
          <TriangleAlert className="size-4 shrink-0 text-amber-600" />{texts.length} hard to read
        </PopoverTrigger>
      </span>
      <PopoverContent align="end" className="w-72 p-3 text-xs">
        <p className="font-medium">{texts.length === 1 ? 'One text is' : `${texts.length} texts are`} hard to read</p>
        <ul className="max-h-32 space-y-0.5 overflow-y-auto">
          {texts.map((t) => <li key={t.nodeId}><button type="button" title={t.message} onClick={() => showText(t)} className="w-full truncate text-left hover:underline">Slide {pages.findIndex((p) => p.id === t.pageId) + 1}: {t.name}</button></li>)}
        </ul>
        {can.length ? <Button size="sm" variant="secondary" className="w-full" onClick={() => makeReadable(can)}>Make {can.length === 1 ? 'it' : can.length === texts.length ? 'them' : `${can.length} of them`} readable</Button> : null}
        {can.length < texts.length ? <p>{can.length ? 'For the others no' : 'No'} single colour reads there: make the pattern, gradient or picture behind the words weaker.</p> : null}
      </PopoverContent>
    </Popover>
  );
}
