import { CanvasView } from '../canvas/CanvasView.tsx';
import { EditorCanvas } from '../canvas/EditorCanvas.tsx';
import { useChat } from '../chat/chatStore.ts';
import { ConceptPreviewBanner } from '../chat/ConceptPreviewBanner.tsx';
import { useGeneration } from '../chat/generationStore.ts';
import { CheckBadge } from '../checks/CheckBadge.tsx';
import { PageStrip } from '../canvas/PageStrip.tsx';
import { Toolbar } from '../canvas/Toolbar.tsx';
import { Inspector } from '../panels/Inspector.tsx';
import { useProject } from '../state/projectStore.ts';

/** Canvas area (60%): toolbar, the current page, and the page strip. */
export function CanvasPanel() {
  const design = useProject((s) => s.design);
  const pageId = useProject((s) => s.currentPageId);
  const preview = useGeneration((s) => s.preview);
  const closePreview = useGeneration((s) => s.closePreview);
  const engine = useGeneration((s) => s.engine);
  const { running, resume } = useChat();

  return (
    <section data-testid="canvas-panel" aria-label="Canvas" className="flex min-w-0 basis-3/5 flex-col bg-muted">
      {design && pageId ? (
        <>
          <Toolbar />
          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col gap-3 p-6 pt-3">
              {preview ? (
                <>
                  <ConceptPreviewBanner conceptId={preview.conceptId} busy={running} onBack={closePreview} team={engine === 'team'}
                    onUse={() => void resume({ kind: 'pick_concept', action: 'pick', conceptId: preview.conceptId, ...(preview.designHash ? { designHash: preview.designHash } : {}) })} />
                  <div className="min-h-0 flex-1">
                    <CanvasView pageId={preview.design.pages[0]!.id} design={preview.design} />
                  </div>
                </>
              ) : (
                <>
                  <CheckBadge pageId={pageId} />
                  <div className="min-h-0 flex-1">
                    <EditorCanvas pageId={pageId} />
                  </div>
                </>
              )}
            </div>
            <Inspector />
          </div>
          <PageStrip />
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-muted-foreground">Create or choose a project to start.</p>
        </div>
      )}
    </section>
  );
}
