import { Button } from '@/components/ui/button';

/** Over the canvas while a concept is previewed read-only: use it (saves exactly this design, picked by its id) or go back. */
export function ConceptPreviewBanner({ conceptId, onUse, onBack, busy }: { conceptId: string; onUse: () => void; onBack: () => void; busy: boolean }) {
  return (
    <div role="status" aria-label="Concept preview" className="flex items-center gap-3 rounded-md border bg-card px-3 py-2 text-sm">
      <span>Previewing concept {conceptId.replace(/^c/, '')}</span>
      <span aria-hidden>·</span>
      <Button size="sm" disabled={busy} onClick={onUse}>Use this</Button>
      <span aria-hidden>·</span>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onBack}>Back</Button>
    </div>
  );
}
