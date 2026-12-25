import { useState } from 'react';
import { CircleAlert, CircleCheck, MessageSquareWarning, Wand2 } from 'lucide-react';
import { autoFit, hasImageLayer, isFitIssue } from '@vb/checks';
import { checkId } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useRenderCtx } from '../canvas/useRenderCtx.ts';
import { useChat } from '../chat/chatStore.ts';
import { useProject } from '../state/projectStore.ts';
import { useChecks } from './checksStore.ts';
import { offscreenMeasure } from './offscreenMeasure.ts';

const NONE: never[] = [];

/**
 * Green when the page passes; red with the first problem otherwise, with Auto-fit when it is overflow Auto-fit can work on
 * and "Fix in chat", which sends the problem's check id so the agent has to clear that one.
 * Its height never changes, and more to say stands over the canvas: the post must not jump while somebody works on it.
 */
export function CheckBadge({ pageId }: { pageId: string }) {
  const items = useChecks((s) => (s.pageId === pageId ? s.items : NONE));
  const measured = useChecks((s) => s.pageId === pageId);
  const lastMs = useChecks((s) => s.lastMs);
  const fitIds = useChecks((s) => (s.pageId === pageId ? s.fitIds : NONE));
  const chatRunning = useChat((s) => s.running);
  const send = useChat((s) => s.send);
  const photo = useProject((s) => !!s.design?.pages.find((p) => p.id === pageId && hasImageLayer(p)));
  const ctx = useRenderCtx('canvas');
  const [fitting, setFitting] = useState(false);
  const [splitNeeded, setSplitNeeded] = useState(false);
  if (!measured) return <div className="h-9" />;
  const first = items[0];
  const offerFit = !!first && isFitIssue(first) && fitIds.includes(checkId(first));

  const fit = async () => {
    const { design, brand, applyOps, showToast } = useProject.getState();
    if (!design || !brand || !ctx || !first) return;
    setFitting(true);
    try {
      const r = await autoFit({ design, pageId, brand, target: checkId(first), measure: (d) => offscreenMeasure(d, pageId, ctx) });
      if (r.ops.length) await applyOps(r.ops, 'Auto-fit');
      setSplitNeeded(r.result === 'split-needed');
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setFitting(false);
    }
  };

  return (
    <div className="relative">
      <div
        role="status"
        data-testid="check-badge"
        data-state={first ? 'error' : 'pass'}
        data-ms={lastMs === null ? undefined : Math.round(lastMs)}
        className={cn(
          'flex h-9 items-center gap-2 rounded-md border px-2.5 text-xs',
          first ? 'border-red-300 bg-red-50 text-red-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900',
        )}
      >
        {first ? <CircleAlert className="size-3.5 shrink-0" /> : <CircleCheck className="size-3.5 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">{first ? first.message : 'All checks pass'}</span>
        {photo && <span className="shrink-0 opacity-70 max-xl:hidden">Contrast is estimated over photos</span>}
        {first && items.length > 1 && <span className="shrink-0 text-red-700/80">+{items.length - 1} more</span>}
        {offerFit && (
          <Button size="xs" variant="outline" disabled={fitting || !ctx} onClick={() => void fit()}>
            <Wand2 /> {fitting ? 'Fitting…' : 'Auto-fit'}
          </Button>
        )}
        {first && (
          <Button size="xs" variant="outline" disabled={chatRunning || fitting} onClick={() => void send(`Fix this problem: ${first.message}`, undefined, undefined, [checkId(first)])}>
            <MessageSquareWarning /> Fix in chat
          </Button>
        )}
      </div>
      {splitNeeded && offerFit && (
        <div className="absolute inset-x-0 bottom-full z-30 mb-3 flex items-center gap-2 rounded-md border bg-card px-2.5 py-2 text-xs shadow-lg">
          <span>No text size clears this, so nothing was changed. Split the page in two, or shorten the text?</span>
          <Button size="xs" variant="outline" disabled title="Splitting pages comes later">Split</Button>
        </div>
      )}
    </div>
  );
}
