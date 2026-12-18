import { ArrowUpLeft, Redo2, Trash2, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useProject } from '../state/projectStore.ts';
import { deleteSelection, goToParent, isPageRoot } from './useSelection.ts';

/** Project name and version, with Undo and Redo through the version history. */
export function Toolbar() {
  const meta = useProject((s) => s.meta);
  const design = useProject((s) => s.design);
  const undo = useProject((s) => s.undo);
  const redo = useProject((s) => s.redo);
  const selection = useProject((s) => s.selection);
  if (!meta || !design) return null;
  const canDelete = selection !== null && !selection.itemId && !isPageRoot(design, selection);
  return (
    <div className="flex items-center gap-3 border-b bg-background px-4 py-2">
      <span className="truncate font-heading text-sm font-semibold">{meta.name}</span>
      <Badge variant="secondary">{design.format.kind}</Badge>
      <Badge variant="outline">version {design.version}</Badge>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="sm" aria-label="Select parent" disabled={selection === null} onClick={goToParent}>
          <ArrowUpLeft /> Parent
        </Button>
        <Button variant="ghost" size="sm" aria-label="Delete" disabled={!canDelete} onClick={deleteSelection}>
          <Trash2 /> Delete
        </Button>
        <Button variant="ghost" size="sm" aria-label="Undo" disabled={meta.undo.length === 0} onClick={() => void undo()}>
          <Undo2 /> Undo
        </Button>
        <Button variant="ghost" size="sm" aria-label="Redo" disabled={meta.redo.length === 0} onClick={() => void redo()}>
          <Redo2 /> Redo
        </Button>
      </div>
    </div>
  );
}
