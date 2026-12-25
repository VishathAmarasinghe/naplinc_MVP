import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, EllipsisVertical, Pencil, Trash2, Undo2 } from 'lucide-react';
import { BIN_DAYS, type RecentWork } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import { useProject } from '../state/projectStore.ts';
import { ago } from './works.ts';

const ROW = 5;
type Act = (work: () => Promise<unknown>) => Promise<void>;

function Work({ work: w, act, onRename }: { work: RecentWork; act: Act; onRename: () => void }) {
  const load = useProject((s) => s.load);
  const [empty, setEmpty] = useState(false);
  const inBin = !!w.deletedAt;
  const picture = empty
    ? <span className="flex aspect-4/5 w-full items-center justify-center rounded-lg border bg-muted text-xs text-muted-foreground">Nothing on it yet</span>
    : <img src={w.picture} alt="" loading="lazy" onError={() => setEmpty(true)} className={cn('aspect-4/5 w-full rounded-lg border bg-muted object-cover transition-shadow', inBin ? 'opacity-60' : 'group-hover:shadow-md')} />;
  const words = (
    <>
      <span className="block truncate pt-1.5 pr-8 text-sm font-medium" title={w.name}>{w.name}</span>
      <span className="block text-xs text-muted-foreground">{inBin ? `Deleted ${ago(w.deletedAt!)}` : ago(w.changedAt)}</span>
    </>
  );
  return (
    <li className="relative">
      {inBin ? <div>{picture}{words}</div> : <button type="button" onClick={() => void load(w.id)} className="group block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{picture}{words}</button>}
      <div className="absolute right-0 bottom-2">
        {inBin ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Put ${w.name} back`} title="Put back" onClick={() => void act(() => api.unbin(w.id))}><Undo2 /></Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`More for ${w.name}`} title="More" />}><EllipsisVertical /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={onRename}><Pencil /> Rename</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void act(() => api.copy(w.id))}><Copy /> Duplicate</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => void act(() => api.bin(w.id))}><Trash2 /> Move to bin</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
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

/** The last changed posts: one row, or all of them; and the bin. Nothing at all for somebody new. */
export function RecentWorks() {
  const [lists, setLists] = useState<{ works: RecentWork[]; bin: RecentWork[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [inBin, setInBin] = useState(false);
  const [renaming, setRenaming] = useState<RecentWork | null>(null);
  const here = useRef(true);
  const newest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const [works, bin] = await Promise.all([api.recentWorks(), api.recentWorks(true)]);
      if (here.current && mine === newest.current) { setLists({ works, bin }); setFailed(false); }
    } catch { if (here.current && mine === newest.current) setFailed(true); }
  }, []);
  useEffect(() => { here.current = true; void load(); return () => { here.current = false; }; }, [load]);

  /** One change of the list; what went wrong is said, and the list is always that of the server. */
  const act: Act = async (work) => {
    try { await work(); } catch (e) { useProject.getState().showToast(e instanceof Error ? e.message : String(e)); }
    await Promise.all([load(), useProject.getState().refreshProjects().catch(() => undefined)]);
  };

  if (failed && !lists) return <p role="alert" className="pb-10 text-sm text-muted-foreground">Your recent works could not be loaded. Reload the page to try again.</p>;
  if (!lists?.works.length && !lists?.bin.length) return null;
  const list = inBin ? lists.bin : lists.works;
  const name = inBin ? 'Bin' : 'Recent works';
  return (
    <section aria-labelledby="recent-works" className="pb-12">
      <div className="flex min-h-8 items-center justify-between gap-3 pb-3">
        <div>
          <h2 id="recent-works" className="font-heading text-lg font-semibold">{name}</h2>
          {inBin ? <p className="text-sm text-muted-foreground">Posts stay here for {BIN_DAYS} days and are then removed for good.</p> : null}
        </div>
        <div className="flex shrink-0 gap-1">
          {!inBin && list.length > ROW ? <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `See all ${list.length}`}</Button> : null}
          {inBin || lists.bin.length ? <Button variant="ghost" size="sm" onClick={() => setInBin(!inBin)}>{inBin ? 'Back to recent works' : <><Trash2 /> Bin</>}</Button> : null}
        </div>
      </div>
      {list.length ? (
        <ul aria-label={name} className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {(all || inBin ? list : list.slice(0, ROW)).map((w) => <Work key={`${w.id} ${w.picture}`} work={w} act={act} onRename={() => setRenaming(w)} />)}
        </ul>
      ) : <p className="py-6 text-sm text-muted-foreground">{inBin ? 'The bin is empty.' : 'All your posts are in the bin.'}</p>}
      <Dialog open={!!renaming} onOpenChange={(open) => { if (!open) setRenaming(null); }}>
        <DialogContent>
          <DialogTitle>Rename post</DialogTitle>
          {renaming ? <RenameForm key={renaming.id} name={renaming.name} onName={(to) => { setRenaming(null); void act(() => api.rename(renaming.id, to)); }} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
