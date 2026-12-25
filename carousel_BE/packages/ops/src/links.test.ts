import { describe, expect, test } from 'vitest';
import type { Design, Operation } from '@vb/schema';
import { copiesOf, linkedAround, spread } from './links.ts';

const part = (id: string) => ({ id, tag: 'svg', link: 'l1', children: [{ id: `${id}a`, tag: 'path' }, { id: `${id}b`, tag: 'g', children: [{ id: `${id}c`, tag: 'path' }] }] });
const design = { pages: ['p1', 'p2', 'p3'].map((id, i) => ({ id, background: [], root: { id: `r${i}`, tag: 'div', children: [part(`x${i}`), { id: `t${i}`, tag: 'p' }] } })) } as unknown as Design;
const set = (id: string, path = 'style.left', value: unknown = '1px'): Operation => ({ op: 'set', id, path, value });

describe('linked parts', () => {
  test('the part around a node, and its copies', () => {
    expect(linkedAround(design, 'x1c')).toMatchObject({ pageId: 'p2', path: [1, 0], root: { id: 'x1' } });
    expect(linkedAround(design, 't1')).toBeNull();
    expect(copiesOf(design, 'l1').map((c) => c.node.id)).toEqual(['x0', 'x1', 'x2']);
    expect(copiesOf(design, undefined)).toEqual([]);
  });
  test('a change reaches the same place in every copy; names and locks stay with one', () => {
    expect(spread(design, [set('x1c', 'attrs.fill', '$ink')], () => false).map((o) => 'id' in o && o.id)).toEqual(['x1c', 'x0c', 'x2c']);
    expect(spread(design, [{ op: 'delete', id: 'x0' }], () => false)).toHaveLength(3);
    expect(spread(design, [set('x1', 'pinned', true), set('t1')], () => false)).toHaveLength(2);
  });
  test('"only here" lets this one go, once', () => {
    expect(spread(design, [set('x1'), set('x1a')], (id) => id === 'x1')).toEqual([{ op: 'set', id: 'x1', path: 'link', value: undefined }, set('x1'), set('x1a')]);
    expect(spread(design, [{ op: 'delete', id: 'x1' }], () => true)).toHaveLength(1);
  });
});

test('a part that is drawn anew keeps its link, and so do its copies', () => {
  const out = spread(design, [{ op: 'replace', id: 'x0', node: { id: 'new', tag: 'svg', children: [{ id: 'newa', tag: 'circle' }] } }], () => false);
  expect(out.map((o) => ('id' in o ? o.id : ''))).toEqual(['x0', 'x1', 'x2']);
  const nodes = out.flatMap((o) => (o.op === 'replace' ? [o.node] : []));
  expect(nodes.every((n) => n.link === 'l1')).toBe(true);
  expect(new Set(nodes.flatMap((n) => [n.id, ...((n as { children?: { id: string }[] }).children ?? []).map((c) => c.id)])).size).toBe(6);
});
