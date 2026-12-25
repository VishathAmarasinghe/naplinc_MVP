import { useEffect, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Plus, Trash2, X } from 'lucide-react';
import { BLOCK_TEXT, COLUMN_WIDTH, CROSS, TABLE_COLUMNS_MAX, TABLE_ROWS_MAX, TABLE_STYLES, TICK } from '@vb/blocks';
import type { BlockNode } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { edit } from '../editor/store.ts';
import { Choice, Line, Slide, Tool } from '../editor/ui/fields.tsx';
import { Cell, CellGrid, type At } from './CellGrid.tsx';
import { Tick, WordField } from './ChartPanel.tsx';
import { Fold, PanelTitle } from './controls.tsx';
import { freeIds, setData, setOne, StyleChoice, TableColours, tableOf } from './drawn.tsx';
import { addColumn, moveColumn, newCells, pasteTable, removeColumn } from './gridOps.ts';

export const addTableRow = (node: BlockNode, after = tableOf(node).rows.length - 1): boolean => {
  const data = tableOf(node);
  return edit([{ op: 'blockItem', id: node.id, path: 'rows', action: 'add', afterId: data.rows[after]?.id ?? null, item: { id: freeIds()(), cells: newCells(data) } }], { label: 'Add row' });
};
export const addTableColumn = (node: BlockNode, after?: number): boolean => setData(node, addColumn(tableOf(node), freeIds()(), after), 'Add column');

