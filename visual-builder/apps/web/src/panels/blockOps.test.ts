import { describe, expect, test } from 'vitest';
import type { BlockNode, Design } from '@vb/schema';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { addItemOp, canAdd, canRemove, emptyItem, listOfItem } from './blockOps.ts';
import { getBlock } from '@vb/blocks';

const design = () => structuredClone(sampleJson) as unknown as Design;
const steps = (d: Design) => d.pages[0]!.root.children![1] as BlockNode; // n3 timeline with i20, i21

describe('addItemOp', () => {
  test('addItemOp creates an item with a fresh id after the given item', () => {
    const d = design();
    expect(addItemOp(steps(d), 'items', 'i20', d)).toEqual({
      op: 'blockItem', id: 'n3', path: 'items', action: 'add', afterId: 'i20',
      item: { id: 'i22', title: '', text: '', icon: 'tabler:circle' },
    });
  });

  test('null adds at the front', () => {
    const d = design();
    expect(addItemOp(steps(d), 'items', null, d)).toMatchObject({ afterId: null });
  });

  test('an empty item fills numbers with 0 and keeps the schema valid', () => {
    const bars = getBlock('barChart');
    expect(emptyItem(bars.lists.items!.item, 'i9')).toEqual({ id: 'i9', label: '', value: 0 });
  });
});

describe('list limits', () => {
  test('canAdd is false at the list max', () => {
    const d = design();
    const b = steps(d);
    expect(canAdd(b, 'items')).toBe(true);
    (b.data as { items: unknown[] }).items = Array.from({ length: 6 }, (_, i) => ({ id: `i${30 + i}`, title: '', text: '', icon: 'tabler:circle' }));
    expect(canAdd(b, 'items')).toBe(false);
  });

  test('canRemove is false at the list min', () => {
    const d = design();
    expect(canRemove(steps(d), 'items')).toBe(false); // timeline needs 2
    (steps(d).data as { items: unknown[] }).items.push({ id: 'i40', title: '', text: '', icon: 'tabler:circle' });
  });

  test('listOfItem finds the list path holding an item', () => {
    const d = design();
    expect(listOfItem(steps(d), 'i21')).toEqual({ path: 'items', index: 1 });
    expect(listOfItem(steps(d), 'nope')).toBeNull();
  });
});
