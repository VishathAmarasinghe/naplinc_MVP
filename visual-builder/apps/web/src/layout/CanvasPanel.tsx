import { useProject } from '../state/projectStore.ts';

/** Canvas area (60%). The renderer arrives in spec 02; for now it shows what is loaded. */
export function CanvasPanel() {
  const meta = useProject((s) => s.meta);
  const design = useProject((s) => s.design);

  return (
    <section className="canvas-panel" data-testid="canvas-panel" aria-label="Canvas">
      {design && meta ? (
        <div className="placeholder">
          <p className="title">{meta.name}</p>
          <p>
            {design.format.kind} · {design.pages.length} {design.pages.length === 1 ? 'page' : 'pages'} · version {design.version}
          </p>
          <p className="muted">The canvas renderer comes in step 2.</p>
        </div>
      ) : (
        <div className="placeholder muted">Create or choose a project to start.</div>
      )}
    </section>
  );
}
