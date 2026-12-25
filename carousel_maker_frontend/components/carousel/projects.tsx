'use client';

import { BIN_DAYS } from '@vb/schema';
import { Copy, EllipsisVertical, ImageOff, LoaderCircle, Pencil, Plus, Sparkles, Trash2, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { api, type ProjectInfo, type ProjectState } from '@/lib/carousel/api';
import { newCarousel } from '@/lib/carousel/start';
import { cn } from '@/lib/utils';

const STATES: Record<ProjectState, string | null> = { making: 'Being made', waiting: 'Waiting for you', stopped: 'Stopped', empty: 'Nothing drawn yet', ready: null };

/** "2 hours ago", in the words of the browser. */
export function ago(iso: string, now = Date.now()): string {
  const seconds = (new Date(iso).getTime() - now) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(seconds / size), unit);
  return 'just now';
}

export function Projects() {
  const router = useRouter();
  const [bin, setBin] = useState(false);
  const [list, setList] = useState<ProjectInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<ProjectInfo | null>(null);
  const [making, setMaking] = useState(false);

  const binNow = useRef(bin);
  useEffect(() => { binNow.current = bin; }, [bin]);

  const load = useCallback(async () => {
    try {
      const found = await api.listProjects(bin);
      if (binNow.current === bin) { setList(found); setError(null); } // not the bin's list, when the user has already left the bin
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [bin]);
  useEffect(() => {
    // The list lives on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const begin = async () => {
    setMaking(true);
    try { router.push(`/c/${await newCarousel()}`); } catch (e) { setMaking(false); setError(e instanceof Error ? e.message : String(e)); }
  };
  const act = async (work: Promise<unknown>) => {
    try { await work; await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <div className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /><span className="text-sm font-semibold">Carousel Maker</span></div>
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">{bin ? 'Bin' : 'Your carousels'}</h1>
            {bin ? <p className="mt-1 text-sm text-muted-foreground">Carousels stay here for {BIN_DAYS} days and are then removed for good.</p> : null}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => { setList(null); setBin(!bin); }}>{bin ? 'Back to your carousels' : <><Trash2 /> Bin</>}</Button>
            {bin ? null : <Button disabled={making} onClick={() => void begin()}>{making ? <LoaderCircle className="animate-spin" /> : <Plus />} New carousel</Button>}
          </div>
        </div>
        {error ? (
          <div role="alert" className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">{error}<Button size="sm" variant="secondary" onClick={() => void load()}>Try again</Button></div>
        ) : null}
        {!list && !error ? <LoaderCircle className="mx-auto mt-24 size-5 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
        {list?.length === 0 ? <p className="mt-24 text-center text-sm text-muted-foreground">{bin ? 'The bin is empty.' : 'There are no carousels yet.'}</p> : null}
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {list?.map((p) => <Card key={p.id} project={p} bin={bin} act={act} onRename={() => setRenaming(p)} />)}
        </ul>
      </main>
      <Dialog open={!!renaming} onOpenChange={(open) => { if (!open) setRenaming(null); }}>
        <DialogContent>
          <DialogTitle>Rename carousel</DialogTitle>
          {renaming ? <RenameForm key={renaming.id} name={renaming.name} onName={(name) => { setRenaming(null); void act(api.rename(renaming.id, name)); }} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RenameForm({ name, onName }: { name: string; onName: (name: string) => void }) {
  const [text, setText] = useState(name);
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onName(text.trim()); }}>
      <Input autoFocus aria-label="Name" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} />
      <Button type="submit" disabled={!text.trim()}>Save</Button>
    </form>
  );
}

/**
 * The server draws a preview when it is asked for the first time. Only a few are asked for at once, those in view first, so
 * that opening, copying or deleting a carousel does not wait behind them.
 */
const PREVIEWS_AT_ONCE = 2;
let loading = 0;
const waiting = new Set<() => void>();
function nextPreview(): void {
  const next = waiting.values().next().value;
  if (loading >= PREVIEWS_AT_ONCE || !next) return;
  waiting.delete(next);
  loading++;
  next();
}

function Preview({ src }: { src: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = image.current!;
    let busy = false;
    const free = () => { if (busy) { busy = false; loading--; nextPreview(); } };
    const start = () => { busy = true; el.src = src; };
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      waiting.add(start);
      nextPreview();
    }, { rootMargin: '200px' });
    seen.observe(el);
    el.addEventListener('load', free);
    el.addEventListener('error', free);
    return () => {
      seen.disconnect();
      waiting.delete(start);
      el.removeEventListener('load', free);
      el.removeEventListener('error', free);
      free();
    };
  }, [src]);
  // eslint-disable-next-line @next/next/no-img-element -- drawn by the backend at its real size
  return <img ref={image} alt="" className="size-full object-cover" />;
}

function Card({ project: p, bin, act, onRename }: { project: ProjectInfo; bin: boolean; act: (work: Promise<unknown>) => Promise<void>; onRename: () => void }) {
  const state = STATES[p.state];
  const picture = p.cover ? (
    <Preview src={p.cover} />
  ) : <ImageOff className="size-6 text-muted-foreground/60" />;
  const frame = 'flex aspect-4/5 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted transition-shadow';
  return (
    <li className="group relative">
      {bin ? <div className={cn(frame, 'opacity-60')}>{picture}</div> : <Link href={`/c/${p.id}`} aria-label={`Open ${p.name}`} className={cn(frame, 'hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring/50')}>{picture}</Link>}
      {state ? <Badge variant="secondary" className="absolute left-2 top-2 shadow-sm">{state}</Badge> : null}
      <div className="mt-2 flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" title={p.name}>{p.name}</p>
          <p className="text-xs text-muted-foreground">{bin && p.deletedAt ? `deleted ${ago(p.deletedAt)}` : `edited ${ago(p.updatedAt)}`} · {p.slides} {p.slides === 1 ? 'slide' : 'slides'}</p>
        </div>
        {bin ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Put ${p.name} back`} title="Put back" onClick={() => void act(api.unbin(p.id))}><Undo2 /></Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`More for ${p.name}`} />}><EllipsisVertical /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onRename}><Pencil /> Rename</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void act(api.copy(p.id))}><Copy /> Copy</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => void act(api.bin(p.id))}><Trash2 /> Move to bin</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
