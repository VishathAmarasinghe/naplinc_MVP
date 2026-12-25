import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { getBlock, PALETTES } from '@vb/blocks';
import { findNode, getAt } from '@vb/ops';
import type { BlockNode, Operation } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { blockName, plainName } from '../editor/names.ts';
import { useProject } from '../state/projectStore.ts';
import { addItemOp, canAdd, canRemove, itemsOf } from './blockOps.ts';
import { PanelTitle } from './controls.tsx';
import { IconPicker } from './IconPicker.tsx';

const paletteName = (p: string) => (p === 'brand' ? 'Of the post' : plainName(p));
type FieldSpec = ReturnType<typeof getBlock>['editor'][number];

const send = (ops: Operation[], label: string) => void useProject.getState().applyOps(ops, label);

/** A text or number field that commits on blur or Enter, only when the value changed. */
function FieldInput({ label, kind, value, onCommit }: { label: string; kind: FieldSpec['kind']; value: unknown; onCommit: (v: unknown) => void }) {
  const shown = value === null || value === undefined ? '' : String(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const numeric = kind === 'number' || kind === 'percent';
  const commit = () => {
    if (text === shown) return;
    if (numeric) {
      const n = Number(text);
      if (text.trim() === '' || !Number.isFinite(n)) return setText(shown);
      onCommit(n);
    } else onCommit(text);
  };
  return (
    <Input
      aria-label={label}
      inputMode={numeric ? 'decimal' : undefined}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      className="h-7"
    />
  );
}

function Field({ block, spec, base, label }: { block: BlockNode; spec: FieldSpec; base: string; label: string }) {
  const path = base ? `${base}.${spec.path}` : spec.path;
  const value = getAt(block.data, path.split('.'));
  const set = (v: unknown) => send([{ op: 'set', id: block.id, path: `data.${path}`, value: v }], label);
  if (spec.kind === 'icon') return <IconPicker label={label} value={String(value ?? '')} onPick={set} />;
  if (spec.kind === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" aria-label={label} checked={!!value} onChange={(e) => set(e.target.checked)} /> {label}
      </label>
    );
  }
  return <FieldInput label={label} kind={spec.kind} value={value} onCommit={set} />;
}

/** Fields, list items (add, remove, reorder), design and palette for the selected block or block item. */
export function BlockPanel({ nodeId, itemId }: { nodeId: string; itemId?: string }) {
  const design = useProject((s) => s.design);
  const block = design ? (findNode(design, nodeId)?.node as BlockNode | undefined) : undefined;
  if (!design || !block || block.type !== 'block') return null;
  const def = getBlock(block.block);
  const plain = def.editor.filter((f) => !f.list);

  return (
    <section aria-label="Block" className="space-y-4">
      <PanelTitle>{block.name ?? blockName(block.block)}</PanelTitle>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-xs">Design</Label>
          <Select items={def.designs.map((d) => ({ value: d, label: plainName(d) }))} value={block.design} onValueChange={(d) => d && send([{ op: 'set', id: nodeId, path: 'design', value: d }], 'Block design')}>
            <SelectTrigger aria-label="Design" className="h-7 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{def.designs.map((d) => <SelectItem key={d} value={d}>{plainName(d)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Palette</Label>
          <Select items={Object.keys(PALETTES).map((p) => ({ value: p, label: paletteName(p) }))} value={block.palette ?? 'brand'} onValueChange={(p) => p && send([{ op: 'set', id: nodeId, path: 'palette', value: p }], 'Block palette')}>
            <SelectTrigger aria-label="Palette" className="h-7 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.keys(PALETTES).map((p) => <SelectItem key={p} value={p}>{paletteName(p)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {plain.map((f) => (
        <div key={f.path} className="space-y-1">
          <Label className="text-xs">{f.label}</Label>
          <Field block={block} spec={f} base="" label={f.label} />
        </div>
      ))}

      {Object.entries(def.lists).map(([listPath, spec]) => {
        const items = itemsOf(block, listPath);
        const fields = def.editor.filter((f) => f.list === listPath);
        const addable = canAdd(block, listPath);
        const removable = canRemove(block, listPath);
        return (
          <div key={listPath} role="list" aria-label={`List ${listPath}`} className="space-y-2">
            {items.map((it, i) => (
              <div
                key={it.id}
                role="listitem"
                aria-label={`Item ${i + 1}`}
                aria-current={it.id === itemId ? 'true' : undefined}
                className="space-y-1.5 rounded-md border p-2 aria-[current]:border-sky-600 aria-[current]:bg-sky-50/50"
              >
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-muted-foreground">{i + 1}</span>
                  <div className="ml-auto flex">
                    <Button size="icon-xs" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => send([{ op: 'blockItem', id: nodeId, path: listPath, action: 'move', itemId: it.id, afterId: i >= 2 ? items[i - 2]!.id : null }], 'Reorder item')}><ArrowUp /></Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Move down" disabled={i === items.length - 1} onClick={() => send([{ op: 'blockItem', id: nodeId, path: listPath, action: 'move', itemId: it.id, afterId: items[i + 1]!.id }], 'Reorder item')}><ArrowDown /></Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Remove item" disabled={!removable} onClick={() => send([{ op: 'blockItem', id: nodeId, path: listPath, action: 'remove', itemId: it.id }], 'Remove item')}><X /></Button>
                  </div>
                </div>
                {fields.map((f) => <Field key={f.path} block={block} spec={f} base={`${listPath}.${i}`} label={f.label} />)}
              </div>
            ))}
            <Tooltip>
              <TooltipTrigger render={<span className="inline-block" />}>
                <Button size="sm" variant="outline" aria-label={`Add item to ${listPath}`} disabled={!addable} onClick={() => send([addItemOp(block, listPath, items.at(-1)?.id ?? null, design)], 'Add item')}>
                  <Plus /> Add
                </Button>
              </TooltipTrigger>
              {!addable && <TooltipContent>At most {spec.max} items</TooltipContent>}
            </Tooltip>
            {!addable && <p className="text-xs text-muted-foreground">At most {spec.max} items</p>}
          </div>
        );
      })}
    </section>
  );
}
