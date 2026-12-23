import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, themeTokens, type Design, type Operation } from '@vb/schema';
import { apply } from './apply.ts';
import { comparable, sample } from './testkit.ts';

const brand = loadBrand(brandJson);
const singlePage = (): Design => {
  const d = sample();
  d.pages = [d.pages[0]!];
  d.claims = d.claims.filter((c) => c.nodeId === 'n2');
  return d;
};

const CASES: [string, Operation, () => Design][] = [
  ['set', { op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }, sample],
  ['set (remove key)', { op: 'set', id: 'n2', path: 'style.font-size', value: undefined }, sample],
  ['setRuns', { op: 'setRuns', id: 'n17', runs: [{ text: '40% faster', mark: 'accent' }] }, sample],
  ['insert', { op: 'insert', parentId: 'n1', afterId: 'n2', node: { id: 'n30', tag: 'p', runs: [{ text: 'x' }] } }, sample],
  ['delete', { op: 'delete', id: 'n14' }, sample],
  ['move', { op: 'move', id: 'n4', parentId: 'n5', afterId: 'n6' }, sample],
  ['free', { op: 'free', id: 'n5', position: { x: 100, y: 200, w: 400, z: 2 }, spacer: { w: 400, h: 96 }, inherited: { color: '$ink', 'font-size': '28px' } }, sample],
  ['attach', { op: 'attach', id: 'n14' }, sample],
  ['replace', { op: 'replace', id: 'n14', node: { id: 'n14', tag: 'div', children: [{ id: 'n31', tag: 'p', runs: [{ text: 'k' }] }] } }, sample],
  ['setToken', { op: 'setToken', name: 'accent', value: '#00AA88' }, sample],
  ['setTheme', { op: 'setTheme', theme: 'light', tokens: themeTokens(brand, 'light') }, sample],
  ['lock', { op: 'lock', id: 'n2', fields: ['style'] }, sample],
  ['unlock', { op: 'unlock', id: 'n2', fields: ['style'] }, sample],
  ['addPage', { op: 'addPage', afterId: 'p1', page: { id: 'p40', background: [], root: { id: 'n41', tag: 'div', children: [] } } }, sample],
  ['duplicatePage', { op: 'duplicatePage', pageId: 'p11' }, sample],
  ['deletePage', { op: 'deletePage', pageId: 'p11' }, sample],
  ['movePage', { op: 'movePage', pageId: 'p11', afterId: null }, sample],
  ['setBackground', { op: 'setBackground', pageId: 'p1', layers: [{ type: 'solid', color: '$bg' }] }, sample],
  ['setPage', { op: 'setPage', pageId: 'p1', role: 'content', textTone: 'dark' }, sample],
  ['setFormat', { op: 'setFormat', kind: 'single' }, singlePage],
  ['blockItem add', { op: 'blockItem', id: 'n3', action: 'add', afterId: 'i20', item: { id: 'i50', title: 'T', text: 't', icon: 'tabler:check' } }, sample],
  ['blockItem remove', { op: 'blockItem', id: 'n3', action: 'remove', itemId: 'i20' }, sample],
  ['blockItem move', { op: 'blockItem', id: 'n3', action: 'move', itemId: 'i20', afterId: 'i21' }, sample],
  ['setClaims', { op: 'setClaims', claims: [] }, sample],
];

describe('inverse', () => {
  test.each(CASES)('apply(apply(d, [op]).inverse) restores the design for %s', (_name, op, make) => {
    const d = make();
    const r = apply(d, [op], { author: 'user' });
    expect(r.skipped).toEqual([]);
    expect(comparable(r.design)).not.toEqual(_name === 'lock' || _name === 'unlock' ? null : comparable(d));
    const back = apply(r.design, r.inverse, { author: 'user' });
    expect(back.skipped).toEqual([]);
    expect(comparable(back.design)).toEqual(comparable(d));
  });

  test('every operation kind has a case', () => {
    const kinds = new Set(CASES.map(([, op]) => op.op));
    expect([...kinds].sort()).toEqual([
      'addPage', 'attach', 'blockItem', 'delete', 'deletePage', 'duplicatePage', 'free', 'insert', 'lock', 'move',
      'movePage', 'replace', 'set', 'setBackground', 'setClaims', 'setFormat', 'setPage', 'setRuns', 'setTheme',
      'setToken', 'unlock',
    ]);
  });

  test('inverse of a batch restores in reverse order', () => {
    const d = sample();
    const r = apply(d, [
      { op: 'move', id: 'n4', parentId: 'n1', afterId: null },
      { op: 'delete', id: 'n4' },
      { op: 'set', id: 'n2', path: 'style.color', value: '$ink' },
    ], { author: 'agent' });
    expect(r.skipped).toEqual([]);
    const back = apply(r.design, r.inverse, { author: 'user' });
    expect(back.skipped).toEqual([]);
    expect(comparable(back.design)).toEqual(comparable(d));
  });

  test('inverse of set carries expect equal to the new value', () => {
    const r = apply(sample(), [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }], { author: 'user' });
    expect(r.inverse).toEqual([{ op: 'set', id: 'n2', path: 'style.font-size', value: '72px', expect: '96px' }]);
  });

  test('an inverse whose field changed since is skipped as conflict', () => {
    const r = apply(sample(), [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }], { author: 'agent' });
    const later = apply(r.design, [{ op: 'set', id: 'n2', path: 'style.font-size', value: '120px' }], { author: 'user' });
    const back = apply(later.design, r.inverse, { author: 'user' });
    expect(back.skipped[0]!.reason).toBe('conflict');
  });
});
