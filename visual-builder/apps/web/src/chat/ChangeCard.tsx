import { useEffect, useState } from 'react';
import { describeOp, describeSkipped } from '@vb/ops';
import { Button } from '@/components/ui/button';
import { api } from '../api.ts';
import { useProject } from '../state/projectStore.ts';
import { useChat } from './chatStore.ts';
import { reviewLine, type Change, type DesignReview } from './runReducer.ts';

/**
 * What one agent message changed (the user's change first, then what it also adjusted while polishing), the operations
 * it skipped, the design review's result, and an Undo for the whole change.
 */
export function ChangeCard({ change, reviews = [] }: { change: Change; reviews?: DesignReview[] }) {
  const design = useProject((s) => s.design);
  const projectId = useProject((s) => s.meta?.id);
  const undone = useChat((s) => (change.entryId ? Boolean(s.undone[change.entryId]) : false));
  const undoChange = useChat((s) => s.undoChange);
  const [title, setTitle] = useState('Changes');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!projectId || !change.entryId) return;
    let live = true;
    api.listOps(projectId)
      .then((log) => { const label = log.find((e) => e.id === change.entryId)?.label; if (live && label) setTitle(label); })
      .catch(() => {});
    return () => { live = false; };
  }, [projectId, change.entryId]);

  if (!design) return null;
  const split = change.polishFrom ?? change.applied.length;
  const asked = change.applied.slice(0, split);
  const polished = change.applied.slice(split);
  const review = reviewLine(reviews);
  return (
    <div data-testid="change-card" className="flex flex-col gap-1.5 rounded-md border px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{change.entryId ? title : 'Nothing changed'}</span>
        {change.entryId && (undone
          ? <span className="text-muted-foreground">Undone</span>
          : (
            <Button size="xs" variant="outline" disabled={busy}
              onClick={async () => { setBusy(true); await undoChange(change.entryId!); setBusy(false); }}>
              Undo
            </Button>
          ))}
      </div>
      <ul className="flex flex-col gap-0.5">
        {asked.map((op, i) => <li key={`a${i}`}>{describeOp(op, design)}</li>)}
        {change.skipped.map((s, i) => <li key={`s${i}`} className="text-muted-foreground">{describeSkipped(s, design)}</li>)}
      </ul>
      {polished.length > 0 && (
        <div data-testid="also-adjusted" className="flex flex-col gap-0.5">
          <span className="font-medium">Also adjusted</span>
          <ul className="flex flex-col gap-0.5">
            {polished.map((op, i) => <li key={`p${i}`}>{describeOp(op, design)}</li>)}
          </ul>
        </div>
      )}
      {review && <span data-testid="review-line" className="text-muted-foreground">{review}</span>}
    </div>
  );
}
