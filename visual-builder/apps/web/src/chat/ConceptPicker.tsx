import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ConceptCard } from '../api.ts';
import { conceptStatusLine } from './conceptStatus.ts';
import type { ReadyConcept } from './generationStore.ts';

/**
 * The concepts as they arrive: slots fill with the idea and thumbnail; a failed concept shows its reason. A slot
 * previews its concept on the canvas; "Three more" asks for another three.
 */
export function ConceptPicker({ cards, ready, waiting, busy, onPreview, onMore }: {
  /** From the pick_concept interrupt (every concept with its status); null while concepts are still being made. */
  cards: ConceptCard[] | null; ready: ReadyConcept[]; waiting: boolean; busy: boolean;
  onPreview: (conceptId: string) => void; onMore: () => void;
}) {
  const slots: (ConceptCard | ReadyConcept | null)[] = cards ?? [...ready];
  if (!cards) while (slots.length % 3 !== 0 || slots.length === 0) slots.push(null);
  return (
    <section aria-label="Concepts" className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <h3 className="font-medium">{waiting ? 'Pick a concept' : 'Making three concepts…'}</h3>
      <div className="grid grid-cols-3 gap-2">
        {slots.map((c, i) => {
          if (!c) return <div key={`empty-${i}`} className="flex aspect-[4/5] items-center justify-center rounded-md border border-dashed"><Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden /></div>;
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
            <button key={c.id} type="button" aria-label={`Preview concept ${n}`} disabled={!waiting || busy} onClick={() => onPreview(c.id)}
              className="flex flex-col gap-1 rounded-md border p-1 text-left text-xs hover:border-primary disabled:cursor-default">
              <img src={c.thumbnail} alt={`Concept ${n}: ${c.idea}`} className="aspect-[4/5] w-full rounded object-cover" />
              <span className="line-clamp-2">{c.idea}</span>
              {c.direction && <span className="line-clamp-2 text-muted-foreground" title={c.direction}>{c.direction}</span>}
              {note && <span className={'status' in c && c.status === 'needs_fix' ? 'text-amber-600' : 'text-muted-foreground'}>{note}</span>}
            </button>
          );
        })}
      </div>
      <Button type="button" variant="outline" disabled={!waiting || busy} onClick={onMore}>Three more</Button>
    </section>
  );
}
