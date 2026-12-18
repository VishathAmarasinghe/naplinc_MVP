import { Badge } from '@/components/ui/badge';
import { useProject } from '../state/projectStore.ts';

/** Canvas area (60%). The renderer arrives in spec 02 inside a sandboxed iframe; for now it shows what is loaded. */
export function CanvasPanel() {
  const meta = useProject((s) => s.meta);
  const design = useProject((s) => s.design);

  return (
    <section data-testid="canvas-panel" aria-label="Canvas" className="flex min-w-0 basis-3/5 items-center justify-center bg-muted">
      {design && meta ? (
        <div className="grid justify-items-center gap-2 text-center">
          <p className="font-heading text-lg font-semibold">{meta.name}</p>
          <div className="flex gap-2">
            <Badge variant="secondary">{design.format.kind}</Badge>
            <Badge variant="outline">{design.pages.length} {design.pages.length === 1 ? 'page' : 'pages'}</Badge>
            <Badge variant="outline">version {design.version}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">The canvas renderer comes in step 2.</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Create or choose a project to start.</p>
      )}
    </section>
  );
}
