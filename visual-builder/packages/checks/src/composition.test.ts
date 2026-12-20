import { describe, expect, test } from 'vitest';
import {
  checkFill, checkGroupOverlap, checkLargestGap, checkMustInclude, checkRoleConsistency, checkTypeRatio, checkWordBudget,
  designWords, runCompositionChecks, topLevelGroups,
} from './composition.ts';
import { node, page, sample } from './testkit.ts';

const el = (id: string, y: number, h: number, over: Parameters<typeof node>[1] = {}) =>
  node(id, { kind: 'element', name: id, box: { x: 64, y, w: 952, h }, ...over });

describe('top-level groups', () => {
  test('the page root children, with the Body replaced by its children; decoration and the footer left out', () => {
    const m = page([
      el('Header', 64, 200),
      el('Body', 300, 906, { name: 'Body' }),
      el('Step1', 300, 200, { parentId: 'Body' }),
      el('Step2', 520, 200, { parentId: 'Body' }),
      el('Blob', 0, 400, { decoration: true }),
      el('Footer', 1206, 80, { name: 'Footer' }),
    ]);
    expect(topLevelGroups(m).map((n) => n.id)).toEqual(['Header', 'Step1', 'Step2']);
  });

  test('a Body holding one list wrapper is opened one level more, so a list that stops halfway is seen', () => {
    const m = page([
      el('Header', 64, 200),
      el('Body', 300, 906, { name: 'Body' }),
      el('List', 300, 906, { parentId: 'Body' }),
      el('Item1', 300, 150, { parentId: 'List' }),
      el('Item2', 470, 150, { parentId: 'List' }),
    ]);
    expect(topLevelGroups(m).map((n) => n.id)).toEqual(['Header', 'Item1', 'Item2']);
  });
});

describe('fill', () => {
  test('content ending 226px above the footer zone is an error on generation', () => {
    const items = checkFill(page([el('Header', 64, 200), el('Card', 300, 680)]), 'generation');
    expect(items).toEqual([expect.objectContaining({ check: 'fill', severity: 'error', nodeId: 'Card', measured: { px: 226 } })]);
    expect(items[0]!.message).toBe('Content ends at y 980; 226px of the usable area is empty above the footer (at most 96px)');
  });

  test('the same page on an edit is a warning', () => {
    expect(checkFill(page([el('Card', 64, 916)]), 'edit')[0]).toMatchObject({ severity: 'warning' });
  });

  test('content within 96px of the footer zone passes', () => {
    expect(checkFill(page([el('Card', 64, 1050)]), 'generation')).toEqual([]);
  });
});

describe('largest gap', () => {
  test('a 150px gap between two groups is an error on the lower group', () => {
    const items = checkLargestGap(page([el('Header', 64, 200), el('Card', 414, 700)]));
    expect(items).toEqual([expect.objectContaining({ check: 'largestGap', severity: 'error', nodeId: 'Card', measured: { px: 150 } })]);
    expect(items[0]!.message).toBe('150px empty between Header and Card (at most 96px)');
  });

  test('groups side by side do not make a gap', () => {
    const m = page([el('Left', 64, 1100, { box: { x: 64, y: 64, w: 460, h: 1100 } }), el('Right', 64, 300, { box: { x: 556, y: 64, w: 460, h: 300 } })]);
    expect(checkLargestGap(m)).toEqual([]);
  });

  test('big-statement: space above and below the statement may differ by at most 25%', () => {
    const statement = node('Statement', { kind: 'text', role: 'headline', name: 'Statement', box: { x: 64, y: 300, w: 952, h: 400 } });
    const unbalanced = checkLargestGap(page([statement]), 'big-statement');
    // above: 300 - 64 = 236; below: 1206 - 700 = 506
    expect(unbalanced).toEqual([expect.objectContaining({ check: 'largestGap', nodeId: 'Statement' })]);
    expect(unbalanced[0]!.message).toBe('Statement has 236px above and 506px below; on a big statement they may differ by at most 25%');
    const centred = node('Statement', { kind: 'text', role: 'headline', name: 'Statement', box: { x: 64, y: 435, w: 952, h: 400 } });
    expect(checkLargestGap(page([centred]), 'big-statement')).toEqual([]);
  });

  test('big-statement: a statement at the top of a filled page, with ordinary gaps, is not unbalanced (live run 2026-12-20)', () => {
    const header = node('Header', { role: 'headline', name: 'Header', box: { x: 64, y: 64, w: 952, h: 280 } });
    expect(checkLargestGap(page([header, el('Card', 392, 814)]), 'big-statement')).toEqual([]);
    expect(checkLargestGap(page([header, el('Card', 544, 662)]), 'big-statement')).toHaveLength(1);
  });
});

describe('group overlap', () => {
  test('two laid-out groups crossing is an error naming both', () => {
    const items = checkGroupOverlap(page([el('Header', 64, 300), el('Card', 340, 600)]));
    expect(items).toEqual([expect.objectContaining({ check: 'groupOverlap', severity: 'error', nodeId: 'Card', measured: { px: 24 } })]);
    expect(items[0]!.message).toBe('Card overlaps Header by 24px');
  });

  test('a free (absolutely placed) part may sit over a group', () => {
    expect(checkGroupOverlap(page([el('Card', 64, 600), el('Badge', 100, 80, { free: true })]))).toEqual([]);
  });
});

