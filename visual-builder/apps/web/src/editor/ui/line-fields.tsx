import { isLine, lineLook } from '@vb/ops';
import type { LineEnd, LineStyle } from '@vb/schema';
import { lineStyleNow, setLine, setLineStyle } from '../surface.ts';
import { nodeOf } from '../store.ts';
import { Choice } from './fields.tsx';

const STYLES: { value: LineStyle; name: string }[] = [{ value: 'solid', name: 'Solid' }, { value: 'dashed', name: 'Dashed' }, { value: 'dotted', name: 'Dotted' }];
const ENDS: { value: LineEnd | 'none'; name: string }[] = [{ value: 'none', name: 'None' }, { value: 'arrow', name: 'Arrow' }, { value: 'dot', name: 'Dot' }, { value: 'square', name: 'Square' }];

/** Solid, dashed or dotted; a straight line also has a sign at each end. Nothing for other drawings. */
export function LineFields({ id }: { id: string }) {
  const node = nodeOf(id);
  const line = node && isLine(node) ? lineLook(node) : null;
  const style = line ? line.style : lineStyleNow(id)?.style;
  if (!style) return null;
  return (
    <div className="space-y-3 text-xs">
      <Choice label="Kind of line" value={style} options={STYLES} onValue={(v) => (line ? setLine(id, { style: v }) : setLineStyle(id, v))} />
      {line ? (['start', 'end'] as const).map((side) => (
        <div key={side} className="space-y-1.5">
          <span>{side === 'start' ? 'Left end' : 'Right end'}</span>
          <Choice label={side === 'start' ? 'Left end' : 'Right end'} value={line[side] ?? 'none'} options={ENDS} onValue={(v) => setLine(id, { [side]: v === 'none' ? null : v })} />
        </div>
      )) : null}
    </div>
  );
}
