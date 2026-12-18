import { cn } from '@/lib/utils';
import { useProject } from '../state/projectStore.ts';
import { CanvasView } from './CanvasView.tsx';

const THUMB_SCALE = 0.12;

/** A thumbnail per page; clicking one shows that page on the canvas. */
export function PageStrip() {
  const pages = useProject((s) => s.design?.pages ?? []);
  const current = useProject((s) => s.currentPageId);
  const setPage = useProject((s) => s.setPage);
  return (
    <nav aria-label="Pages" className="flex gap-3 overflow-x-auto border-t bg-background px-4 py-3">
      {pages.map((p, i) => (
        <button
          key={p.id}
          type="button"
          aria-label={`Page ${i + 1}`}
          aria-current={p.id === current ? 'page' : undefined}
          onClick={() => setPage(p.id)}
          className={cn(
            'group flex shrink-0 flex-col items-center gap-1 rounded-md p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            p.id === current ? 'bg-accent ring-2 ring-primary' : 'hover:bg-accent',
          )}
        >
          <CanvasView pageId={p.id} mode="thumbnail" scale={THUMB_SCALE} />
          <span className="text-xs text-muted-foreground">{i + 1}</span>
        </button>
      ))}
    </nav>
  );
}
