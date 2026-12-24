'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu';
import { addSlide, moveSlide } from '@/lib/carousel/actions';
import { forSlide, type Entry } from '@/lib/carousel/menu';
import { goTo, useCarousel } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';
import { MenuEntries } from './menu-entries';

/** One number per slide: click to open, drag to another place, right-click for more. The first and the last stay where they are. */
export function SlideStrip() {
  const pages = useCarousel((s) => s.view?.design.pages) ?? [];
  const pageId = useCarousel((s) => s.pageId);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const last = pages.length - 1;
  const done = () => { setDragged(null); setOver(null); };
  return (
    <>
      {pages.map((p, i) => {
        const moves = i > 0 && i < last;
        return (
          <ContextMenu key={p.id} onOpenChange={(open) => { if (open) { goTo(p.id); setEntries(forSlide(p.id)); } }}>
            <ContextMenuTrigger
              render={<button type="button" />}
              aria-label={`Slide ${i + 1}`}
              aria-current={p.id === pageId ? 'true' : undefined}
              title={moves ? 'Drag to move this slide' : i ? 'The closing slide stays last' : 'The cover stays first'}
              draggable={moves}
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-slide', p.id); setDragged(p.id); }}
              onDragOver={(e) => { if (dragged && moves) { e.preventDefault(); setOver(i); } }}
              onDrop={(e) => { e.preventDefault(); if (dragged && dragged !== p.id) moveSlide(dragged, i); done(); }}
              onDragEnd={done}
              onClick={() => goTo(p.id)}
              className={cn(
                'h-7 min-w-7 rounded-md border px-1.5 text-xs font-medium tabular-nums transition-colors',
                p.id === pageId ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-muted-foreground hover:border-primary/35 hover:text-primary',
                dragged === p.id && 'opacity-40', over === i && dragged !== p.id && 'ring-2 ring-primary',
              )}
            >
              {i + 1}
            </ContextMenuTrigger>
            <MenuEntries entries={entries} />
          </ContextMenu>
        );
      })}
      <Button variant="ghost" size="icon-sm" aria-label="Add a slide" title="Add a slide after this one" onClick={() => { if (pageId) addSlide(pageId); }}><Plus /></Button>
    </>
  );
}
