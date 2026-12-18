import { describe, expect, test } from 'vitest';
import { blockItemIds, type BlockName } from '@vb/schema';
import { getBlock, validateBlockData } from '../registry.ts';
import { count, env } from '../testkit.ts';

type T = { id: string; label: string; dashed: boolean; children: T[] };
const leaf = (id: string, dashed = false): T => ({ id, label: id.toUpperCase(), dashed, children: [] });
const node = (id: string, children: T[]): T => ({ id, label: id.toUpperCase(), dashed: false, children });

describe('structure blocks', () => {
  test.each(['beforeAfter', 'tree', 'twoColumnBrief'] as BlockName[])('%s sample validates and renders all ids', (name) => {
    const def = getBlock(name);
    expect(validateBlockData(name, def.sample)).toBeNull();
    for (const design of def.designs) {
      const html = def.render(def.sample, design, env());
      for (const id of blockItemIds(def.sample)) expect(count(html, `data-vb-item="${id}"`)).toBe(1);
    }
  });

  test('tree with 4 levels fails "tree: at most 3 levels"', () => {
    const root = node('r', [node('a', [node('b', [leaf('c')])])]);
    expect(validateBlockData('tree', { root })).toBe('tree: at most 3 levels');
  });

  test('tree with 6 leaves fails "tree: at most 5 leaves"', () => {
    const root = node('r', [node('a', [leaf('a1'), leaf('a2'), leaf('a3')]), node('b', [leaf('b1'), leaf('b2'), leaf('b3')])]);
    expect(validateBlockData('tree', { root })).toBe('tree: at most 5 leaves');
  });

  test('tree draws one connector per child, dashed where the child is dashed', () => {
    const root = node('r', [leaf('a'), leaf('b', true), node('c', [leaf('c1')])]);
    const html = getBlock('tree').render({ root }, 'orgChart', env());
    expect(count(html, '<line ')).toBe(4);
    expect(count(html, 'stroke-dasharray="10 10"')).toBe(1);
  });

  test('twoColumnBrief point title with 13 words fails', () => {
    const data = structuredClone(getBlock('twoColumnBrief').sample) as { points: { title: string }[] };
    data.points[0]!.title = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    expect(validateBlockData('twoColumnBrief', data)).toBe('points.0.title: at most 12 words');
  });

  test('twoColumnBrief needs exactly 3 points', () => {
    const data = structuredClone(getBlock('twoColumnBrief').sample) as { points: unknown[] };
    data.points.pop();
    expect(validateBlockData('twoColumnBrief', data)).toMatch(/^points: /);
  });

  test('beforeAfter 4 points fails on before.points', () => {
    const pts = [1, 2, 3, 4].map((n) => ({ id: `x${n}`, text: 'a point' }));
    const data = { before: { title: 'Before', points: pts }, after: { title: 'After', points: pts.slice(0, 1).map((p) => ({ ...p, id: 'y1' })) } };
    expect(validateBlockData('beforeAfter', data)).toBe('before.points: at most 3');
  });
});
