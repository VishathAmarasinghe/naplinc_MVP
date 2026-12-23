import { Loader2, Square } from 'lucide-react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Button } from '@/components/ui/button';
import type { Polishing } from './generationStore.ts';

/**
 * After the pick (two agents): the designer polishes the picked draft, said in the conversation. "Stop and keep this" ends
 * the polish before its next AI call; the run then saves the best version it has (plan phase 5).
 */
export function PolishCard({ polishing, onFinish }: { polishing: Polishing; onFinish: () => void }) {
  const n = polishing.branch.replace(/^c/, '');
  return (
    <section aria-label="Polishing" className="flex items-start gap-3">
      {polishing.thumbnail && <img src={polishing.thumbnail} alt={`Draft ${n} while it is polished`} className="aspect-[4/5] w-16 shrink-0 rounded-md border object-cover" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-sm">
          {polishing.finishing ? 'Finishing…' : <Shimmer as="span" duration={1.5}>{`Polishing draft ${n}…`}</Shimmer>}
        </p>
        <p className="text-xs text-muted-foreground">
          {polishing.finishing
            ? 'The designer stops after its current step; the best version so far is saved.'
            : `The designer checks alignment, spacing and line breaks, then fixes the biggest weakness${polishing.version ? `. Now at version ${polishing.version}` : ''}.`}
        </p>
        <Button type="button" size="xs" variant="outline" className="self-start" disabled={polishing.finishing} onClick={onFinish}>
          {polishing.finishing ? <Loader2 className="animate-spin" aria-hidden /> : <Square aria-hidden />} Stop and keep this
        </Button>
      </div>
    </section>
  );
}
