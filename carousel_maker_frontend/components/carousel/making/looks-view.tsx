'use client';

import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { LooksData, RunInfo } from '@/lib/carousel/api';
import { answer, useChat } from '@/lib/carousel/chat/chat';
import { goodLooks, looksSoFar } from '@/lib/carousel/stage';
import { cn } from '@/lib/utils';
import { StartOver, StepHead } from './making';

export const noOf = (id: string): string => id.replace(/^c/, '');

export function SlideShot({ src, alt, className }: { src: string | undefined; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- drawn by the backend
  return src ? <img src={src} alt={alt} className={cn('aspect-4/5 w-full rounded-lg border border-border bg-muted object-cover', className)} />
    : <span role="img" aria-label={`${alt}, not drawn yet`} className={cn('block aspect-4/5 w-full rounded-lg border border-dashed border-border bg-muted/40', className)} />;
}

const GRID = 'mx-auto grid max-w-6xl gap-x-6 gap-y-8 px-6 py-6 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]';

/** Three looks while they are drawn: each picture as soon as it is there. */
export function LooksComing() {
  const turn = useChat((s) => s.live?.entry.turn ?? null);
  const looks = looksSoFar(turn);
  return (
    <section aria-label="The looks" className="flex min-h-0 flex-1 flex-col">
      <StepHead title="Three looks are being drawn" about="Each shows its cover and its first slide. You pick one when all three are there."><LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-hidden /></StepHead>
      <div className={cn(GRID, 'w-full overflow-y-auto')}>
        {looks.map((l, n) => (
          <div key={n} data-look={l.id ?? undefined} className="space-y-2">
            <p className="line-clamp-2 min-h-10 text-sm"><span className="font-medium">{l.id ? `Look ${noOf(l.id)}` : ''}</span> <span className="text-muted-foreground">{l.title}</span></p>
            <div className="space-y-2">{[0, 1].map((i) => <SlideShot key={i} src={l.pictures[i]} alt={`${l.id ? `Look ${noOf(l.id)}` : 'A look'}, slide ${i + 1}`} />)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Pick one, mix two, or see three more. */
export function LooksView({ run, data }: { run: RunInfo; data: LooksData }) {
  const good = goodLooks(data);
  const [picked, setPicked] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const busy = useChat((s) => !!s.live);
  const look = good.find((c) => c.id === picked);
  const mixed = look && cover && cover !== look.id ? cover : null;
  const use = () => {
    if (!look) return;
    void (mixed ? answer(run.runId, { kind: 'pick_concept', action: 'mix', conceptId: look.id, coverOf: mixed }, `You picked the cover of look ${noOf(mixed)} with the slides of look ${noOf(look.id)}`)
      : answer(run.runId, { kind: 'pick_concept', action: 'pick', conceptId: look.id }, `You picked look ${noOf(look.id)}`));
  };
  return (
    <section aria-label="The looks" className="flex min-h-0 flex-1 flex-col">
      <StepHead title="Pick a look" about="The other slides are drawn in the look you pick. You can change everything afterwards.">
        <StartOver runId={run.runId} />
        <Button variant="secondary" disabled={busy} onClick={() => void answer(run.runId, { kind: 'pick_concept', action: 'more' }, 'You asked for three more looks')}>Three more</Button>
        {look && good.length > 1 ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">Cover of
            <select value={mixed ?? look.id} disabled={busy} onChange={(e) => setCover(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground">
              {good.map((c) => <option key={c.id} value={c.id}>look {noOf(c.id)}{c.id === look.id ? ' (its own)' : ''}</option>)}
            </select>
          </label>
        ) : null}
        <Button disabled={busy || !look} onClick={use}>{look ? `Use look ${noOf(look.id)}` : 'Use a look'}</Button>
      </StepHead>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div role="radiogroup" aria-label="Looks" className={GRID}>
          {data.concepts.map((c) => {
            const ok = good.includes(c);
            const shots = Object.values(c.pictures ?? {});
            return (
              <button key={c.id} type="button" role="radio" aria-checked={picked === c.id} aria-label={`Look ${noOf(c.id)}`} disabled={busy || !ok} onClick={() => setPicked(c.id)}
                className={cn('space-y-2 self-start rounded-xl p-2 text-left outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-muted', picked === c.id && 'bg-primary/10 ring-2 ring-primary')}>
                <span className="line-clamp-2 min-h-10 text-sm"><span className="font-medium">Look {noOf(c.id)}</span> <span className="text-muted-foreground">{c.idea}</span></span>
                {!ok ? <span className="flex aspect-8/5 items-center justify-center rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{c.reason ?? 'It could not be drawn'}</span>
                  : shots.length ? <span className="flex flex-col gap-2">{shots.map((src, i) => <SlideShot key={src} src={src} alt={`Look ${noOf(c.id)}, slide ${i + 1}`} />)}</span>
                    // eslint-disable-next-line @next/next/no-img-element -- drawn by the backend
                    : <img src={c.thumbnail} alt={`Look ${noOf(c.id)}`} className="w-full rounded-lg border border-border" />}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
