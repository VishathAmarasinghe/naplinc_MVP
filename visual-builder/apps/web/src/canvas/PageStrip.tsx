import { useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react';
import { allocId } from '@vb/ops';
import { MAX_PAGES, type Page } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useProject } from '../state/projectStore.ts';
import { CanvasView } from './CanvasView.tsx';

const THUMB_SCALE = 0.1;

/** An empty page like a new design's, with the current page's background. */
function blankPage(): { op: 'addPage'; afterId: string | null; page: Page } | null {
  const { design, currentPageId } = useProject.getState();
  const current = design?.pages.find((p) => p.id === currentPageId);
  if (!design || !current) return null;
  const ids = structuredClone(design);
  const page: Page = {
    id: allocId(ids, 'p'),
    background: structuredClone(current.background),
    root: { id: allocId(ids, 'n'), tag: 'div', name: 'Page', style: { padding: '64px', display: 'flex', 'flex-direction': 'column', gap: '32px' }, children: [] },
  };
  return { op: 'addPage', afterId: current.id, page };
}

/** Runs a page op and shows the page at `index` of the result (the new one, or the neighbour of a deleted one). */
async function pageOp(op: Parameters<ReturnType<typeof useProject.getState>['applyOps']>[0][number], label: string, show: (pages: Page[]) => number) {
  const r = await useProject.getState().applyOps([op], label);
  const pages = useProject.getState().design?.pages ?? [];
  if (r && pages.length) useProject.getState().setPage(pages[Math.max(0, Math.min(pages.length - 1, show(pages)))]!.id);
}

/** A thumbnail per page; clicking one shows it. Carousels can add, duplicate, delete (after a Yes) and drag pages to reorder. */
export function PageStrip() {
  const pages = useProject((s) => s.design?.pages ?? []);
  const carousel = useProject((s) => s.design?.format.kind === 'carousel');
  const current = useProject((s) => s.currentPageId);
  const setPage = useProject((s) => s.setPage);
  const [open, setOpen] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const index = pages.findIndex((p) => p.id === current);
  const full = pages.length >= MAX_PAGES;

  const toggle = (
    <Button size="xs" variant="ghost" aria-label={open ? 'Hide pages' : 'Show pages'} onClick={() => setOpen((o) => !o)}>
      {open ? <ChevronDown /> : <ChevronUp />} {open ? 'Hide pages' : `Pages (${pages.length})`}
    </Button>
  );

  if (!open) return <div className="flex border-t bg-background px-4 py-1">{toggle}</div>;

  const drop = (targetId: string) => {
    const from = pages.findIndex((p) => p.id === dragId);
    const to = pages.findIndex((p) => p.id === targetId);
    setDragId(null);
    if (from < 0 || to < 0 || from === to) return;
    // Dropping on a page puts the dragged one in its place.
    const afterId = to < from ? (pages[to - 1]?.id ?? null) : pages[to]!.id;
    void pageOp({ op: 'movePage', pageId: dragId!, afterId }, 'Reorder pages', (ps) => ps.findIndex((p) => p.id === dragId));
  };

  return (
    <div className="flex items-stretch border-t bg-background">
      <div className="flex w-36 shrink-0 flex-col gap-1 border-r px-2 py-2">
        {toggle}
        {carousel && !confirming && (
          <>
            <Button
              size="xs" variant="ghost" disabled={full} title={full ? `At most ${MAX_PAGES} pages` : undefined}
              onClick={() => {
                const op = blankPage();
                if (op) void pageOp(op, 'Add page', (ps) => ps.findIndex((p) => p.id === op.page.id));
              }}
            >
              <Plus /> Add page
            </Button>
            {full && <span className="px-2 text-[11px] text-muted-foreground">At most {MAX_PAGES} pages</span>}
            <Button size="xs" variant="ghost" disabled={full || index < 0} onClick={() => current && void pageOp({ op: 'duplicatePage', pageId: current }, 'Duplicate page', () => index + 1)}>
              <Copy /> Duplicate page
            </Button>
            <Button size="xs" variant="ghost" disabled={pages.length <= 1} onClick={() => setConfirming(true)}>
              <Trash2 /> Delete page
            </Button>
          </>
        )}
        {carousel && confirming && (
          <div role="group" aria-label="Confirm delete" className="space-y-1 px-1">
            <p className="text-xs font-medium">Delete page?</p>
            <div className="flex gap-1">
              <Button
                size="xs" variant="destructive"
                onClick={() => {
                  setConfirming(false);
                  if (current) void pageOp({ op: 'deletePage', pageId: current }, 'Delete page', () => index);
                }}
              >
                Yes
              </Button>
              <Button size="xs" variant="outline" onClick={() => setConfirming(false)}>No</Button>
            </div>
          </div>
        )}
      </div>
      <nav aria-label="Pages" className="flex min-w-0 flex-1 gap-3 overflow-x-auto px-4 py-3">
        {pages.map((p, i) => (
          <button
            key={p.id}
            type="button"
            aria-label={`Page ${i + 1}`}
            aria-current={p.id === current ? 'page' : undefined}
            draggable={carousel}
            onDragStart={(e) => {
              setDragId(p.id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', p.id);
            }}
            onDragOver={(e) => dragId && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              drop(p.id);
            }}
            onDragEnd={() => setDragId(null)}
            onClick={() => setPage(p.id)}
            className={cn(
              'group flex shrink-0 flex-col items-center gap-1 rounded-md p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              p.id === current ? 'bg-accent ring-2 ring-primary' : 'hover:bg-accent',
              dragId === p.id && 'opacity-50',
            )}
          >
            <CanvasView pageId={p.id} mode="thumbnail" scale={THUMB_SCALE} />
            <span className="text-xs text-muted-foreground">{i + 1}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
