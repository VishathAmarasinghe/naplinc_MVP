import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { RunRecord } from '../api.ts';

/**
 * A two-agent run a server stop broke off (plan phase 5): every step is saved, so it can continue where it stopped. Only
 * the user starts it, because it spends money; "Discard" cancels it.
 */
export function StoppedRunCard({ run, busy, onContinue, onDiscard }: { run: RunRecord; busy: boolean; onContinue: () => void; onDiscard: () => void }) {
  const when = run.updatedAt ? new Date(run.updatedAt).toLocaleString() : null;
  return (
    <section aria-label="Stopped run" className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-card p-3">
      <h3 className="font-medium">The last design run was stopped</h3>
      <p className="text-xs text-muted-foreground">
        The server stopped{when ? ` (${when})` : ''} while the agents were working. Their finished steps are saved: Continue goes on from
        the last one and pays only for what is left.
      </p>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={onContinue}><Play aria-hidden /> Continue</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onDiscard}>Discard</Button>
      </div>
    </section>
  );
}
