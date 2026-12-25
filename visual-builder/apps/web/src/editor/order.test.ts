import { afterEach, expect, test, vi } from 'vitest';

// A stack of four: "free" has a place of its own and takes no part in the order.
const parent = { id: 'stack', tag: 'div', children: ['a', 'free', 'b', 'c'].map((id) => ({ id, tag: 'div' })) };
const edits: unknown[] = [];
vi.mock('./store.ts', () => ({
  chainNow: (id: string) => (id === 'stack' ? [parent] : [parent.children.find((c) => c.id === id), parent]),
  edit: (ops: unknown[], opts: unknown) => { edits.push([ops, opts]); return true; },
}));
vi.mock('./slides.ts', () => ({
  nameOf: (id: string) => id.toUpperCase(),
  elementFor: (id: string) => ({ namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: { defaultView: { getComputedStyle: () => ({ position: id === 'free' ? 'absolute' : 'static' }) } } }),
}));
const { moveInRow, neighbourOps } = await import('./order.ts');
afterEach(() => { edits.length = 0; });

test('a part changes places with its neighbour, past parts that have a place of their own', () => {
  expect(neighbourOps('a', 'next')).toEqual({ op: 'move', id: 'a', parentId: 'stack', afterId: 'b' });
  expect(neighbourOps('b', 'prev')).toEqual({ op: 'move', id: 'b', parentId: 'stack', afterId: null });
  expect(neighbourOps('c', 'prev')).toEqual({ op: 'move', id: 'c', parentId: 'stack', afterId: 'a' });
});

test('nothing to do at either end, for a part with a place of its own and for the page itself', () => {
  expect(neighbourOps('a', 'prev')).toBeNull();
  expect(neighbourOps('c', 'next')).toBeNull();
  expect(neighbourOps('free', 'next')).toBeNull();
  expect(neighbourOps('stack', 'next')).toBeNull();
  moveInRow('c', 'next');
  expect(edits).toEqual([]);
  moveInRow('b', 'next');
  expect(edits).toEqual([[[{ op: 'move', id: 'b', parentId: 'stack', afterId: 'c' }], { label: 'Move B' }]]);
});
