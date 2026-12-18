import { describe, expect, test } from 'vitest';
import { blockItemIds, type BlockName } from '@vb/schema';
import { getBlock, validateBlockData } from '../registry.ts';
import { count, env } from '../testkit.ts';

describe('stat blocks', () => {
  test.each(['bigStat', 'dotGrid', 'ring', 'compare'] as BlockName[])('%s sample validates and renders every item id', (name) => {
    const def = getBlock(name);
    expect(validateBlockData(name, def.sample)).toBeNull();
    for (const design of def.designs) {
      const html = def.render(def.sample, design, env());
      for (const id of blockItemIds(def.sample)) expect(count(html, `data-vb-item="${id}"`)).toBe(1);
    }
  });

  test('compare needs at least 2 items', () => {
    expect(validateBlockData('compare', { items: [{ id: 'c1', label: 'A', value: 1 }], unit: '%' })).toMatch(/^items: /);
  });

  test('bigStat shows value, label and icon; plain has no icon', () => {
    const def = getBlock('bigStat');
    const data = { value: '<38%', label: 'Teams & "you"', icon: 'tabler:trending-up' };
    const html = def.render(data, 'iconLeft', env());
    expect(html).toContain('&lt;38%');
    expect(html).toContain('Teams &amp; &quot;you&quot;');
    expect(html).toContain('<svg width="100%" height="100%"');
    expect(def.render(data, 'plain', env())).not.toContain('<svg');
  });

  test('bigStat with an unknown icon shows a dashed placeholder', () => {
    const html = getBlock('bigStat').render({ value: '1', label: 'x', icon: 'tabler:missing' }, 'iconLeft', env());
    expect(html).toContain('data-vb-missing-icon="tabler:missing"');
    expect(html).toContain('border:2px dashed currentColor');
  });

  test('dotGrid renders 100 dots with 38 filled', () => {
    const html = getBlock('dotGrid').render({ percent: 38, label: null }, 'grid100', env());
    expect(count(html, 'data-dot="1"')).toBe(38);
    expect(count(html, 'data-dot="0"')).toBe(62);
    expect(html).toContain('var(--accent)');
  });

  test('ring dasharray for 25%', () => {
    const html = getBlock('ring').render({ percent: 25, label: 'of posts' }, 'donut', env());
    expect(html).toContain('stroke-dasharray="282.74 1130.97"');
    expect(html).toContain('r="180"');
    expect(html).toContain('25%');
  });

  test('compare widths are proportional', () => {
    const html = getBlock('compare').render({ items: [{ id: 'c1', label: 'A', value: 50 }, { id: 'c2', label: 'B', value: 100 }], unit: '%' }, 'bars', env());
    expect(html).toContain('width:50%');
    expect(html).toContain('width:100%');
    expect(html).toContain('50%</');
  });

  test('palette colour is used for bars', () => {
    const html = getBlock('compare').render(getBlock('compare').sample, 'bars', env({ palette: ['#FF8A3D', '#FFC94A'] }));
    expect(html).toContain('#FF8A3D');
  });
});
