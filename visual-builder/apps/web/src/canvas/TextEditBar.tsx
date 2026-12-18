import { useState } from 'react';
import { Bold, Eraser, Highlighter, Italic, Palette, SquareDashed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProject } from '../state/projectStore.ts';
import type { Rect } from './bridge.ts';
import { colourWords, toggleMark, toggleWordStyle, type Mark } from './textEdit.ts';

/** Base tokens only (variants follow their base). */
const baseTokens = (tokens: Record<string, string>) => Object.entries(tokens).filter(([k]) => !/-(dark|light)$/.test(k));

/**
 * Floats above the text being edited: highlight, bold, italic and colour for the selected words.
 * Buttons keep the iframe's text selection (no focus change on press), so colours are theme swatches, not a picker.
 */
export function TextEditBar({ doc, rect, scale }: { doc: Document; rect: Rect; scale: number }) {
  const tokens = useProject((s) => s.design?.tokens ?? {});
  const [colours, setColours] = useState(false);
  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    fn();
  };
  const keep = (e: React.MouseEvent | React.PointerEvent) => e.preventDefault();
  return (
    <div
      role="toolbar"
      aria-label="Text"
      className="pointer-events-auto absolute z-10 flex -translate-y-full flex-col gap-1 rounded-md border bg-background p-1 shadow-md"
      style={{ left: rect.x * scale, top: Math.max(rect.y * scale - 6, colours ? 70 : 36) }}
      onPointerDown={keep}
      onMouseDown={keep}
    >
      <div className="flex gap-1">
        <Button size="xs" variant="ghost" onClick={act(() => toggleMark(doc, 'accent' as Mark))}><Highlighter /> Highlight</Button>
        <Button size="xs" variant="ghost" onClick={act(() => toggleMark(doc, 'primary'))}><SquareDashed /> Highlight box</Button>
        <Button size="xs" variant="ghost" onClick={act(() => toggleMark(doc, null))}><Eraser /> Clear highlight</Button>
        <Button size="icon-xs" variant="ghost" aria-label="Bold" onClick={act(() => toggleWordStyle(doc, 'bold'))}><Bold /></Button>
        <Button size="icon-xs" variant="ghost" aria-label="Italic" onClick={act(() => toggleWordStyle(doc, 'italic'))}><Italic /></Button>
        <Button size="icon-xs" variant={colours ? 'secondary' : 'ghost'} aria-label="Word colour" aria-expanded={colours} onClick={act(() => setColours((c) => !c))}><Palette /></Button>
      </div>
      {colours && (
        <div role="group" aria-label="Word colours" className="flex items-center gap-1 px-1 pb-0.5">
          {baseTokens(tokens).map(([name, value]) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={`Word colour ${name}`}
              className="size-5 rounded-full border shadow-xs"
              style={{ background: value }}
              onClick={act(() => colourWords(doc, `$${name}`))}
            />
          ))}
          <Button size="xs" variant="ghost" onClick={act(() => colourWords(doc, null))}>Part colour</Button>
        </div>
      )}
    </div>
  );
}
