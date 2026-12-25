import { CanvasView } from '../canvas/CanvasView.tsx';
import { PageStrip } from '../canvas/PageStrip.tsx';
import { useChat } from '../chat/chatStore.ts';
import { ConceptPreviewBanner } from '../chat/ConceptPreviewBanner.tsx';
import { useGeneration } from '../chat/generationStore.ts';
import { CheckBadge } from '../checks/CheckBadge.tsx';
import { useLiveChecks } from '../checks/useLiveChecks.ts';
import { Canvas } from '../editor/ui/canvas.tsx';
import { HistoryDialog } from '../editor/ui/history.tsx';
import '../editor/testing.ts';
import { useProject } from '../state/projectStore.ts';
import { Toolbar } from './Toolbar.tsx';

/** The middle: the toolbar and the open page, or a draft of the agents shown instead of it. */
export function CanvasPanel() {
  const pageId = useProject((s) => s.currentPageId);
  // Only carousels made before have several pages.
  const several = useProject((s) => s.design?.format.kind === 'carousel');
  const preview = useGeneration((s) => s.preview);
  const closePreview = useGeneration((s) => s.closePreview);
  const engine = useGeneration((s) => s.engine);
  const { running, resume } = useChat();

  return (
    <section data-testid="canvas-panel" aria-label="Canvas" className="flex min-w-0 flex-1 flex-col bg-muted">
      {pageId ? (
        <>
          <Toolbar />
          {preview ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 p-6 pt-3">
              <ConceptPreviewBanner conceptId={preview.conceptId} busy={running} onBack={closePreview} team={engine === 'team'}
                onUse={() => void resume({ kind: 'pick_concept', action: 'pick', conceptId: preview.conceptId, ...(preview.designHash ? { designHash: preview.designHash } : {}) })} />
              <div className="min-h-0 flex-1">
                <CanvasView pageId={preview.design.pages[0]!.id} design={preview.design} />
              </div>
            </div>
          ) : <EditedPage pageId={pageId} />}
          {several ? <PageStrip /> : null}
          <HistoryDialog />
        </>
      ) : null}
    </section>
  );
}

function EditedPage({ pageId }: { pageId: string }) {
  useLiveChecks(pageId);
  return <Canvas><CheckBadge pageId={pageId} /></Canvas>;
}
