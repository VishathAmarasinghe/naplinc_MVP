import { describe, expect, test } from 'vitest';
import { RUNNING_LINK, type Design, type ElementNode, type Page, type StyleSheet } from '@vb/schema';
import { joinRunning, runningOf, stampRunning, withoutRunning } from './running.ts';

const page = (id: string): Page => ({ id, background: [{ type: 'solid', color: '$bg' }], root: { id: `${id}n1`, tag: 'div', children: [{ id: `${id}n2`, tag: 'h1', runs: [{ text: 'Words' }] }] } });
const design = (id = 'p1') => ({ version: 1, nextId: 10, pages: [page(id)], claims: [], tokens: {}, lockedTokens: [] }) as unknown as Design;
const raw = { kind: 'edge' as const, decoration: 'ring', color: 'accent' as const, opacity: 0.4, y: 300, size: 400 };
const sheet = (running: unknown) => ({ line: 4, running }) as unknown as StyleSheet;
const kids = (p: Page) => p.root.children as ElementNode[];

describe('the part that runs through all slides', () => {
  test('what cannot be drawn is named and left out; sizes stay in their range', () => {
    const problems: string[] = [];
    expect(runningOf({ ...raw, decoration: 'unicorn' }, problems)).toBeUndefined();
    expect(runningOf({ ...raw, kind: 'line', size: 900 }, problems)).toMatchObject({ kind: 'line', decoration: '', size: 40 });
    expect(problems).toEqual(['running: there is no decoration "unicorn"', 'running.size: 900 is outside 2 to 40 for "line"']);
    expect(runningOf(null, [])).toBeUndefined();
  });

  test('a line stands under the words of every slide, at the same place, and only once', () => {
    const s = sheet(runningOf({ ...raw, kind: 'line', size: 6 }, []));
    const once = stampRunning(design(), s, { index: 0, total: 3 });
    const twice = stampRunning(once, s, { index: 0, total: 3 });
    expect(kids(twice.pages[0]!)).toHaveLength(2);
    expect(kids(twice.pages[0]!)[0]).toMatchObject({ link: RUNNING_LINK, role: 'decoration', style: { left: '0px', width: '1080px', top: '297px', height: '6px', background: '$accent' } });
    expect(kids(stampRunning(twice, sheet(undefined), { index: 0, total: 3 }).pages[0]!)).toEqual(kids(page('p1')));
  });

  test('over the edge: each slide alone shows both halves, the carousel holds the part once', () => {
    const s = sheet(runningOf(raw, []));
    const pages = [0, 1, 2].map((index) => stampRunning(design(`p${index + 1}`), s, { index, total: 3 }).pages[0]!);
    expect(pages.map((p) => kids(p).length)).toEqual([2, 3, 2]);
    const joined = joinRunning(pages);
    expect(joined.map((p) => kids(p).filter((n) => n.link === RUNNING_LINK).map((n) => [n.over, n.style!.left]))).toEqual([[[true, '880px']], [[true, '880px']], []]);
    expect(kids(withoutRunning(pages[1]!))).toEqual(kids(page('p2')));
  });
});
