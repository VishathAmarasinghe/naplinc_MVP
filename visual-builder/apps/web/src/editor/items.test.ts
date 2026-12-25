import { beforeEach, expect, test, vi } from 'vitest';
import type { BlockNode } from '@vb/schema';
import { getBlock } from '@vb/blocks';

const calls: unknown[] = [];
let block: BlockNode | null = null;
vi.mock('./store.ts', () => ({
  nodeOf: () => block,
  edit: (ops: unknown[]) => { calls.push(ops); return true; },
  notify: (text: string) => { calls.push(text); },
  selectItem: (id: string, item: string | null) => { calls.push(['select', id, item]); },
}));
const { itemAt, removeItem } = await import('./items.ts');

const list = getBlock('timeline').lists;
const path = Object.keys(list)[0]!;
const withItems = (n: number) => ({ id: 'n9', type: 'block', block: 'timeline', data: { [path]: Array.from({ length: n }, (_, i) => ({ id: `i${i}` })) } }) as unknown as BlockNode;
beforeEach(() => { calls.length = 0; });

test('an item is removed as one step, and the block is selected instead of it', () => {
  block = withItems(list[path]!.min + 1);
  removeItem('n9', 'i1');
  expect(calls).toEqual([['select', 'n9', null], [{ op: 'blockItem', id: 'n9', path, action: 'remove', itemId: 'i1' }]]);
});

test('a block keeps the items it needs and says so; an unknown item changes nothing', () => {
  block = withItems(list[path]!.min);
  removeItem('n9', 'i0');
  expect(calls).toEqual(['This needs all the items it has.']);
  calls.length = 0;
  removeItem('n9', 'nope');
  block = null;
  removeItem('n9', 'i0');
  expect(calls).toEqual([]);
});

test('the item under the pointer is the topmost one of this block, not of another', () => {
  const item = (id: string) => ({ getAttribute: () => id });
  const [mine, other] = [item('mine'), item('other')];
  const at = (...found: (typeof mine | null)[]) => ({ elementsFromPoint: () => found.map((f) => ({ closest: () => f })) }) as unknown as Document;
  const own = { contains: (x: unknown) => x === mine } as unknown as Element;
  expect(itemAt(at(other, null, mine), own, { x: 1, y: 1 })).toBe('mine');
  expect(itemAt(at(other), own, { x: 1, y: 1 })).toBeNull();
  expect(itemAt(at(mine), null, { x: 1, y: 1 })).toBeNull();
});
