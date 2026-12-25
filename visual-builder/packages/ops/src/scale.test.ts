import type { Design, Node } from '@vb/schema';
import { expect, test } from 'vitest';
import { apply } from './apply.ts';
import { findNode } from './tree.ts';
import { blank as make } from './testkit.ts';

const group: Node = {
  id: 'g1', tag: 'div', name: 'Card', style: { padding: '40px 20px', gap: '1.5em', 'font-size': '30px', 'line-height': '1.4', 'border-radius': '24px', 'box-shadow': '0 8px 24px rgba(0,0,0,0.2)', width: '600px', transform: 'rotate(3deg) translate(10px, 0)' },
  move: { x: 10, y: -4 },
  children: [
    { id: 'g2', tag: 'p', runs: [{ text: 'Words' }], style: { 'font-size': '1.2em', 'letter-spacing': '-0.5px', width: '50%' } },
    { id: 'g3', type: 'icon', icon: 'tabler:star', size: 48, color: '$accent' },
    { id: 'g4', type: 'image', asset: 'a1', frame: { w: 300, h: 200, shape: 'rounded' }, focus: { x: 0.5, y: 0.5 }, zoom: 1 },
    { id: 'g5', tag: 'svg', style: { width: '200px', height: '100px' }, children: [{ id: 'g6', tag: 'line', attrs: { x1: '0', y1: '10', x2: '190', y2: '10', 'stroke-width': '4' }, move: { x: 5, y: 5 } }] },
    { id: 'g7', tag: 'svg', attrs: { viewBox: '0 0 10 10', width: '80', height: '80' }, children: [] },
  ],
};
const withGroup = (): Design => {
  const d = make();
  d.pages[0]!.root.children!.push(structuredClone(group));
  return d;
};

test('scaling multiplies every length in px and leaves relative ones; a drawing gets a viewBox instead', () => {
  const out = apply(withGroup(), [{ op: 'scale', id: 'g1', by: 1.5 }], { author: 'user' });
  expect(out.skipped).toEqual([]);
  const g = findNode(out.design, 'g1')!.node as Extract<Node, { tag: string }>;
  expect(g.style).toEqual({ padding: '60px 30px', gap: '1.5em', 'font-size': '45px', 'line-height': '1.4', 'border-radius': '36px', 'box-shadow': '0 12px 36px rgba(0,0,0,0.2)', width: '900px', transform: 'rotate(3deg) translate(15px, 0)' });
  expect(g.move).toEqual({ x: 15, y: -6 });
  const [text, icon, image, bare, boxed] = g.children as (Node & Record<string, never>)[];
  expect(text).toMatchObject({ style: { 'font-size': '1.2em', 'letter-spacing': '-0.75px', width: '50%' } });
  expect(icon).toMatchObject({ size: 72 });
  expect(image).toMatchObject({ frame: { w: 450, h: 300 } });
  expect(bare).toMatchObject({ style: { width: '300px', height: '150px' }, attrs: { viewBox: '0 0 200 100' }, children: [{ attrs: { x2: '190', 'stroke-width': '4' }, move: { x: 5, y: 5 } }] });
  expect(boxed).toMatchObject({ attrs: { viewBox: '0 0 10 10', width: '120', height: '120' } });
});

test('the inverse of scaling is exact', () => {
  const before = withGroup();
  const out = apply(before, [{ op: 'scale', id: 'g1', by: 0.333 }, { op: 'scale', id: 'g1', by: 1.77 }], { author: 'user' });
  expect(apply(out.design, out.inverse, { author: 'user', autoLock: false }).design).toEqual(before);
});

test('the page, a shape in a drawing and a drawing without a size cannot be scaled', () => {
  const d = withGroup();
  const root = d.pages[0]!.root.id;
  const why = (id: string, x = d) => apply(x, [{ op: 'scale', id, by: 2 }], { author: 'user' }).skipped[0]?.message;
  expect(why(root)).toMatch(/page root/);
  expect(why('g6')).toMatch(/inside a drawing/);
  delete (findNode(d, 'g5')!.node as { style?: unknown }).style;
  expect(why('g1', d)).toMatch(/no size of its own/);
});

test('the agent may not scale what the user edited or locked', () => {
  const pinned = apply(withGroup(), [{ op: 'set', id: 'g1', path: 'pinned', value: true }], { author: 'user' }).design;
  for (const op of [{ op: 'scale' as const, id: 'g1', by: 2 }, { op: 'set' as const, id: 'g2', path: 'style.color', value: '$ink' }, { op: 'delete' as const, id: 'g2' }]) {
    expect(apply(pinned, [op], { author: 'agent' }).skipped[0]?.reason).toBe('locked');
    expect(apply(pinned, [op], { author: 'user' }).skipped).toEqual([]);
  }
});

test('hiding, naming and grouping a part leaves it open to the agent', () => {
  const d = apply(withGroup(), [
    { op: 'set', id: 'g1', path: 'name', value: 'Panel' }, { op: 'set', id: 'g1', path: 'hidden', value: true }, { op: 'set', id: 'g1', path: 'hidden' }, { op: 'set', id: 'g1', path: 'group', value: 'x' },
  ], { author: 'user' });
  expect(d.skipped).toEqual([]);
  expect(findNode(d.design, 'g1')!.node.locked).toBeUndefined();
});
