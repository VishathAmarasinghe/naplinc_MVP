import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';
import { createIconIndex, type IconIndex } from './icons.ts';

const dir = fileURLToPath(new URL('../fixtures/icons', import.meta.url));
let index: IconIndex;
beforeAll(async () => { index = await createIconIndex(dir); });

describe('icon index', () => {
  test('search "growth" ranks trending-up first (keyword match)', () => {
    const hits = index.search('growth');
    expect(hits[0]).toEqual({ name: 'tabler:trending-up', score: 20 });
    expect(hits.map((h) => h.name)).toContain('tabler:chart-bar'); // keyword prefix "growthchart"
  });

  test('search "key" ranks icon named key above keyword-only matches', () => {
    const names = index.search('key').map((h) => h.name);
    expect(names[0]).toBe('tabler:key');
    expect(names.indexOf('tabler:keyboard')).toBeLessThan(names.indexOf('tabler:search'));
  });

  test('a whole word in the name beats the letters inside a longer word', () => {
    const names = index.search('key').map((h) => h.name);
    expect(names.slice(0, 3)).toEqual(['tabler:key', 'tabler:smart-key', 'tabler:keyboard']);
  });

  test('multi-word queries sum per token and drop stopwords', () => {
    const hits = index.search('a secure password for the login');
    expect(hits[0]!.name).toBe('tabler:key');
    expect(hits[0]!.score).toBe(60); // secure 20 + password 20 + login 20
  });

  test('ties sort by name and limit applies', () => {
    const hits = index.search('password', 1);
    expect(hits).toEqual([{ name: 'tabler:key', score: 20 }]);
  });

  test('empty query returns []', () => {
    expect(index.search('')).toEqual([]);
    expect(index.search('  the  ')).toEqual([]);
  });

  test('get strips width, height and class and keeps currentColor', () => {
    const svg = index.get('tabler:key')!;
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toMatch(/\swidth="24"|\sheight="24"|\sclass=/);
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(index.get('key')).toBe(svg);
  });

  test('has and unknown names', () => {
    expect(index.has('tabler:lock')).toBe(true);
    expect(index.has('tabler:nope')).toBe(false);
    expect(index.get('tabler:nope')).toBeUndefined();
  });
});
