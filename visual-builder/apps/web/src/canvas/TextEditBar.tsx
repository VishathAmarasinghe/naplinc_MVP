import { Eraser, Highlighter, SquareDashed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Rect } from './bridge.ts';
import { toggleMark, type Mark } from './textEdit.ts';

/** Floats above the text being edited. Buttons keep the iframe's text selection (no focus change on press). */
export function TextEditBar({ doc, rect, scale }: { doc: Document; rect: Rect; scale: number }) {
  const act = (mark: Mark | null) => (e: React.MouseEvent) => {
    e.preventDefault();
    toggleMark(doc, mark);
  };
  const keep = (e: React.MouseEvent | React.PointerEvent) => e.preventDefault();
  return (
    <div
      role="toolbar"
      aria-label="Text"
      className="pointer-events-auto absolute z-10 flex -translate-y-full gap-1 rounded-md border bg-background p-1 shadow-md"
      style={{ left: rect.x * scale, top: Math.max(rect.y * scale - 6, 36) }}
      onPointerDown={keep}
      onMouseDown={keep}
    >
      <Button size="xs" variant="ghost" onClick={act('accent')}><Highlighter /> Highlight</Button>
      <Button size="xs" variant="ghost" onClick={act('primary')}><SquareDashed /> Highlight box</Button>
      <Button size="xs" variant="ghost" onClick={act(null)}><Eraser /> Clear highlight</Button>
    </div>
  );
}
