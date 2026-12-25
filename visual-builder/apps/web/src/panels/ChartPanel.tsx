import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { BLOCK_TEXT, CHART_HEIGHT, chartKind, chartNotes, chartProblem, plainNumber, readNumber, type ChartData } from '@vb/blocks';
import type { BlockNode } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { edit, closeEdit } from '../editor/store.ts';
import { Choice, Slide, Tool } from '../editor/ui/fields.tsx';
import { cn } from '@/lib/utils';
import { Cell, CellGrid, type At } from './CellGrid.tsx';
import { Fold, PanelTitle } from './controls.tsx';
import { ChartColours, chartOf, freeIds, KindChoice, setData, setOne } from './drawn.tsx';
import { addSeries, newRow, pasteChart, removeSeries, seriesMost } from './gridOps.ts';

/** Words of a chart outside its table: shown while they are typed, one undo step for all of them. */
export function WordField({ node, field, label, value, max, empty = null, placeholder }: { node: BlockNode; field: string; label: string; value: string | null; max: number; empty?: '' | null; placeholder?: string }) {
  const key = `field:${node.id}:data.${field}`;
  return (
    <label className="block space-y-1 text-xs">
      <span>{label}</span>
      <Input aria-label={label} value={value ?? ''} maxLength={max} placeholder={placeholder} className="h-8"
        onChange={(e) => edit([{ op: 'set', id: node.id, path: `data.${field}`, value: e.target.value || empty }], { label: `Change ${label.toLowerCase()}`, key, idleMs: 3_000 })} onBlur={() => closeEdit(key)} />
    </label>
  );
}
export const Tick = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /> {label}</label>
);
/** A number as it is typed: without the commas of the drawing, and complete. */
const typed = (v: number | null) => (v === null ? '' : String(v));

const WITH_SCALE = ['column', 'row', 'grouped', 'line', 'lines', 'area'];
const WITH_CORNERS = ['column', 'row', 'grouped', 'progress'];