export function TablePanel({ node, item }: { node: BlockNode; item: string | null }) {
  const data = tableOf(node);
  const [at, setAt] = useState<At | null>(null);
  const [said, say] = useState<string | null>(null);
  useEffect(() => { const row = data.rows.findIndex((r) => r.id === item); if (row >= 0) setAt((was) => ({ row, col: Math.min(was?.col ?? 0, data.columns.length - 1) })); }, [item]);

  const row = at && at.row >= 0 ? data.rows[at.row] : undefined;
  const column = at ? data.columns[at.col] : undefined;
  const cols = `repeat(${data.columns.length}, minmax(${data.columns.length > 3 ? 88 : 72}px, 1fr))`;
  const moveRow = (by: 1 | -1) => {
    const i = at!.row;
    edit([{ op: 'blockItem', id: node.id, path: 'rows', action: 'move', itemId: row!.id, afterId: by === 1 ? data.rows[i + 1]!.id : i >= 2 ? data.rows[i - 2]!.id : null }], { label: 'Move row' });
    setAt({ ...at!, row: i + by });
  };
  const ofColumn = (field: string, value: unknown, label: string, slider = false) => setOne(node, `columns.${at!.col}.${field}`, value, label, slider);
  const mark = (text: string) => setOne(node, `rows.${at!.row}.cells.${at!.col}`, text, 'Put a mark');

  return (
    <section aria-label="Table" className="space-y-5">
      <div className="space-y-2">
        <PanelTitle>Cells</PanelTitle>
        <CellGrid label="Cells of the table" onAt={setAt} onPaste={(to, cells) => { const next = pasteTable(data, to, cells, freeIds()); setData(node, next.data, 'Paste cells'); say(next.left); }}>
          {data.head ? (
            <div className="grid bg-muted/50 font-medium" style={{ gridTemplateColumns: cols }}>
              {data.columns.map((c, x) => <Cell key={c.id} at={{ row: -1, col: x }} label={`Header of column ${x + 1}`} value={c.name} max={40} node={node.id} path={`data.columns.${x}.name`} placeholder="Header" />)}
            </div>
          ) : null}
          {data.rows.map((r, y) => (
            <div key={r.id} role="row" aria-current={at?.row === y || undefined} className="grid aria-[current]:bg-primary/5" style={{ gridTemplateColumns: cols }}>
              {r.cells.map((text, x) => <Cell key={data.columns[x]!.id} at={{ row: y, col: x }} label={`Row ${y + 1}, column ${x + 1}`} value={text} max={80} node={node.id} path={`data.rows.${y}.cells.${x}`} />)}
            </div>
          ))}
        </CellGrid>
        {said ? <p role="alert" className="text-xs text-destructive">{said}</p> : null}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" disabled={data.rows.length >= TABLE_ROWS_MAX} onClick={() => addTableRow(node, row ? at!.row : undefined)}><Plus /> Add row</Button>
          <Button size="sm" variant="outline" disabled={data.columns.length >= TABLE_COLUMNS_MAX} onClick={() => addTableColumn(node, column ? at!.col : undefined)}><Plus /> Add column</Button>
        </div>
        {data.rows.length >= TABLE_ROWS_MAX ? <p className="text-xs text-muted-foreground">A table has at most {TABLE_ROWS_MAX} rows, so that it can be read on a phone.</p> : null}
        {data.columns.length >= TABLE_COLUMNS_MAX ? <p className="text-xs text-muted-foreground">A table has at most {TABLE_COLUMNS_MAX} columns, so that it can be read on a phone.</p> : null}
        {row ? (
          <div role="group" aria-label="Selected row" className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <span className="mr-auto">Row {at!.row + 1}</span>
            <Tool label="Put a tick" onClick={() => mark(TICK)}><Check /></Tool>
            <Tool label="Put a cross" onClick={() => mark(CROSS)}><X /></Tool>
            <Line />
            <Tool label="Row up" disabled={at!.row === 0} onClick={() => moveRow(-1)}><ArrowUp /></Tool>
            <Tool label="Row down" disabled={at!.row === data.rows.length - 1} onClick={() => moveRow(1)}><ArrowDown /></Tool>
            <Tool label="Remove row" disabled={data.rows.length < 2} onClick={() => { edit([{ op: 'blockItem', id: node.id, path: 'rows', action: 'remove', itemId: row.id }], { label: 'Remove row' }); setAt(null); }}><Trash2 /></Tool>
          </div>
        ) : null}
        {column ? (
          <div role="group" aria-label="Selected column" className="space-y-2.5 rounded-lg border p-2.5">
            <div className="flex items-center gap-0.5 text-xs text-muted-foreground">
              <span className="mr-auto truncate">Column {at!.col + 1}</span>
              <Tool label="Column to the left" disabled={at!.col === 0} onClick={() => { setData(node, moveColumn(data, at!.col, -1), 'Move column'); setAt({ ...at!, col: at!.col - 1 }); }}><ArrowLeft /></Tool>
              <Tool label="Column to the right" disabled={at!.col === data.columns.length - 1} onClick={() => { setData(node, moveColumn(data, at!.col, 1), 'Move column'); setAt({ ...at!, col: at!.col + 1 }); }}><ArrowRight /></Tool>
              <Tool label="Remove column" disabled={data.columns.length < 2} onClick={() => { setData(node, removeColumn(data, at!.col), 'Remove column'); setAt(null); }}><Trash2 /></Tool>
            </div>
            <Choice label="Alignment of the column" value={column.align ?? 'left'} onValue={(v) => ofColumn('align', v === 'left' ? undefined : v, 'Align column')}
              options={[{ value: 'left', name: 'Left', icon: <AlignLeft /> }, { value: 'center', name: 'Middle', icon: <AlignCenter /> }, { value: 'right', name: 'Right', icon: <AlignRight /> }]} />
            <Slide label="Column width" min={COLUMN_WIDTH[0]} max={COLUMN_WIDTH[1]} step={0.1} value={column.width ?? 1} show={`${Math.round(((column.width ?? 1) / data.columns.reduce((n, c) => n + (c.width ?? 1), 0)) * 100)}%`} onChange={(v) => ofColumn('width', v, 'Column width', true)} />
            {node.design === 'schedule' ? null : <Tick label="Make this column stand out" on={!!column.strong} onChange={(on) => ofColumn('strong', on || undefined, 'Column that stands out')} />}
          </div>
        ) : <p className="text-xs text-muted-foreground">Click a cell to set its row and column. You can paste cells from Excel or Google Sheets.</p>}
      </div>

      <div className="space-y-2"><PanelTitle>Style: {TABLE_STYLES.find((s) => s.id === node.design)?.name}</PanelTitle><StyleChoice node={node} /></div>
      <div className="space-y-3">
        <Tick label="Header with the names of the columns" on={data.head} onChange={(on) => { setOne(node, 'head', on, 'Header'); if (at?.row === -1) setAt(null); }} />
        <WordField node={node} field="note" label="Note under the table" value={data.note} max={120} />
      </div>
      <Fold label="Colours" open><TableColours node={node} /></Fold>
      <Fold label="Sizes" open>
        <div className="space-y-3">
          <Slide label="Text size" min={BLOCK_TEXT[0]} max={BLOCK_TEXT[1]} value={data.size} show={`${data.size}px`} onChange={(v) => setOne(node, 'size', v, 'Text size', true)} />
          <Slide label="Room in the rows" min={4} max={48} value={data.space} show={`${data.space}px`} onChange={(v) => setOne(node, 'space', v, 'Room in the rows', true)} />
          {node.design === 'plain' || node.design === 'prices' || node.design === 'comparison' ? null : <Slide label="Round corners" min={0} max={40} value={data.corners} show={`${data.corners}px`} onChange={(v) => setOne(node, 'corners', v, 'Round corners', true)} />}
        </div>
      </Fold>
    </section>
  );
}
