import { Button } from '@/components/ui/button';

/**
 * Over the canvas while a concept is previewed read-only: use it (saves exactly this design, picked by its id) or go back.
 * With the two agents it is a draft, and using it starts the designer's polish.
 */
export function ConceptPreviewBanner({ conceptId, onUse, onBack, busy, team = false }: { conceptId: string; onUse: () => void; onBack: () => void; busy: boolean; team?: boolean }) {
  return (
    <div role="status" aria-label="Concept preview" className="flex items-center gap-3 rounded-md border bg-card px-3 py-2 text-sm">
      <span>Previewing {team ? 'draft' : 'concept'} {conceptId.replace(/^c/, '')}</span>
      <span aria-hidden>·</span>
      <Button size="sm" disabled={busy} onClick={onUse}>{team ? 'Use and polish this' : 'Use this'}</Button>
      <span aria-hidden>·</span>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onBack}>Back</Button>
    </div>
  );
}