export function ChartPanel({ node, item }: { node: BlockNode; item: string | null }) {
  const data = chartOf(node);
  const kind = chartKind(node.design)!;
  const [at, setAt] = useState<At | null>(null);
  const [said, say] = useState<string | null>(null);
  // A bar clicked on the page is the row that is worked on.
  useEffect(() => { const row = data.items.findIndex((it) => it.id === item); if (row >= 0) setAt((was) => ({ row, col: was?.row === row ? was.col : 0 })); }, [item]);

  const row = at && at.row >= 0 ? data.items[at.row] : undefined;
  const series = at && at.col > 0 && data.series.length > 1 ? data.series[at.col - 1] : undefined;
  const full = data.items.length >= kind.rows[1];
  const wide = data.series.length >= seriesMost(node.design);
  const without = (id: string) => ({ ...data, items: data.items.filter((it) => it.id !== id) });
  const moveRow = (by: 1 | -1) => {
    const [i, to] = [at!.row, at!.row + by];
    edit([{ op: 'blockItem', id: node.id, path: 'items', action: 'move', itemId: row!.id, afterId: by === 1 ? data.items[i + 1]!.id : i >= 2 ? data.items[i - 2]!.id : null }], { label: 'Move row' });
    setAt({ ...at!, row: to });
  };
  /** A number this kind can draw; else it says why not. */
  const read = (r: number, c: number) => (text: string) => {
    const n = readNumber(text);
    if (n === undefined || (n !== null && Math.abs(n) > 1e12)) return undefined;
    const items = data.items.map((it, i) => (i === r ? { ...it, values: it.values.map((v, k) => (k === c ? n : v)) } : it));
    return chartProblem({ ...data, items }, kind.id) ? undefined : n;
  };
  const bad = (text: string | null) => say(text === null ? null : typeof readNumber(text) === 'number' ? (chartProblem({ ...data, items: [{ ...data.items[0]!, values: data.series.map(() => readNumber(text) as number) }, ...data.items.slice(1)] }, kind.id) ?? 'The number is too large.') : `“${text}” is not a number.`);
  const notes = chartNotes(data, kind.id);
  const cols = `minmax(96px,1fr) repeat(${data.series.length}, ${data.series.length > 2 ? 72 : 84}px)`;
  const unseen = (r: number, c: number) => (kind.one && r > 0) || c >= kind.series;

  return (
    <section aria-label="Chart" className="space-y-5">
      <div className="space-y-2">
        <PanelTitle>Numbers</PanelTitle>
        <CellGrid
          label="Numbers of the chart" onAt={setAt}
          onPaste={(to, cells) => {
            const next = pasteChart(data, kind.id, to, cells, freeIds());
            const no = chartProblem(next.data, kind.id);
            if (no) { say(`Nothing was pasted. ${no}.`); return; }
            setData(node, next.data, 'Paste numbers');
            say(next.left);
          }}
        >
          {data.series.length > 1 || kind.series > 1 ? (
            <div className="grid bg-muted/50 font-medium" style={{ gridTemplateColumns: cols }}>
              <span className="border-r border-b" />
              {data.series.map((s, c) => <Cell key={s.id} at={{ row: -1, col: c + 1 }} label={`Name of number column ${c + 1}`} value={s.name} max={24} node={node.id} path={`data.series.${c}.name`} className={cn('text-right', c >= kind.series && 'opacity-50')} />)}
            </div>
          ) : null}
          {data.items.map((it, r) => (
            <div key={it.id} role="row" aria-current={at?.row === r || undefined} className="grid aria-[current]:bg-primary/5" style={{ gridTemplateColumns: cols }}>
              <Cell at={{ row: r, col: 0 }} label={`Name of row ${r + 1}`} value={it.label} max={40} node={node.id} path={`data.items.${r}.label`} placeholder="Name" className={cn(unseen(r, 0) && 'opacity-50')} />
              {it.values.map((v, c) => <Cell key={data.series[c]!.id} at={{ row: r, col: c + 1 }} label={`Number ${data.series.length > 1 ? `${c + 1} ` : ''}of row ${r + 1}`} value={typed(v)} read={read(r, c)} onBad={bad} node={node.id} path={`data.items.${r}.values.${c}`} placeholder="–" className={cn('text-right tabular-nums', unseen(r, c) && 'opacity-50')} />)}
            </div>
          ))}
        </CellGrid>
        {said ? <p role="alert" className="text-xs text-destructive">{said}</p> : null}
        {row ? (
          <div role="group" aria-label="Selected row" className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <span className="mr-auto truncate">Row {at!.row + 1}{series ? `, ${series.name}` : ''}</span>
            <Tool label="Row up" disabled={at!.row === 0} onClick={() => moveRow(-1)}><ArrowUp /></Tool>
            <Tool label="Row down" disabled={at!.row === data.items.length - 1} onClick={() => moveRow(1)}><ArrowDown /></Tool>
            <Tool label="Remove row" disabled={data.items.length < 2 || !!chartProblem(without(row.id), kind.id)} onClick={() => { edit([{ op: 'blockItem', id: node.id, path: 'items', action: 'remove', itemId: row.id }], { label: 'Remove row' }); setAt(null); }}><Trash2 /></Tool>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" disabled={full} onClick={() => edit([{ op: 'blockItem', id: node.id, path: 'items', action: 'add', afterId: data.items.at(-1)!.id, item: newRow(data, freeIds()()) }], { label: 'Add row' })}><Plus /> Add row</Button>
          {kind.series > 1 ? <Button size="sm" variant="outline" disabled={wide} onClick={() => setData(node, addSeries(data, freeIds()()), 'Add numbers')}><Plus /> Add number column</Button> : null}
          {data.series.length > 1 && series ? <Button size="sm" variant="outline" onClick={() => { setData(node, removeSeries(data, at!.col - 1), 'Remove numbers'); setAt(null); }}><Trash2 /> Remove “{series.name}”</Button> : null}
        </div>
        {full && !kind.one ? <p className="text-xs text-muted-foreground">{kind.name}: at most {kind.rows[1]} rows, so that it can be read on a phone.</p> : null}
        {kind.series > 1 && wide ? <p className="text-xs text-muted-foreground">{kind.name}: at most {kind.series} number columns.</p> : null}
        {notes.map((n) => <p key={n} role="note" className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">{n}</p>)}
        <p className="text-xs text-muted-foreground">You can paste cells from Excel or Google Sheets.</p>
      </div>

      <div className="space-y-2"><PanelTitle>Kind: {kind.name}</PanelTitle><KindChoice node={node} /></div>

      <div className="space-y-3">
        <PanelTitle>Shown</PanelTitle>
        <Choice label="Numbers on the chart" value={!WITH_SCALE.includes(kind.id) && data.show === 'scale' ? 'values' : data.show} onValue={(v: ChartData['show']) => setOne(node, 'show', v, 'Numbers on the chart')}
          options={[{ value: 'values', name: 'Numbers' }, ...(WITH_SCALE.includes(kind.id) ? [{ value: 'scale', name: 'Scale' }] as const : []), { value: 'none', name: 'Neither' }]} />
        <div className="grid grid-cols-2 gap-2">
          <WordField node={node} field="unit" label="Unit" value={data.unit} max={6} empty="" placeholder="%, $, min" />
          {kind.whole && !(kind.id === 'progress' && data.longest) ? <Whole node={node} of={data.of} /> : null}
        </div>
        {data.unit ? <Tick label={`Unit in front, as in ${data.unit.trim()}12`} on={!!data.before} onChange={(on) => setOne(node, 'before', on || undefined, 'Place of the unit')} /> : null}
        {kind.id === 'progress' ? <Tick label="The largest number fills its bar" on={!!data.longest} onChange={(on) => setOne(node, 'longest', on || undefined, 'What fills a bar')} /> : null}
        {kind.id === 'line' || kind.id === 'lines' ? <Tick label="Scale starts at zero" on={data.zero !== false} onChange={(on) => setOne(node, 'zero', on ? undefined : false, 'Start of the scale')} /> : null}
        {kind.id === 'pie' || kind.id === 'donut' ? <Tick label="List of the parts" on={data.names !== false} onChange={(on) => setOne(node, 'names', on ? undefined : false, 'List of the parts')} /> : null}
        {kind.id === 'donut' ? <WordField node={node} field="middle" label="Words in the middle" value={data.middle} max={24} /> : null}
        <WordField node={node} field="note" label="Note under the chart" value={data.note} max={120} placeholder="Where the numbers are from" />
      </div>

      <Fold label="Colours" open><ChartColours node={node} /></Fold>
      <Fold label="Sizes" open>
        <div className="space-y-3">
          <Slide label="Height" min={CHART_HEIGHT[0]} max={CHART_HEIGHT[1]} value={data.height} show={`${Math.round(data.height)}px`} onChange={(v) => setOne(node, 'height', v, 'Height of the chart', true)} />
          <Slide label="Text size" min={BLOCK_TEXT[0]} max={BLOCK_TEXT[1]} value={data.size} show={`${data.size}px`} onChange={(v) => setOne(node, 'size', v, 'Text size', true)} />
          {WITH_CORNERS.includes(kind.id) ? <Slide label="Round ends" min={0} max={40} value={data.corners} show={`${data.corners}px`} onChange={(v) => setOne(node, 'corners', v, 'Round ends', true)} />
            : kind.id === 'ring' ? <Tick label="Round ends" on={data.corners > 0} onChange={(on) => setOne(node, 'corners', on ? 10 : 0, 'Round ends')} /> : null}
        </div>
      </Fold>
    </section>
  );
}

/** What the number is a share of. */
function Whole({ node, of }: { node: BlockNode; of: number }) {
  const [text, setText] = useState<string | null>(null);
  const key = `field:${node.id}:data.of`;
  const n = text === null ? of : readNumber(text);
  const bad = !(typeof n === 'number' && n > 0 && n <= 1e12);
  return (
    <label className="block space-y-1 text-xs">
      <span>Out of</span>
      <Input aria-label="Out of" inputMode="decimal" value={text ?? String(of)} aria-invalid={bad || undefined} title={bad ? 'A number larger than zero' : plainNumber(of)} className="h-8"
        onChange={(e) => { setText(e.target.value); const v = readNumber(e.target.value); if (typeof v === 'number' && v > 0 && v <= 1e12) edit([{ op: 'set', id: node.id, path: 'data.of', value: v }], { label: 'Change the whole', key, idleMs: 3_000 }); }}
        onBlur={() => { setText(null); closeEdit(key); }} />
    </label>
  );
}
