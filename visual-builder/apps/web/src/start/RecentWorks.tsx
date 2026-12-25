import { useEffect, useState } from 'react';
import type { RecentWork } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { api } from '../api.ts';
import { useProject } from '../state/projectStore.ts';
import { ago } from './works.ts';

const ROW = 5;

function Work({ work: w }: { work: RecentWork }) {
  const load = useProject((s) => s.load);
  const [empty, setEmpty] = useState(false);
  return (
    <li>
      <button type="button" onClick={() => void load(w.id)} className="group block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        {empty
          ? <span className="flex aspect-4/5 w-full items-center justify-center rounded-lg border bg-muted text-xs text-muted-foreground">Nothing on it yet</span>
          : <img src={w.picture} alt="" loading="lazy" onError={() => setEmpty(true)} className="aspect-4/5 w-full rounded-lg border bg-muted object-cover transition-shadow group-hover:shadow-md" />}
        <span className="block truncate pt-1.5 text-sm font-medium">{w.name}</span>
        <span className="block text-xs text-muted-foreground">{ago(w.changedAt)}</span>
      </button>
    </li>
  );
}

/** The last changed posts: one row, or all of them. Nothing at all for somebody new. */
export function RecentWorks() {
  const [works, setWorks] = useState<RecentWork[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let here = true;
    api.recentWorks().then((list) => { if (here) setWorks(list); }, () => { if (here) setFailed(true); });
    return () => { here = false; };
  }, []);

  if (failed) return <p role="alert" className="pb-10 text-sm text-muted-foreground">Your recent works could not be loaded. Reload the page to try again.</p>;
  if (!works?.length) return null;
  return (
    <section aria-labelledby="recent-works" className="pb-12">
      <div className="flex min-h-8 items-center justify-between pb-3">
        <h2 id="recent-works" className="font-heading text-lg font-semibold">Recent works</h2>
        {works.length > ROW && <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `See all ${works.length}`}</Button>}
      </div>
      <ul aria-label="Recent works" className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
        {(all ? works : works.slice(0, ROW)).map((w) => <Work key={`${w.id} ${w.picture}`} work={w} />)}
      </ul>
    </section>
  );
}
