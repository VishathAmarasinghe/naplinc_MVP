import type { z } from 'zod';
import { getBlock } from '@vb/blocks';
import { allocId, getAt } from '@vb/ops';
import type { BlockNode, Design, Operation } from '@vb/schema';

type Def = { typeName?: string; shape?: () => Record<string, z.ZodTypeAny>; values?: readonly string[]; innerType?: z.ZodTypeAny };
const defOf = (s: z.ZodTypeAny) => (s as unknown as { _def: Def })._def;

/** A blank value for a schema: empty strings, 0, false, the first enum option, `tabler:circle` for icons; optional keys are left out. */
function blank(s: z.ZodTypeAny, key: string): unknown {
  const d = defOf(s);
  switch (d.typeName) {
    case 'ZodString': return key === 'icon' ? 'tabler:circle' : '';
    case 'ZodNumber': return 0;
    case 'ZodBoolean': return false;
    case 'ZodEnum': return d.values?.[0];
    case 'ZodNullable': return null;
    case 'ZodArray': return [];
    case 'ZodDefault': return blank(d.innerType!, key);
    case 'ZodObject': {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(d.shape!())) {
        if (defOf(v).typeName === 'ZodOptional') continue;
        out[k] = blank(v, k);
      }
      return out;
    }
    default: return '';
  }
}

/** A new item for a list, from the list's item schema, with the given id. */
export function emptyItem(itemSchema: z.ZodTypeAny, id: string): Record<string, unknown> {
  return { ...(blank(itemSchema, '') as Record<string, unknown>), id };
}

const listAt = (block: BlockNode, path: string): { id: string }[] => {
  const v = getAt(block.data, path.split('.'));
  return Array.isArray(v) ? (v as { id: string }[]) : [];
};

/** `blockItem add` of an empty item with a fresh id, after `afterId` (null = first). */
export function addItemOp(block: BlockNode, listPath: string, afterId: string | null, design: Design): Operation {
  const spec = getBlock(block.block).lists[listPath];
  if (!spec) throw new Error(`${block.block} has no list ${listPath}`);
  const id = allocId(structuredClone(design), 'i');
  return { op: 'blockItem', id: block.id, path: listPath, action: 'add', afterId, item: emptyItem(spec.item, id) };
}

export function canAdd(block: BlockNode, listPath: string): boolean {
  const spec = getBlock(block.block).lists[listPath];
  return !!spec && listAt(block, listPath).length < spec.max;
}

export function canRemove(block: BlockNode, listPath: string): boolean {
  const spec = getBlock(block.block).lists[listPath];
  const now = listAt(block, listPath);
  if (!spec || now.length <= spec.min) return false;
  // Some kinds of charts need more rows than others.
  const { fits } = getBlock(block.block);
  return !fits || !fits({ ...(block.data as object), [listPath]: now.slice(1) }, block.design);
}

/** The list holding an item, and its index there. */
export function listOfItem(block: BlockNode, itemId: string): { path: string; index: number } | null {
  for (const path of Object.keys(getBlock(block.block).lists)) {
    const index = listAt(block, path).findIndex((it) => it?.id === itemId);
    if (index >= 0) return { path, index };
  }
  return null;
}

export const itemsOf = listAt;
