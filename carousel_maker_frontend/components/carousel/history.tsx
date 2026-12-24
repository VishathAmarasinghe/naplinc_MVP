'use client';

import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api, type Version } from '@/lib/carousel/api';
import { settleGestures } from '@/lib/carousel/gestures';
import { restoreVersion, useCarousel } from '@/lib/carousel/store';
import { stopTyping } from '@/lib/carousel/typing';
import { useUi } from '@/lib/carousel/ui';

const when = (at: string) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
/** So many are shown at once: a long day of editing makes hundreds. */
const PAGE = 24;

/** Every saved version, the newest first. Going back to one makes it the newest; nothing is lost. */
export function HistoryDialog() {
  const open = useUi((s) => s.history);
  const close = () => useUi.setState({ history: false });
  return (
    <Dialog open={open} onOpenChange={(on) => useUi.setState({ history: on })}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Versions</DialogTitle></DialogHeader>
        <DialogBody>{open ? <Versions onDone={close} /> : null}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function Versions({ onDone }: { onDone: () => void }) {
  const id = useCarousel((s) => s.loaded?.projectId);
  const head = useCarousel((s) => s.view?.meta.head);
  const [list, setList] = useState<Version[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    settleGestures();
    stopTyping();
    if (id) api.versions(id).then((v) => { if (current) setList([...v].sort((a, b) => b.version - a.version)); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [id, head]);
  if (failed) return <p className="text-sm text-destructive">The versions could not be loaded. Check the connection and open this again.</p>;
  if (!id || !list) return <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-label="Loading" /></div>;
  const restore = async (n: number) => {
    setBusy(n);
    const ok = await restoreVersion(n);
    setBusy(null);
    if (ok) onDone();
  };
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {list.slice(0, shown).map((v) => (
          <li key={v.version} data-version={v.version} className="space-y-2 rounded-xl border border-border p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={api.versionPicture(id, v.version)} alt={`Version ${v.version}`} loading="lazy" className="aspect-[4/5] w-full rounded-lg border border-border bg-muted object-cover" />
            <div className="space-y-0.5 px-1">
              <p className="truncate text-sm" title={v.label}>{v.label ?? (v.version === 1 ? 'Start' : 'Change')}</p>
              <p className="text-xs text-muted-foreground">{when(v.at)} · {v.author === 'agent' ? 'Agents' : 'You'}</p>
            </div>
            {v.version === head
              ? <p className="py-1 text-center text-xs font-medium text-primary">This one is open</p>
              : <Button variant="secondary" size="sm" className="w-full" disabled={busy !== null} onClick={() => void restore(v.version)}>{busy === v.version ? <LoaderCircle className="animate-spin" /> : null} Restore this version</Button>}
          </li>
        ))}
      </ul>
      {list.length > shown ? <Button variant="ghost" className="w-full" onClick={() => setShown(shown + PAGE)}>Show older versions</Button> : null}
    </div>
  );
}
