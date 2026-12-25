'use client';

import { tokensNow } from '@vb/hands';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { swatches, type Swatch } from '@/lib/carousel/look';
import { useCarousel } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';

/** First the colours of the carousel, then the ones on its slides, then any other. */
export function ColorPicker({ now, onPick, onNone }: { now: string; onPick: (value: string) => void; /** Offers to take the colour away. */ onNone?: () => void }) {
  const design = useCarousel((s) => s.view?.design);
  const pageId = useCarousel((s) => s.pageId);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the colours are those of the open slide
  const { own, used } = useMemo(() => (design ? swatches(design, tokensNow()) : { own: [], used: [] }), [design, pageId]);
  const [code, setCode] = useState(now);
  const valid = /^#[0-9a-f]{6}$/i.test(code);
  const row = (title: string, list: Swatch[]) => list.length ? (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {list.map((s) => (
          <button
            key={s.value} type="button" title={s.name} aria-label={`Colour ${s.name}`} onClick={() => { setCode(s.color); onPick(s.value); }}
            className={cn('size-6 rounded-md border border-border transition-transform hover:scale-110', s.color === now && 'ring-2 ring-primary ring-offset-1 ring-offset-popover')}
            style={{ backgroundColor: s.color }}
          />
        ))}
      </div>
    </div>
  ) : null;
  return (
    <div className="space-y-3">
      {onNone ? <button type="button" onClick={onNone} className="w-full rounded-md border border-border py-1 text-xs hover:bg-muted">No colour</button> : null}
      {row('This carousel', own)}
      {row('Also on the slides', used)}
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) onPick(code.toUpperCase()); }}>
        <input type="color" aria-label="Pick any colour" value={valid ? code : now} onChange={(e) => { setCode(e.target.value.toUpperCase()); onPick(e.target.value.toUpperCase()); }} className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
        <Input aria-label="Colour code" value={code} onChange={(e) => setCode(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)} aria-invalid={!valid} className="h-8 font-mono text-xs" />
      </form>
    </div>
  );
}
