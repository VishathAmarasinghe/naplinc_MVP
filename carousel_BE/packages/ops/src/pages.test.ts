import { describe, expect, test } from 'vitest';
import { allIds, blockItemIds, type Design, type Page } from '@vb/schema';
import { apply } from './apply.ts';
import { sample } from './testkit.ts';

const user = { author: 'user' } as const;
const emptyPage = (k: number): Page => ({ id: `p${100 + k}`, background: [], root: { id: `n${200 + k}`, tag: 'div', children: [] } });

describe('pages', () => {
  test('addPage beyond 10 pages is invalid; on a single design is invalid', () => {
    const d = sample();
    let r = apply(d, Array.from({ length: 8 }, (_, k) => ({ op: 'addPage' as const, afterId: 'p1', page: emptyPage(k) })), user);
    expect(r.skipped).toEqual([]);
    expect(r.design.pages).toHaveLength(10);
    expect(r.design.pages.map((p) => p.id).slice(0, 2)).toEqual(['p1', 'p107']);
    r = apply(r.design, [{ op: 'addPage', afterId: null, page: emptyPage(11) }], user);
    expect(r.skipped[0]!.reason).toBe('invalid');

    const single: Design = { ...sample(), format: { kind: 'single', w: 1080, h: 1350 } };
    single.pages = [single.pages[0]!];
    single.claims = single.claims.filter((c) => c.nodeId === 'n2');
    expect(apply(single, [{ op: 'addPage', afterId: 'p1', page: emptyPage(1) }], user).skipped[0]!.reason).toBe('invalid');
  });

  test('addPage with afterId null puts the page first', () => {
    const r = apply(sample(), [{ op: 'addPage', afterId: null, page: emptyPage(1) }], user);
    expect(r.design.pages.map((p) => p.id)).toEqual(['p101', 'p1', 'p11']);
  });

  test('deletePage of the last page is invalid', () => {
    let r = apply(sample(), [{ op: 'deletePage', pageId: 'p11' }], user);
    expect(r.skipped).toEqual([]);
    expect(r.design.claims.map((c) => c.nodeId)).toEqual(['n2']);
    r = apply(r.design, [{ op: 'deletePage', pageId: 'p1' }], user);
    expect(r.skipped[0]!.reason).toBe('invalid');
  });

  test('duplicatePage gives fresh ids to every node and item', () => {
    const d = sample();
    const r = apply(d, [{ op: 'duplicatePage', pageId: 'p1' }], user);
    expect(r.skipped).toEqual([]);
    expect(r.design.pages).toHaveLength(3);
    const [orig, copy] = [r.design.pages[0]!, r.design.pages[1]!];
    const origIds = new Set(allIds([orig]));
    const copyIds = allIds([copy]);
    expect(copyIds.length).toBe(origIds.size);
    expect(copyIds.filter((id) => origIds.has(id))).toEqual([]);
    const block = copy.root.children![1] as { data: unknown };
    expect(blockItemIds(block.data).every((id) => id.startsWith('i'))).toBe(true);
    const copyHeadline = copy.root.children![0]!;
    expect(r.design.claims.some((c) => c.nodeId === copyHeadline.id)).toBe(true);
  });

  test('duplicatePage of a page with a free node keeps home and spacer pointing at the copies', () => {
    const r = apply(sample(), [{ op: 'duplicatePage', pageId: 'p11' }], user);
    expect(r.skipped).toEqual([]);
    const copy = r.design.pages[2]!;
    const kids = copy.root.children! as Record<string, any>[];
    const spacer = kids.find((k) => k.type === 'spacer')!;
    const free = kids.find((k) => k.position)!;
    expect(spacer.forId).toBe(free.id);
    expect(free.position.home.parentId).toBe(copy.root.id);
  });

  test('movePage reorders', () => {
    const r = apply(sample(), [{ op: 'movePage', pageId: 'p1', afterId: 'p11' }], user);
    expect(r.design.pages.map((p) => p.id)).toEqual(['p11', 'p1']);
  });

  test('setFormat single with 2 pages is invalid; carousel always valid', () => {
    expect(apply(sample(), [{ op: 'setFormat', kind: 'single' }], user).skipped[0]!.reason).toBe('invalid');
    expect(apply(sample(), [{ op: 'setFormat', kind: 'carousel' }], user).skipped).toEqual([]);
  });
});
