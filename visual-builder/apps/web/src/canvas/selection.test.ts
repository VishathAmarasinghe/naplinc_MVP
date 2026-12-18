import { describe, expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { pathTo, selectOnClick, selectOnDoubleClick, selectParent } from './selection.ts';

const d = structuredClone(sampleJson) as unknown as Design;

describe('selectOnClick', () => {
  test('click on a run span inside Headline selects n2 (named)', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n2' }, null)).toEqual({ nodeId: 'n2' });
  });

  test('click inside an unnamed div selects nearest named ancestor', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n9' }, null)).toEqual({ nodeId: 'n5' });
    expect(selectOnClick(d, 'p1', { nodeId: 'n6' }, null)).toEqual({ nodeId: 'n5' });
  });

  test('click on an unnamed part with no named ancestor but the page selects the part itself', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n10' }, null)).toEqual({ nodeId: 'n10' });
  });

  test('click on a block item selects the block', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n3', itemId: 'i20' }, null)).toEqual({ nodeId: 'n3' });
  });

  test('second click inside the selected group keeps the group', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n9' }, { nodeId: 'n5' })).toEqual({ nodeId: 'n5' });
    expect(selectOnClick(d, 'p1', { nodeId: 'n3', itemId: 'i20' }, { nodeId: 'n3', itemId: 'i20' })).toEqual({ nodeId: 'n3', itemId: 'i20' });
  });

  test('click on another item of a block with an item selected selects the block', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n3', itemId: 'i21' }, { nodeId: 'n3', itemId: 'i20' })).toEqual({ nodeId: 'n3' });
  });

  test('click on the page background selects the page root', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n1' }, null)).toEqual({ nodeId: 'n1' });
  });

  test('a hit on another page selects nothing', () => {
    expect(selectOnClick(d, 'p1', { nodeId: 'n13' }, null)).toBeNull();
  });
});

describe('selectOnDoubleClick', () => {
  test('double-click inside the selected group selects the next level down', () => {
    expect(selectOnDoubleClick(d, 'p1', { nodeId: 'n9' }, { nodeId: 'n5' })).toEqual({ nodeId: 'n9' });
  });

  test('double-click from the page root goes one level down only', () => {
    expect(selectOnDoubleClick(d, 'p1', { nodeId: 'n9' }, { nodeId: 'n1' })).toEqual({ nodeId: 'n5' });
  });

  test('double-click inside a block selects the item', () => {
    expect(selectOnDoubleClick(d, 'p1', { nodeId: 'n3', itemId: 'i20' }, { nodeId: 'n3' })).toEqual({ nodeId: 'n3', itemId: 'i20' });
  });

  test('double-click on the selected text keeps it (editing starts)', () => {
    expect(selectOnDoubleClick(d, 'p1', { nodeId: 'n2' }, { nodeId: 'n2' })).toEqual({ nodeId: 'n2' });
  });

  test('double-click outside the selection behaves like a click', () => {
    expect(selectOnDoubleClick(d, 'p1', { nodeId: 'n9' }, { nodeId: 'n2' })).toEqual({ nodeId: 'n5' });
  });
});

describe('selectParent', () => {
  test('select parent from page root child returns null at root', () => {
    expect(selectParent(d, { nodeId: 'n5' })).toEqual({ nodeId: 'n1' });
    expect(selectParent(d, { nodeId: 'n1' })).toBeNull();
  });

  test('from an unnamed part goes to the nearest named ancestor', () => {
    expect(selectParent(d, { nodeId: 'n8' })).toEqual({ nodeId: 'n7' });
    expect(selectParent(d, { nodeId: 'n9' })).toEqual({ nodeId: 'n5' });
  });

  test('from a block item goes to the block', () => {
    expect(selectParent(d, { nodeId: 'n3', itemId: 'i20' })).toEqual({ nodeId: 'n3' });
  });

  test('nothing selected stays nothing', () => {
    expect(selectParent(d, null)).toBeNull();
  });
});

test('pathTo lists the nodes from the page root to the node', () => {
  expect(pathTo(d, 'n9')?.map((n) => n.id)).toEqual(['n1', 'n5', 'n9']);
  expect(pathTo(d, 'n99')).toBeNull();
});
