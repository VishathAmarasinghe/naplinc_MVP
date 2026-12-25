import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { closeEdit, edit } from '../editor/store.ts';
import { parsePaste } from './gridOps.ts';

/** The small table in which the numbers of a chart and the words of a table are typed. It moves and pastes like a sheet. */

export type At = { row: number; col: number };
type GridProps = {
  label: string;
  /** Every step shows on the page at once, and what is typed into one cell is one undo step. */
  onPaste: (at: At, cells: string[][]) => void;
  onAt: (at: At) => void;
  children: React.ReactNode;
};

const cellAt = (grid: Element, at: At) => grid.querySelector<HTMLInputElement>(`[data-cell="${at.row},${at.col}"]`);

export function CellGrid({ label, onPaste, onAt, children }: GridProps) {
  const box = useRef<HTMLDivElement>(null);
  const placeOf = (el: EventTarget): At | null => {
    const at = (el as Element).closest?.('[data-cell]')?.getAttribute('data-cell')?.split(',').map(Number);
    return at ? { row: at[0]!, col: at[1]! } : null;
  };
  const go = (at: At) => { const el = box.current && cellAt(box.current, at); if (el) { el.focus(); el.select(); } return !!el; };
  return (
    <div
      ref={box} role="group" aria-label={label} className="overflow-x-auto rounded-lg border"
      onFocus={(e) => { const at = placeOf(e.target); if (at) onAt(at); }}
      onKeyDown={(e) => {
        const at = placeOf(e.target);
        if (!at || e.nativeEvent.isComposing) return;
        const input = e.target as HTMLInputElement;
        const [start, end] = [input.selectionStart ?? 0, input.selectionEnd ?? 0];
        const all = start === 0 && end === input.value.length;
        const step = e.key === 'Enter' ? { row: e.shiftKey ? -1 : 1, col: 0 } : e.key === 'ArrowDown' ? { row: 1, col: 0 } : e.key === 'ArrowUp' ? { row: -1, col: 0 }
          // Sideways only from the end of the words, so that the arrows still move inside them.
          : e.key === 'ArrowLeft' && !e.shiftKey && (all || end === 0) ? { row: 0, col: -1 } : e.key === 'ArrowRight' && !e.shiftKey && (all || start === input.value.length) ? { row: 0, col: 1 } : null;
        if (!step) return;
        if (go({ row: at.row + step.row, col: at.col + step.col })) e.preventDefault();
        else if (e.key === 'Enter') input.blur();
      }}
      onPaste={(e) => {
        const at = placeOf(e.target);
        const text = e.clipboardData.getData('text/plain');
        if (!at || !/[\t\n]/.test(text.replace(/[\r\n]+$/, ''))) return; // one value goes into the cell as usual
        e.preventDefault();
        (e.target as HTMLElement).blur();
        onPaste(at, parsePaste(text));
        go(at);
      }}
    >
      <div className="w-max min-w-full">{children}</div>
    </div>
  );
}

/** One cell. What is typed is sent after a short pause, also when the cell is not left. `read` gives the value to save, or undefined when the words are none; then the old value comes back. */
export function Cell({ at, label, value, node, path, read = (t) => t, onBad, max, className, placeholder }: {
  at: At; label: string; value: string; node: string; path: string; read?: (text: string) => unknown; onBad?: (text: string | null) => void; max?: number; className?: string; placeholder?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const bad = text !== null && read(text) === undefined;
  const key = `cell:${node}:${path}`;
  return (
    <input
      data-cell={`${at.row},${at.col}`} aria-label={label} aria-invalid={bad || undefined} value={text ?? value} maxLength={max} placeholder={placeholder} size={1} autoComplete="off" spellCheck={false}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        const v = read(next);
        if (v !== undefined) { onBad?.(null); edit([{ op: 'set', id: node, path, value: v }], { label: 'Edit cell', key, idleMs: 3_000 }); }
      }}
      onBlur={() => { if (bad) onBad?.(text); setText(null); closeEdit(key); }}
      className={cn('h-8 w-full min-w-0 border-r border-b border-border bg-transparent px-2 text-xs outline-none last:border-r-0 focus:bg-primary/5 focus:ring-1 focus:ring-primary focus:ring-inset aria-invalid:ring-1 aria-invalid:ring-destructive aria-invalid:ring-inset', className)}
    />
  );
}
