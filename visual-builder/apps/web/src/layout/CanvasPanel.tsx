import { EditorCanvas } from '../canvas/EditorCanvas.tsx';
import { PageStrip } from '../canvas/PageStrip.tsx';
import { Toolbar } from '../canvas/Toolbar.tsx';
import { Inspector } from '../panels/Inspector.tsx';
import { useProject } from '../state/projectStore.ts';

/** Canvas area (60%): toolbar, the current page, and the page strip. */
export function CanvasPanel() {
  const design = useProject((s) => s.design);
  const pageId = useProject((s) => s.currentPageId);

  return (
    <section data-testid="canvas-panel" aria-label="Canvas" className="flex min-w-0 basis-3/5 flex-col bg-muted">
      {design && pageId ? (
        <>
          <Toolbar />
          <div className="flex min-h-0 flex-1">
            <div className="min-w-0 flex-1 p-6">
              <EditorCanvas pageId={pageId} />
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
