import { describe, expect, test } from 'vitest';
import { blockItemIds, type BlockName } from '@vb/schema';
import { getBlock, validateBlockData } from '../registry.ts';
import { count, env } from '../testkit.ts';

const tItem = (n: number, over: Record<string, unknown> = {}) => ({ id: `t${n}`, title: `Step ${n}`, text: 'Do the thing.', icon: 'tabler:search', ...over });

describe('sequence blocks', () => {
  test.each(['barChart', 'timeline', 'numberedList'] as BlockName[])('%s sample validates and renders each item once with data-vb-item', (name) => {
    const def = getBlock(name);
    expect(validateBlockData(name, def.sample)).toBeNull();
    expect(blockItemIds(def.sample).length).toBeGreaterThanOrEqual(2);
    for (const design of def.designs) {
      const html = def.render(def.sample, design, env());
      for (const id of blockItemIds(def.sample)) expect(count(html, `data-vb-item="${id}"`)).toBe(1);
    }
  });

  test('timeline rejects a 7th item: "items: at most 6"', () => {
    const items = [1, 2, 3, 4, 5, 6, 7].map((n) => tItem(n));
    expect(validateBlockData('timeline', { items })).toBe('items: at most 6');
  });

  test('timeline title over 24 chars fails with path items.0.title', () => {
    const items = [tItem(1, { title: 'x'.repeat(25) }), tItem(2)];
    expect(validateBlockData('timeline', { items })).toMatch(/^items\.0\.title: /);
  });

  test('timeline circles alternate sides', () => {
    const html = getBlock('timeline').render({ items: [tItem(1), tItem(2), tItem(3)] }, 'circles', env());
    const sides = [...html.matchAll(/data-side="(\w+)"/g)].map((m) => m[1]);
    expect(sides).toEqual(['left', 'right', 'left']);
  });

  test('timeline cards show the icon at the left of each card', () => {
    const html = getBlock('timeline').render({ items: [tItem(1), tItem(2)] }, 'cards', env());
    expect(count(html, 'data-icon="tabler:search"')).toBe(2);
    expect(html).not.toContain('data-side');
  });

  test('barChart vertical heights proportional', () => {
    const data = { items: [{ id: 'b1', label: 'A', value: 25 }, { id: 'b2', label: 'B', value: 100 }], unit: 'k', caption: null };
    const html = getBlock('barChart').render(data, 'vertical', env());
    // Bars are sized in px in a 360px area that leaves room for the value label, and never shrink:
    // the tallest bar keeps its full height, so heights stay proportional on the page.
    expect(html).toContain('height:90px;flex:none');
    expect(html).toContain('height:360px;flex:none');
    expect(html).toContain('25k');
    const h = getBlock('barChart').render(data, 'horizontal', env());
    expect(h).toContain('width:25%');
  });

  test('barChart caption is optional and escaped', () => {
    const data = { items: [{ id: 'b1', label: 'A', value: 1 }, { id: 'b2', label: 'B', value: 2 }], unit: '', caption: 'Source: <survey>' };
    expect(getBlock('barChart').render(data, 'vertical', env())).toContain('Source: &lt;survey&gt;');
  });

  test('numberedList numbers are zero-padded', () => {
    const html = getBlock('numberedList').render({ items: [{ id: 'l1', title: 'A', text: 'a' }, { id: 'l2', title: 'B', text: 'b' }] }, 'cards', env());
    expect(html).toContain('>01<');
    expect(html).toContain('>02<');
  });
});
