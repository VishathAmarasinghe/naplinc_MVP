import { describe, expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { arrowMove, dropAfterId } from './reorder.ts';

const d = () => structuredClone(sampleJson) as unknown as Design;
const column = [
  { id: 'a', rect: { x: 0, y: 0, w: 100, h: 100 } },
  { id: 'b', rect: { x: 0, y: 120, w: 100, h: 100 } },
  { id: 'c', rect: { x: 0, y: 240, w: 100, h: 100 } },
];

describe('dropAfterId', () => {
  test('dropAfterId on a column: pointer above first sibling midpoint -> null', () => {
    expect(dropAfterId(column, { x: 50, y: 40 }, 'y', 'c')).toBeNull();
  });

  test('between two siblings drops after the first', () => {
    expect(dropAfterId(column, { x: 50, y: 200 }, 'y', 'a')).toBe('b');
    expect(dropAfterId(column, { x: 50, y: 60 }, 'y', 'c')).toBe('a');
  });

  test('past the last sibling drops after it; the dragged node is skipped', () => {
    expect(dropAfterId(column, { x: 50, y: 900 }, 'y', 'a')).toBe('c');
    expect(dropAfterId(column, { x: 50, y: 900 }, 'y', 'c')).toBe('b');
  });

  test('a row uses x', () => {
    const row = column.map((s, i) => ({ id: s.id, rect: { x: i * 120, y: 0, w: 100, h: 100 } }));
    expect(dropAfterId(row, { x: 130, y: 500 }, 'x', 'c')).toBe('a');
  });
});

describe('arrowMove', () => {
  test('next moves after the following sibling', () => {
    expect(arrowMove(d(), 'n2', 'next')).toEqual({ op: 'move', id: 'n2', parentId: 'n1', afterId: 'n3' });
  });

  test('prev moves after the sibling two back, or to the front', () => {
    expect(arrowMove(d(), 'n4', 'prev')).toEqual({ op: 'move', id: 'n4', parentId: 'n1', afterId: 'n2' });
    expect(arrowMove(d(), 'n3', 'prev')).toEqual({ op: 'move', id: 'n3', parentId: 'n1', afterId: null });
  });

  test('arrowMove next on the last sibling -> null', () => {
    expect(arrowMove(d(), 'n10', 'next')).toBeNull();
    expect(arrowMove(d(), 'n2', 'prev')).toBeNull();
  });

  test('the page root and free parts do not move', () => {
    const design = d();
    (design.pages[0]!.root.children![3] as { position?: unknown }).position = { x: 1, y: 1, w: 10, z: 1, home: { parentId: "n1", afterId: "n4" } };
    expect(arrowMove(design, 'n1', 'next')).toBeNull();
    expect(arrowMove(design, 'n5', 'next')).toBeNull();
    // free siblings are skipped: n4 next goes after n7, past the free n5
    expect(arrowMove(design, 'n4', 'next')).toEqual({ op: 'move', id: 'n4', parentId: 'n1', afterId: 'n7' });
  });
});
