'use client';

import { useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { addPair, canGoOver, linkTo, onSlide, putAt, setOver, slidesOf, type Spot } from '@/lib/carousel/decorate';
import { linkOf, nodeOf, useCarousel } from '@/lib/carousel/store';
import { nameOf } from '@/lib/carousel/slides';
import { useUi } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { Choice, Title } from './fields';

const ROWS = [['top', -1], ['middle', 0], ['bottom', 1]] as const;
const COLS = [['left', -1], ['middle', 0], ['right', 1]] as const;
const WHERE = [{ value: 'all', name: 'Everywhere' }, { value: 'here', name: 'Only here' }] as const;

/** Ready places, the next slide, and the same part on several slides. */
export function OnSlides({ id }: { id: string }) {
  const pages = useCarousel((s) => s.view?.design.pages);
  const pageId = useCarousel((s) => s.pageId);
  const here = useUi((s) => s.here);
  const [choosing, setChoosing] = useState(false);
  const [node, linked] = [nodeOf(id), linkOf(id)];
  if (!pages || !node) return null;
  const own = onSlide(id);
  const over = canGoOver(id);
  const on = slidesOf(linked?.id ?? id);
  const last = pages.length - 1;
  const middle = pages.slice(1, -1).map((p) => p.id);
  const spot = (s: Spot, name: string) => <button key={name} type="button" title={name} aria-label={`Place: ${name}`} onClick={() => putAt(id, s)} className="size-6 rounded border border-border hover:border-primary hover:bg-primary/15" />;
  return (
    <>
      {over ? (
        <section className="space-y-2">
          <Title>Ready places</Title>
          <div className="flex items-center gap-3">
            <div className="grid grid-cols-3 gap-1">{ROWS.flatMap(([row, y]) => COLS.map(([col, x]) => spot({ x, y }, row === col ? 'middle' : `${row} ${col}`)))}</div>
            <div className="flex flex-1 flex-col gap-1.5 text-xs">
              {pages.length > 1 && on[0] !== pages[last]!.id ? <button type="button" onClick={() => putAt(id, { x: 1, y: 0, next: true })} className="rounded-md border border-border px-2 py-1 hover:border-primary">Half on the next slide</button> : null}
              <button type="button" onClick={() => addPair(id)} className="rounded-md border border-border px-2 py-1 hover:border-primary">A second one opposite</button>
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 text-xs">Goes on over the edge to the next slide<Switch aria-label="Goes on over the edge" checked={!!node.over} onCheckedChange={(v) => setOver(id, v)} /></label>
        </section>
      ) : null}
      {own || linked ? (
        <section className="space-y-2">
          <Title>On which slides</Title>
          {linked ? (
            <>
              <p className="text-xs text-muted-foreground">Linked: {linked.id === id ? 'this part' : nameOf(linked.id)} is on {on.length} slides. A change is made</p>
              <Choice label="Where a change is made" value={here === linked.id ? 'here' : 'all'} options={WHERE} onValue={(v) => useUi.setState({ here: v === 'here' ? linked.id : null })} />
              {here === linked.id ? <p className="text-xs text-muted-foreground">With the next change this slide gets its own version and stays different.</p> : null}
            </>
          ) : null}
          {own && pages.length > 1 ? (
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Pick onClick={() => linkTo(id, pages.map((p) => p.id))} on={on.length === pages.length}>All</Pick>
              {middle.length > 1 && pageId && middle.includes(pageId) ? <Pick onClick={() => linkTo(id, middle)} on={on.length === middle.length && middle.every((p) => on.includes(p))}>The middle ones</Pick> : null}
              <Pick onClick={() => setChoosing(!choosing)} on={choosing}>Choose</Pick>
              {linked ? <Pick onClick={() => linkTo(id, [])}>Only this one</Pick> : null}
            </div>
          ) : null}
          {own && choosing ? <div className="flex flex-wrap gap-1">{pages.map((p, i) => <button key={p.id} type="button" aria-label={`Slide ${i + 1}`} aria-pressed={on.includes(p.id)} disabled={p.id === pageId} onClick={() => linkTo(id, on.includes(p.id) ? on.filter((x) => x !== p.id) : [...on, p.id])} className={cn('size-7 rounded-md border border-border text-xs hover:border-primary', on.includes(p.id) && 'bg-primary/15 text-primary')}>{i + 1}</button>)}</div> : null}
        </section>
      ) : null}
    </>
  );
}

const Pick = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={!!on} onClick={onClick} className={cn('rounded-md border border-border px-2 py-1 hover:border-primary', on && 'bg-primary/15 text-primary')}>{children}</button>;
