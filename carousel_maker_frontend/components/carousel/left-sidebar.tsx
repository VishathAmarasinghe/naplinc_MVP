'use client';

import { FONT_ROLES, resolveFonts } from '@vb/schema';
import { ArrowLeft, PanelLeftClose, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { backToPlace, isShifted } from '@/lib/carousel/actions';
import { around } from '@/lib/carousel/geometry';
import { placeAt, sizeTo } from '@/lib/carousel/gestures';
import { swatches } from '@/lib/carousel/look';
import { nameOf } from '@/lib/carousel/slides';
import { nodeOf, useCarousel, useLive } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';

/** "Design" is for the whole carousel; "Part" opens by itself when something is selected. */
export function LeftSidebar({ onFold }: { onFold: () => void }) {
  const selection = useCarousel((s) => s.selection);
  // A tab chosen by hand holds until another part is selected.
  const [chosen, setChosen] = useState<{ tab: 'design' | 'part'; for: string | null } | null>(null);
  const tab = chosen && chosen.for === selection ? chosen.tab : selection ? 'part' : 'design';
  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-semibold">Carousel Maker</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="Fold the sidebar away" onClick={onFold}><PanelLeftClose /></Button>
        </div>
      </div>
      <div className="space-y-3 p-4 pb-0">
        <Button asChild variant="secondary" size="sm" className="w-full"><Link href="/"><ArrowLeft /> Your carousels</Link></Button>
        <div role="tablist" className="flex rounded-lg border border-border p-0.5">
          {(['design', 'part'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setChosen({ tab: t, for: selection })} className={cn('flex-1 rounded-md py-1.5 text-sm font-medium capitalize transition-colors', tab === t ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-primary')}>{t}</button>
          ))}
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1"><div className="p-4">{tab === 'part' ? <PartTab /> : <DesignTab />}</div></ScrollArea>
    </aside>
  );
}

const Title = ({ children }: { children: React.ReactNode }) => <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h2>;

function DesignTab() {
  const design = useCarousel((s) => s.view?.design);
  const brand = useCarousel((s) => s.loaded?.brand);
  const colors = useMemo(() => (design ? swatches(design).own : []), [design]);
  if (!design || !brand) return null;
  const fonts = resolveFonts(design.fonts, brand);
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <Title>Colours</Title>
        <div className="flex flex-wrap gap-2">{colors.map((c) => <span key={c.value} title={`${c.name} ${c.color}`} className="size-8 rounded-lg border border-border" style={{ backgroundColor: c.color }} />)}</div>
      </section>
      <section className="space-y-3">
        <Title>Fonts</Title>
        <dl className="space-y-1.5 text-sm">
          {FONT_ROLES.map((r) => <div key={r} className="flex justify-between gap-3"><dt className="capitalize text-muted-foreground">{r}</dt><dd className="truncate">{fonts[r].family}</dd></div>)}
        </dl>
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">Select a text on the slide to change its font or colour. Changing them for the whole carousel comes later.</p>
    </div>
  );
}

function NumberField({ label, value, onValue, disabled }: { label: string; value: number; onValue?: (v: number) => void; disabled?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const shown = String(Math.round(value * 10) / 10);
  const send = () => { const v = Number((text ?? shown).replace(',', '.')); setText(null); if (text !== null && Number.isFinite(v) && String(v) !== shown) onValue?.(v); };
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
      <input
        aria-label={label} inputMode="decimal" disabled={disabled || !onValue} value={text ?? shown}
        onChange={(e) => setText(e.target.value)} onBlur={send}
        onKeyDown={(e) => { if (e.key === 'Enter') { send(); e.currentTarget.blur(); } }}
        className="h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2 tabular-nums outline-none focus-visible:border-ring disabled:opacity-60"
      />
    </label>
  );
}

function PartTab() {
  const selection = useCarousel((s) => s.selection);
  const frame = useLive((s) => s.frame);
  if (!selection || !frame) return <p className="text-sm leading-relaxed text-muted-foreground">Click something on the slide to see where it is and how large it is.</p>;
  const id = selection;
  const node = nodeOf(id);
  const box = around(frame);
  const text = !!node && 'runs' in node && !!node.runs;
  return (
    <div className="space-y-6">
      <h2 className="truncate text-sm font-semibold">{nameOf(id)}</h2>
      <section className="space-y-3">
        <Title>Place</Title>
        <div className="grid grid-cols-2 gap-3" key={id}>
          <NumberField label="X" value={box.x} onValue={(x) => placeAt(id, { x })} />
          <NumberField label="Y" value={box.y} onValue={(y) => placeAt(id, { y })} />
        </div>
      </section>
      <section className="space-y-3">
        <Title>Size</Title>
        <div className="grid grid-cols-2 gap-3" key={id}>
          <NumberField label="Width" value={frame.w} onValue={(w) => sizeTo(id, { w })} />
          <NumberField label="Height" value={frame.h} disabled={text} onValue={(h) => sizeTo(id, { h })} />
        </div>
        {text ? <p className="text-xs text-muted-foreground">The height follows from the words.</p> : null}
        {frame.angle ? <p className="text-xs text-muted-foreground tabular-nums">Turned by {Math.round(frame.angle * 10) / 10}°</p> : null}
      </section>
      {isShifted(id) ? <Button variant="secondary" size="sm" className="w-full" onClick={() => backToPlace(id)}>Back to its place</Button> : null}
    </div>
  );
}
