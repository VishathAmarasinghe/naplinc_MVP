import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ConceptCard } from '../api.ts';
import { conceptStatusLine } from './conceptStatus.ts';
import type { DraftingPage, ReadyConcept } from './generationStore.ts';

/** A slot of a draft the designer still works on (two agents): its newest page, live. */
type InProgress = { id: string; page: DraftingPage };

/**
 * The concepts as they arrive: slots fill with the idea and thumbnail; a failed concept shows its reason. A slot
 * previews its concept on the canvas; "Three more" asks for another three. With the two agents they are drafts, and a
 * draft still being made shows its newest page.
 */
export function ConceptPicker({ cards, ready, waiting, busy, onPreview, onMore, team = false, drafting = {} }: {
  /** From the pick_concept interrupt (every concept with its status); null while concepts are still being made. */
  cards: ConceptCard[] | null; ready: ReadyConcept[]; waiting: boolean; busy: boolean;
  onPreview: (conceptId: string) => void; onMore: () => void;
  team?: boolean; drafting?: Record<string, DraftingPage>;
}) {
  const noun = team ? 'draft' : 'concept';
  const working: InProgress[] = cards ? [] : Object.entries(drafting).filter(([id]) => !ready.some((r) => r.id === id)).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([id, page]) => ({ id, page }));
  const slots: (ConceptCard | ReadyConcept | InProgress | null)[] = cards ?? [...ready, ...working];
  if (!cards) while (slots.length % 3 !== 0 || slots.length === 0) slots.push(null);
  return (
    <section aria-label={team ? 'Drafts' : 'Concepts'} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{waiting ? `Pick a ${noun}` : `Making three ${noun}s…`}</h3>
      {team && !waiting && <p className="text-xs text-muted-foreground">The designer draws each one, looks at it and improves it; open a draft above to follow along.</p>}
      <div className="grid max-w-xl grid-cols-3 gap-2">
        {slots.map((c, i) => {
          if (!c) return <div key={`empty-${i}`} className="flex aspect-[4/5] items-center justify-center rounded-md border border-dashed"><Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden /></div>;
          if ('page' in c) {
            return (
              <div key={c.id} data-testid={`drafting-${c.id}`} className="relative flex flex-col gap-1 rounded-md border border-dashed p-1 text-xs">
                <img src={c.page.thumbnail} alt={`Draft ${c.id.replace(/^c/, '')}, version ${c.page.version}`} className="aspect-[4/5] w-full rounded object-cover opacity-80" />
                <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="size-3 animate-spin" aria-hidden /> v{c.page.version}{c.page.blocked ? ` · ${c.page.blocked} to fix` : ''}</span>
              </div>
            );
          }
          const n = Number(c.id.replace(/^c/, ''));
          const failed = 'status' in c && c.status === 'failed';
          if (failed || !c.thumbnail) {
            return (
              <div key={c.id} className="flex aspect-[4/5] flex-col gap-1 rounded-md border p-2 text-xs">
                <span className="font-medium">{c.idea}</span>
                <span className="text-destructive">{'reason' in c && c.reason ? `Failed: ${c.reason}` : 'Not ready'}</span>
              </div>
            );
          }
          const note = 'status' in c ? conceptStatusLine(c) : null;
          return (
            <button key={c.id} type="button" aria-label={`Preview ${noun} ${n}`} disabled={!waiting || busy} onClick={() => onPreview(c.id)}
              className="flex flex-col gap-1 rounded-md border p-1 text-left text-xs hover:border-primary disabled:cursor-default">
              <img src={c.thumbnail} alt={`${team ? 'Draft' : 'Concept'} ${n}: ${c.idea}`} className="aspect-[4/5] w-full rounded object-cover" />
              <span className="line-clamp-2">{c.idea}</span>
              {c.direction && <span className="line-clamp-2 text-muted-foreground" title={c.direction}>{c.direction}</span>}
              {note && <span className={'status' in c && c.status === 'needs_fix' ? 'text-amber-600' : 'text-muted-foreground'}>{note}</span>}
            </button>
          );
        })}
      </div>
      <Button type="button" size="sm" variant="outline" className="self-start" disabled={!waiting || busy} onClick={onMore}>Three more</Button>
    </section>
  );
}
