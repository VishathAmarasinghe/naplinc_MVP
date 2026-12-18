import { expect, test } from 'vitest';
import type { LibraryItem } from '@vb/schema';
import { pickLibrary } from './pick.ts';

function item(id: string, goodFor: string[], style: string[], over: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id, kind: 'reference', category: 'news-post', version: 1, format: '1080x1350', tags: { goodFor, style }, ideas: ['idea'],
    layout: { zones: [], density: 'low', colourRoles: [] }, rights: 'own', origin: 'test', status: 'ready', ...over,
  };
}

const ids = (p: ReturnType<typeof pickLibrary>) => p.items.map((i) => i.item.id);

test('disabled pick is empty', () => {
  expect(pickLibrary([item('a', ['x'], ['y'])], { format: 'single', topicTags: ['x'], enabled: false, seed: 1 })).toEqual({ items: [], enabled: false });
});

test('pick prefers tag overlap then style diversity; deterministic for a seed', () => {
  const items = [
    item('d', [], ['bold', 'dark']),
    item('b', ['security'], ['bold', 'dark']),
    item('a', ['security', 'news'], ['bold', 'dark']),
    item('c', ['security'], ['light', 'minimal']),
  ];
  const p = pickLibrary(items, { format: 'single', topicTags: ['security', 'news'], count: 3, seed: 7 });
  expect(p.enabled).toBe(true);
  expect(ids(p)).toEqual(['a', 'c', 'b']);
  expect(p.items.every((i) => i.closeness === 'loose')).toBe(true);
  // ties are broken by the seed: same seed, same answer; some seeds pick the other twin first
  const twins = [item('e', ['x'], ['s']), item('f', ['x'], ['s'])];
  const first = (seed: number) => ids(pickLibrary(twins, { format: 'single', topicTags: ['x'], count: 1, seed }))[0];
  expect(first(3)).toBe(first(3));
  expect(new Set(Array.from({ length: 20 }, (_, i) => first(i)))).toEqual(new Set(['e', 'f']));
});

test('count defaults to 4; single posts skip carousel covers; other formats are skipped', () => {
  const items = [
    item('a', ['x'], ['1']), item('b', ['x'], ['2']), item('c', ['x'], ['3']), item('d', ['x'], ['4']), item('e', ['x'], ['5']),
    item('cover', ['x'], ['6'], { category: 'carousel-cover' }), item('square', ['x'], ['7'], { format: '1080x1080' }),
  ];
  const single = pickLibrary(items, { format: 'single', topicTags: ['x'], seed: 1 });
  expect(single.items).toHaveLength(4);
  expect(ids(single)).not.toContain('cover');
  expect(ids(single)).not.toContain('square');
  const carousel = pickLibrary(items, { format: 'carousel', topicTags: ['x'], count: 7, seed: 1 });
  expect(ids(carousel)).toContain('cover');
  expect(ids(carousel)).not.toContain('square');
});

test('pinned item always included with its closeness', () => {
  const items = [item('a', ['x'], ['1']), item('b', ['x'], ['2']), item('c', ['x'], ['3']), item('pin', [], ['1'])];
  const p = pickLibrary(items, { format: 'single', topicTags: ['x'], count: 2, pinned: { itemId: 'pin', closeness: 'close' }, seed: 1 });
  expect(p.items).toHaveLength(2);
  expect(p.items[0]).toMatchObject({ item: { id: 'pin' }, closeness: 'close' });
  expect(p.items[1]!.closeness).toBe('loose');
});