describe('type ratio', () => {
  test('a headline under 2.5× the largest body text is a warning', () => {
    const items = checkTypeRatio(page([
      node('h', { role: 'headline', name: 'Headline', fontSizePx: 56 }),
      node('b', { role: 'body', name: 'Body text', fontSizePx: 28 }),
    ]));
    expect(items).toEqual([expect.objectContaining({ check: 'typeRatio', severity: 'warning', nodeId: 'h', measured: { ratio: 2 } })]);
  });

  test('2.5× or more passes; a page without body text passes', () => {
    expect(checkTypeRatio(page([node('h', { role: 'headline', fontSizePx: 72 }), node('b', { role: 'body', fontSizePx: 28 })]))).toEqual([]);
    expect(checkTypeRatio(page([node('h', { role: 'headline', fontSizePx: 40 })]))).toEqual([]);
  });
});

describe('role consistency', () => {
  test('two body texts on one page in different sizes or weights is an error on the odd one', () => {
    const items = checkRoleConsistency({
      p1: page([
        node('a', { role: 'body', name: 'Tip 1', fontSizePx: 28, fontWeight: 400 }),
        node('b', { role: 'body', name: 'Tip 2', fontSizePx: 28, fontWeight: 400 }),
        node('c', { role: 'body', name: 'Tip 3', fontSizePx: 34, fontWeight: 500 }),
      ]),
    });
    expect(items).toEqual([expect.objectContaining({ check: 'roleConsistency', severity: 'error', pageId: 'p1', nodeId: 'c' })]);
    expect(items[0]!.message).toBe('Tip 3 (body) is 34px weight 500; other body texts are 28px weight 400');
  });

  test('one step of weight at the same size (700 and 800) is only a warning; two steps are an error', () => {
    const odd = (fontWeight: number) => checkRoleConsistency({ p1: page([
      node('a', { role: 'label', fontSizePx: 22, fontWeight: 700 }), node('b', { role: 'label', fontSizePx: 22, fontWeight: 700 }), node('c', { role: 'label', fontSizePx: 22, fontWeight }),
    ]) }).map((i) => [i.nodeId, i.severity]);
    expect(odd(800)).toEqual([['c', 'warning']]);
    expect(odd(400)).toEqual([['c', 'error']]);
  });

  test('across carousel pages the same role must match too', () => {
    const items = checkRoleConsistency({
      p1: page([node('a', { role: 'title', fontSizePx: 56, fontWeight: 700 })]),
      p2: page([node('b', { role: 'title', fontSizePx: 56, fontWeight: 700 })], { pageId: 'p2' }),
      p3: page([node('c', { role: 'title', fontSizePx: 44, fontWeight: 700 })], { pageId: 'p3' }),
    });
    expect(items.map((i) => [i.pageId, i.nodeId])).toEqual([['p3', 'c']]);
  });

  test('roles outside headline, title, body and label are not compared', () => {
    expect(checkRoleConsistency({ p1: page([node('a', { role: 'number', fontSizePx: 96 }), node('b', { role: 'number', fontSizePx: 44 })]) })).toEqual([]);
  });
});

describe('words', () => {
  const design = sample();

  test('designWords counts page text and block text, leaving out the footer', () => {
    // "One key opens all your doors" (6) + timeline: Research, Talk to five real users. (1+5) + Build, Ship the smallest useful thing. (1+5) + "Your key" (2)
    expect(designWords(design.pages[0]!).length).toBeGreaterThanOrEqual(20);
  });

  test('a headline over 10 words and a page over the platform budget are warnings', () => {
    const d = sample();
    const h = d.pages[0]!.root as { children: { runs?: { text: string }[]; role?: string }[] };
    h.children[0]!.role = 'headline';
    h.children[0]!.runs = [{ text: 'one two three four five six seven eight nine ten eleven' }];
    const items = checkWordBudget(d, d.pages[0]!.id, 10);
    expect(items.map((i) => [i.check, i.severity, i.message])).toEqual([
      ['wordBudget', 'warning', 'Headline has 11 words; at most 10'],
      ['wordBudget', 'warning', expect.stringMatching(/^The page has \d+ words; at most 10 on this platform$/)],
    ]);
  });
});

describe('must include', () => {
  test('a term missing from the page text is an error on the first page', () => {
    const items = checkMustInclude(sample(), ['five real users', '62%']);
    expect(items).toEqual([expect.objectContaining({ check: 'mustInclude', severity: 'error', message: 'Must-include "62%" is not on the page' })]);
  });

  test('case and spacing do not matter, the characters do', () => {
    expect(checkMustInclude(sample(), ['FIVE  real users'])).toEqual([]);
  });
});

describe('runCompositionChecks', () => {
  test('runs fill, gap, overlap, type ratio and word budget for one page', () => {
    const d = sample();
    const m = page([el('Header', 64, 200), el('Card', 414, 300)]);
    const kinds = runCompositionChecks(d, 'p1', m, { mode: 'generation', maxWords: 5 }).map((i) => i.check);
    expect(kinds).toEqual(expect.arrayContaining(['fill', 'largestGap', 'wordBudget']));
  });
});
