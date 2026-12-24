import { describe, expect, test } from 'vitest';
import {
  checkBareLines, checkBodySize, checkCoverItems, checkEmptyRows, checkFill, checkGroupOverlap, checkHollowPanels, contentBands, checkLargestGap, checkMustInclude, checkPageRepeats, checkRepeatedLabel, checkRestatesHeadline, checkRoleConsistency, checkTypeRatio, checkWordBudget,
  designWords, runCompositionChecks, topLevelGroups,
} from './composition.ts';
import type { Design } from '@vb/schema';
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

const PAGE_BG = '#14122B';
/** A text part (always content). */
const txt = (id: string, y: number, h: number, over: Parameters<typeof node>[1] = {}) =>
  node(id, { kind: 'text', name: id, box: { x: 64, y, w: 952, h }, bgColor: null, ...over });
/** An element with no background of its own (a layout box). */
const box = (id: string, y: number, h: number, over: Parameters<typeof node>[1] = {}) =>
  node(id, { kind: 'element', name: id, box: { x: 64, y, w: 952, h }, bgColor: null, ...over });
/** An element with its own background: a panel, card or strip. */
const panel = (id: string, y: number, h: number, over: Parameters<typeof node>[1] = {}) => box(id, y, h, { bgColor: '#232046', ...over });
const pg = (nodes: Parameters<typeof page>[0]) => page(nodes, { nodes: [{ id: 'n1', name: 'Page', kind: 'element', box: { x: 0, y: 0, w: 1080, h: 1350 }, clipped: { x: 0, y: 0 }, free: false, decoration: false, bgColor: null }, ...nodes] });
const spans = (m: ReturnType<typeof pg>) => contentBands(m, PAGE_BG).map((b) => [b.top, b.bottom]);

describe('content bands', () => {
  test('what is drawn, merged into horizontal bands; layout boxes, decoration, thin lines, spacers and the footer are not content', () => {
    const m = pg([
      txt('Headline', 64, 200),
      box('Timeline', 300, 700),
      txt('Step 1', 300, 100, { parentId: 'Timeline' }),
      node('Icon', { kind: 'icon', box: { x: 64, y: 380, w: 80, h: 80 }, parentId: 'Timeline' }),
      txt('Step 2', 520, 100, { parentId: 'Timeline' }),
      box('Rail', 300, 700, { bgColor: '#FFC94A', box: { x: 100, y: 300, w: 4, h: 700 }, free: true, parentId: 'Timeline' }),
      panel('Blob', 0, 900, { decoration: true }),
      txt('Blob text', 900, 60, { parentId: 'Blob' }),
      node('Gap', { kind: 'spacer', box: { x: 64, y: 620, w: 952, h: 300 } }),
      box('Footer', 1257, 29, { name: 'Footer', free: true }),
      txt('Brand', 1257, 29, { parentId: 'Footer', role: 'brand' }),
    ]);
    expect(spans(m)).toEqual([[64, 264], [300, 460], [520, 620]]);
  });

  test('a panel up to 200px tall counts whole; a taller panel counts only where its content is', () => {
    const m = pg([
      panel('Strip', 64, 160),
      panel('Card', 300, 700),
      txt('Card title', 340, 60, { parentId: 'Card' }),
    ]);
    expect(spans(m)).toEqual([[64, 224], [340, 400]]);
  });

  test('an outline card (a border, no background) is drawn; a box the colour of the page, or a full-bleed colour field, is not', () => {
    const m = pg([
      box('Outline', 64, 150, { bordered: true }),
      box('Same as page', 400, 150, { bgColor: PAGE_BG }),
      panel('Field', 0, 1350, { box: { x: 0, y: 0, w: 540, h: 1350 } }),
    ]);
    expect(spans(m)).toEqual([[64, 214]]);
  });

  test('block items share their block\'s id and have the block as parent: no loop, both count (R7 replay)', () => {
    const block = node('b1', { kind: 'block', name: 'Stat', box: { x: 64, y: 300, w: 952, h: 400 }, bgColor: null });
    const item = node('b1', { kind: 'blockItem', itemId: 'i1', parentId: 'b1', box: { x: 64, y: 300, w: 952, h: 100 }, bgColor: null });
    expect(spans(pg([block, item]))).toEqual([[300, 700]]);
  });

  test('small dots and pills are drawn content; only long thin boxes are lines', () => {
    const dot = (id: string, x: number) => box(id, 1120, 10, { bgColor: '#5B4BDB', box: { x, y: 1120, w: 20, h: 10 } });
    expect(spans(pg([txt('Text', 64, 100), dot('Dot 1', 64), dot('Dot 2', 100), box('Rule', 600, 2, { bgColor: '#5B4BDB', box: { x: 64, y: 600, w: 952, h: 2 } })]))).toEqual([[64, 164], [1120, 1130]]);
  });

  test('a part inside a panel is not drawn just because the panel is behind it', () => {
    const m = pg([panel('Card', 300, 600), box('Inner', 320, 150, { parentId: 'Card', bgColor: '#232046' })]);
    expect(spans(m)).toEqual([]);
  });
});

describe('fill', () => {
  test('content ending 226px above the footer zone is an error on generation, named by its lowest part', () => {
    const items = checkFill(pg([txt('Header', 64, 200), txt('Note', 900, 80)]), 'generation', { pageBg: PAGE_BG });
    expect(items).toEqual([expect.objectContaining({ check: 'fill', severity: 'error', nodeId: 'Note', measured: { px: 226 } })]);
    expect(items[0]!.message).toBe('Content ends at y 980; 226px of the usable area is empty above the footer (at most 96px)');
  });

  test('the same page on an edit is a warning', () => {
    expect(checkFill(pg([txt('Note', 64, 916)]), 'edit', { pageBg: PAGE_BG })[0]).toMatchObject({ severity: 'warning' });
  });

  test('content within 96px of the footer zone passes', () => {
    expect(checkFill(pg([txt('Note', 64, 1050)]), 'generation', { pageBg: PAGE_BG })).toEqual([]);
  });

  test('a stretched box does not fill the page: its content does (review finding C1)', () => {
    const m = pg([txt('Header', 64, 200), box('Cards', 300, 906), txt('Card text', 300, 300, { parentId: 'Cards' })]);
    expect(checkFill(m, 'generation', { pageBg: PAGE_BG })).toEqual([expect.objectContaining({ check: 'fill', nodeId: 'Card text', measured: { px: 606 } })]);
  });

  test('two small cards in the middle of an empty page fail', () => {
    const m = pg([panel('Card 1', 500, 150), panel('Card 2', 670, 150)]);
    expect(checkFill(m, 'generation', { pageBg: PAGE_BG })).toEqual([expect.objectContaining({ check: 'fill', nodeId: 'Card 2', measured: { px: 386 } })]);
  });

  test('a balanced layout (big statement, hero number, type poster) is held to its balance instead', () => {
    const m = pg([txt('Statement', 435, 400, { role: 'headline' })]);
    for (const layout of ['hero-number', 'type-poster']) expect(checkFill(m, 'generation', { layout, pageBg: PAGE_BG })).toEqual([]);
    expect(checkFill(m, 'generation', { layout: 'stacked-rows', pageBg: PAGE_BG })).toHaveLength(1);
  });

  test('the design agent\'s pages (owner, 2026-12-22): at most 48px above the footer zone', () => {
    const strict = { pageBg: PAGE_BG, fillMaxGap: 48 };
    expect(checkFill(pg([txt('Note', 64, 1094)]), 'generation', strict)).toEqual([]); // ends at 1158: 48px
    expect(checkFill(pg([txt('Note', 64, 1092)]), 'generation', strict)).toHaveLength(1); // ends at 1156: 50px
    expect(checkFill(pg([txt('Note', 64, 1076)]), 'generation', strict)).toEqual([expect.objectContaining({ check: 'fill', measured: { px: 66 } })]);
    expect(checkFill(pg([txt('Note', 64, 1076)]), 'generation', strict)[0]!.message).toBe('Content ends at y 1140; 66px of the usable area is empty above the footer (at most 48px)');
  });

  test('with balancedFill a centred page stays centred: the space below may be at most a quarter more than above', () => {
    const opts = { layout: 'type-poster', pageBg: PAGE_BG, fillMaxGap: 48, balancedFill: true };
    // Centred: 371 above, 371 below.
    expect(checkFill(pg([txt('Statement', 435, 400, { role: 'headline' })]), 'generation', opts)).toEqual([]);
    // Pushed up (T3 c1 in p4-T): 200 above, 642 below.
    const high = checkFill(pg([txt('Statement', 264, 300, { role: 'headline' })]), 'generation', opts);
    expect(high).toEqual([expect.objectContaining({ check: 'fill', severity: 'error', measured: { px: 642 } })]);
    expect(high[0]!.message).toBe('Content ends at y 564; 642px is empty below it and 200px above it: on a centred page the space below may be at most 25% more than above');
    // Without balancedFill the old rule stands: the balance check judges it.
    expect(checkFill(pg([txt('Statement', 264, 300, { role: 'headline' })]), 'generation', { ...opts, balancedFill: false })).toEqual([]);
  });
});

describe('largest gap', () => {
  test('a 150px empty run between two bands is an error on generation, on the lower band', () => {
    const items = checkLargestGap(pg([txt('Header', 64, 200), txt('Card', 414, 700)]), 'generation', { pageBg: PAGE_BG });
    expect(items).toEqual([expect.objectContaining({ check: 'largestGap', severity: 'error', nodeId: 'Card', measured: { px: 150 } })]);
    expect(items[0]!.message).toBe('150px empty between Header and Card (at most 96px)');
  });

  test('on an edit a run over 96px is a warning, and over 30% of the usable height (343px) an error', () => {
    const at = (gap: number) => checkLargestGap(pg([txt('Header', 64, 200), txt('Card', 264 + gap, 100)]), 'edit', { pageBg: PAGE_BG }).map((i) => i.severity);
    expect(at(96)).toEqual([]);
    expect(at(200)).toEqual(['warning']);
    expect(at(343)).toEqual(['warning']);
    expect(at(344)).toEqual(['error']);
  });

  test('steps pushed to the top of a stretched box leave a run the box hides: named with the box (E-space, review finding C1)', () => {
    const m = pg([
      txt('Header', 64, 292),
      box('Timeline', 388, 626),
      box('Rail', 436, 530, { parentId: 'Timeline', bgColor: '#FFC94A', free: true, box: { x: 118, y: 436, w: 4, h: 530 } }),
      txt('Lesson 1', 388, 112, { parentId: 'Timeline' }),
      txt('Lesson 2', 532, 112, { parentId: 'Timeline' }),
      txt('Lesson 3', 676, 112, { parentId: 'Timeline' }),
      panel('Takeaway bar', 1046, 160),
    ]);
    const items = checkLargestGap(m, 'generation', { pageBg: PAGE_BG });
    expect(items).toEqual([expect.objectContaining({ check: 'largestGap', severity: 'error', nodeId: 'Takeaway bar', measured: { px: 258 } })]);
    expect(items[0]!.message).toBe('258px empty between Lesson 3 and Takeaway bar (at most 96px); Timeline is stretched over 226px of it');
  });

  test('bands side by side do not make a run', () => {
    const m = pg([txt('Left', 64, 1100, { box: { x: 64, y: 64, w: 460, h: 1100 } }), txt('Right', 64, 300, { box: { x: 556, y: 64, w: 460, h: 300 } })]);
    expect(checkLargestGap(m, 'generation', { pageBg: PAGE_BG })).toEqual([]);
  });

  test('big-statement: space above and below the statement may differ by at most 25%', () => {
    const unbalanced = checkLargestGap(pg([txt('Statement', 300, 400, { role: 'headline' })]), 'generation', { layout: 'type-poster', pageBg: PAGE_BG });
    // above: 300 - 64 = 236; below: 1206 - 700 = 506
    expect(unbalanced).toEqual([expect.objectContaining({ check: 'largestGap', severity: 'error', nodeId: 'Statement' })]);
    expect(unbalanced[0]!.message).toBe('Statement has 236px above and 506px below; on a big statement they may differ by at most 25%');
    expect(checkLargestGap(pg([txt('Statement', 435, 400, { role: 'headline' })]), 'generation', { layout: 'type-poster', pageBg: PAGE_BG })).toEqual([]);
  });

  test('balanced layouts: a kicker, a statement in the optical middle and a signature pass; the runs around the statement are not capped', () => {
    const m = pg([txt('Kicker', 64, 40, { role: 'label' }), txt('Statement', 400, 400, { role: 'headline' }), txt('Signature', 1120, 60)]);
    for (const layout of ['hero-number', 'type-poster']) expect(checkLargestGap(m, 'generation', { layout, pageBg: PAGE_BG })).toEqual([]);
    expect(checkLargestGap(m, 'generation', { pageBg: PAGE_BG }).map((i) => i.nodeId)).toEqual(['Statement', 'Signature']);
  });

  test('hero number: the focal part is the largest number when there is no headline', () => {
    const m = pg([txt('Label', 64, 40, { role: 'label', fontSizePx: 22 }), txt('Number', 200, 240, { role: 'number', fontSizePx: 200 }), txt('Note', 1100, 60, { fontSizePx: 28 })]);
    const items = checkLargestGap(m, 'generation', { layout: 'hero-number', pageBg: PAGE_BG });
    expect(items.map((i) => [i.nodeId, i.message])).toEqual([['Number', 'Number has 96px above and 660px below; on a big statement they may differ by at most 25%']]);
  });

  test('a statement at the top of a filled page, with ordinary gaps, is not unbalanced (live run 2026-12-20)', () => {
    const header = txt('Header', 64, 280, { role: 'headline' });
    expect(checkLargestGap(pg([header, txt('Card', 392, 814)]), 'generation', { layout: 'type-poster', pageBg: PAGE_BG })).toEqual([]);
    expect(checkLargestGap(pg([header, txt('Card', 544, 662)]), 'generation', { layout: 'type-poster', pageBg: PAGE_BG })).toHaveLength(1);
  });
});

describe('hollow panel', () => {
  test('a tall card holding one line at the top is an error on generation, naming the empty run', () => {
    const m = pg([panel('Step card', 300, 600, { inset: { top: 40, bottom: 40 } }), txt('Step text', 340, 80, { parentId: 'Step card' })]);
    const items = checkHollowPanels(m, 'generation', PAGE_BG);
    expect(items).toEqual([expect.objectContaining({ check: 'hollowPanel', severity: 'error', nodeId: 'Step card', measured: { px: 440, percent: 15 } })]);
    expect(items[0]!.message).toBe('Step card is 600px tall but its content covers 15% of it, with 440px empty inside: shrink the panel or enlarge its content');
  });

  test('on an edit it is a warning', () => {
    const m = pg([panel('Card', 300, 600), txt('Text', 300, 80, { parentId: 'Card' })]);
    expect(checkHollowPanels(m, 'edit', PAGE_BG).map((i) => i.severity)).toEqual(['warning']);
  });

  test('a card with a title at the top, text at the bottom and 40px between passes', () => {
    const m = pg([
      panel('Card', 300, 240, { inset: { top: 48, bottom: 48 } }),
      txt('Card title', 348, 50, { parentId: 'Card' }),
      txt('Card text', 438, 54, { parentId: 'Card' }),
    ]);
    expect(checkHollowPanels(m, 'generation', PAGE_BG)).toEqual([]);
  });

  test('content that covers most of the card but leaves one run over 120px still fails', () => {
    const m = pg([panel('Card', 100, 1000), txt('Top', 100, 400, { parentId: 'Card' }), box('Row', 600, 500, { parentId: 'Card', bgColor: '#232046' }), txt('Bottom', 650, 450, { parentId: 'Row' })]);
    expect(checkHollowPanels(m, 'generation', PAGE_BG)).toEqual([expect.objectContaining({ nodeId: 'Card', measured: { px: 150, percent: 85 } })]);
  });

  test('a panel holding tall cards is covered by them; only the hollow card is reported (R4 replay)', () => {
    const m = pg([
      panel('Area', 200, 800, { bgColor: '#1A1835' }),
      panel('Card 1', 200, 380, { parentId: 'Area' }), txt('Card 1 text', 220, 340, { parentId: 'Card 1' }),
      panel('Card 2', 620, 380, { parentId: 'Area' }), txt('Card 2 text', 640, 60, { parentId: 'Card 2' }),
    ]);
    expect(checkHollowPanels(m, 'generation', PAGE_BG).map((i) => i.nodeId)).toEqual(['Card 2']);
  });

  test('outline cards count; panels up to 200px, decoration, full-bleed fields and boxes without their own background do not', () => {
    const m = pg([
      box('Outline', 64, 400, { bordered: true }), txt('Outline text', 64, 60, { parentId: 'Outline' }),
      panel('Chip', 500, 200), txt('Chip text', 500, 40, { parentId: 'Chip' }),
      panel('Blob', 600, 500, { decoration: true }),
      panel('Field', 0, 1350, { box: { x: 0, y: 0, w: 540, h: 1350 } }), txt('Number', 600, 200, { parentId: 'Field' }),
      box('Wrapper', 700, 400), txt('Wrapped', 700, 40, { parentId: 'Wrapper' }),
    ]);
    expect(checkHollowPanels(m, 'generation', PAGE_BG).map((i) => i.nodeId)).toEqual(['Outline']);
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

  test('a term in a source line or in the footer is on the page: the reader sees it (p4-T: T1 and T2 failed with their source shown)', () => {
    const d = sample();
    const root = d.pages[0]!.root as unknown as { children: unknown[] };
    root.children.push({ id: 'src', tag: 'p', role: 'source', name: 'Source', runs: [{ text: 'Source: Search Engine Roundtable, 16 Dec 2026' }] });
    root.children.push({ id: 'ft', tag: 'div', role: 'group', name: 'Footer', children: [{ id: 'fs', tag: 'p', role: 'source', name: 'Source', runs: [{ text: 'Sources: Google, OpenAI' }] }] });
    expect(checkMustInclude(d, ['Search Engine Roundtable', '16 Dec 2026', 'OpenAI'])).toEqual([]);
    expect(checkMustInclude(d, ['Accertify'])).toHaveLength(1);
    // Other checks still leave source lines and the footer out: they are code's.
    expect(designWords(d.pages[0]!)).not.toContain('Roundtable');
  });
});

/** A carousel: one list of body texts per page. */
const carousel = (pages: string[][], role = 'body'): Design => ({
  ...sample(), format: { ...sample().format, kind: 'carousel' },
  pages: pages.map((texts, i) => ({
    ...sample().pages[0]!, id: `p${i + 1}`,
    root: { id: `r${i + 1}`, type: 'element', tag: 'div', name: 'Page', children: texts.map((t, k) => ({ id: `t${i + 1}${k}`, type: 'text', tag: 'p', role, runs: [{ text: t }] })) },
  })),
}) as unknown as Design;

describe('must include on a carousel', () => {
  const plan = { pages: [{ message: 'Step 1: Pick a manager with shared vaults' }, { message: 'Step 2: Install the phone app' }, { message: 'Turn on the second sign-in step' }], items: ['Pick a manager with shared vaults', 'Install the phone app', 'Step 3: Turn on two-factor sign-in for the manager'] };
  const terms = ['shared vaults', 'phone app', 'two-factor'];
  test('while only the cover exists, it is held to its own message (live run 2026-12-20: the whole list went on the cover)', () => {
    expect(checkMustInclude(carousel([['Pick a manager']]), terms, plan).map((i) => i.message)).toEqual(['Must-include "shared vaults" is not on the page']);
    expect(checkMustInclude(carousel([['Pick a manager with shared vaults']]), terms, plan)).toEqual([]);
  });
  test('on the whole carousel a missing term is reported on the page it belongs to', () => {
    const d = carousel([['Pick a manager with shared vaults'], ['Install it'], ['Turn it on']]);
    expect(checkMustInclude(d, terms, plan).map((i) => [i.pageId, i.message])).toEqual([['p2', 'Must-include "phone app" is not on the page'], ['p3', 'Must-include "two-factor" is not on the page']]);
  });
});

describe('repeated carousel pages', () => {
  const steps = ['Pick a manager your whole team can use', 'Install the browser extension and phone app', 'Create one long master passphrase', 'Turn on two-factor sign-in for it'];
  test('a page with the same list as an earlier page is an error, even reworded a little; a warning on edits', () => {
    const d = carousel([steps, ['Choose a manager your whole team can use', ...steps.slice(1)]]);
    expect(checkPageRepeats(d, 'generation')).toEqual([expect.objectContaining({ check: 'pageRepeat', severity: 'error', pageId: 'p2' })]);
    expect(checkPageRepeats(d, 'edit')[0]!.severity).toBe('warning');
  });
  test('an overview followed by one step per page is fine, and so are labels and short markers on every page', () => {
    expect(checkPageRepeats(carousel([steps, [steps[0]!], [steps[1]!]]), 'generation')).toEqual([]);
    expect(checkPageRepeats(carousel([['Step 1', 'Step 2'], ['Step 1', 'Step 2']]), 'generation')).toEqual([]);
    expect(checkPageRepeats(carousel([steps, steps], 'label'), 'generation')).toEqual([]);
  });
});

describe('carousel covers and content pages (vb4 P7)', () => {
  const items = ['Neck: drop your ear toward your shoulder, hold for 15 seconds on each side.', 'Shoulders: roll them back slowly 10 times, then forward 10 times.', 'Back: sit tall, cross your arms and twist slowly to each side.'];
  test('a cover that gives two items away is an error; names of the items, or one item, are a teaser', () => {
    expect(checkCoverItems(carousel([['Four stretches', ...items], [items[0]!]]), items, 'generation')).toEqual([expect.objectContaining({ check: 'coverItems', severity: 'error', pageId: 'p1' })]);
    expect(checkCoverItems(carousel([['Four stretches', ...items]]), items, 'edit')[0]!.severity).toBe('warning');
    expect(checkCoverItems(carousel([['Four stretches', 'Neck', 'Shoulders', 'Back'], items]), items, 'generation')).toEqual([]);
    expect(checkCoverItems(carousel([['Four stretches', items[0]!], items]), items, 'generation')).toEqual([]);
    const single = carousel([['Four stretches', ...items]]);
    expect(checkCoverItems({ ...single, format: { ...single.format, kind: 'single' } }, items, 'generation')).toEqual([]);
  });

  test('content pages keep one size per role among themselves; the cover and the closing page have their own', () => {
    const base = carousel([['a'], ['b'], ['c'], ['d']]);
    const d = { ...base, pages: base.pages.map((p, i) => ({ ...p, role: (['cover', 'content', 'content', 'closing'] as const)[i]! })) };
    const at = (pageId: string, px: number) => page([node(`${pageId}b`, { role: 'body', fontSizePx: px })], { pageId });
    expect(checkRoleConsistency({ p1: at('p1', 34), p2: at('p2', 44), p3: at('p3', 44), p4: at('p4', 72) }, d)).toEqual([]);
    expect(checkRoleConsistency({ p1: at('p1', 34), p2: at('p2', 44), p3: at('p3', 34), p4: at('p4', 72) }, d)).toEqual([expect.objectContaining({ check: 'roleConsistency', pageId: 'p3' })]);
  });

  test('platform rules: over the word budget is an error when strict; body text under the platform minimum is an error', () => {
    const d = carousel([['one two three four five six']]);
    expect(checkWordBudget(d, 'p1', 5, true).map((i) => i.severity)).toEqual(['error']);
    const m = page([node('b', { role: 'body', fontSizePx: 28 }), node('l', { role: 'label', fontSizePx: 22 }), node('ok', { role: 'body', fontSizePx: 34 })]);
    expect(checkBodySize(m, 34)).toEqual([expect.objectContaining({ check: 'textSize', severity: 'error', nodeId: 'b' })]);
    const run = (mode: 'generation' | 'edit') => runCompositionChecks(d, 'p1', m, { mode, maxWords: 5, strictWords: true, minBody: 34 }).filter((i) => ['textSize', 'wordBudget'].includes(i.check)).map((i) => [i.check, i.severity]);
    expect(run('generation')).toEqual([['wordBudget', 'error'], ['textSize', 'error']]);
    expect(run('edit')).toEqual([['wordBudget', 'warning']]);
  });
});

describe('empty rows', () => {
  const row = (i: number, text?: string) => [
    node(`row${i}`, { kind: 'element', name: `Step ${i}`, box: { x: 64, y: i * 150, w: 952, h: 112 } }),
    node(`mark${i}`, { parentId: `row${i}`, role: 'label', textLength: 6, box: { x: 80, y: i * 150, w: 80, h: 30 } }),
    ...(text ? [node(`text${i}`, { parentId: `row${i}`, role: 'body', textLength: text.length, box: { x: 200, y: i * 150, w: 700, h: 40 } })] : []),
  ];
  test('rows with a marker and no text beside a row with text are named once', () => {
    const m = page([...row(1), ...row(2, 'Import the passwords saved in your browser'), ...row(3)]);
    const items = checkEmptyRows(m, 'generation');
    expect(items).toEqual([expect.objectContaining({ check: 'emptyRows', severity: 'error', nodeId: 'row1' })]);
    expect(items[0]!.message).toContain('Step 1, Step 3');
    expect(checkEmptyRows(m, 'edit')[0]!.severity).toBe('warning');
  });
  test('a list whose rows all have text, and one of short labels only, are fine', () => {
    expect(checkEmptyRows(page([1, 2, 3].flatMap((i) => row(i, 'Import the passwords saved'))), 'generation')).toEqual([]);
    expect(checkEmptyRows(page([1, 2, 3].flatMap((i) => row(i))), 'generation')).toEqual([]);
  });
});

describe('runCompositionChecks', () => {
  test('runs fill, gap, hollow panels, overlap, type ratio and word budget for one page', () => {
    const d = sample();
    const m = pg([txt('Header', 64, 200), txt('Card', 414, 300), panel('Hollow', 800, 300), txt('Hollow text', 800, 40, { parentId: 'Hollow' })]);
    const kinds = runCompositionChecks(d, 'p1', m, { mode: 'generation', maxWords: 5 }).map((i) => i.check);
    expect(kinds).toEqual(expect.arrayContaining(['fill', 'largestGap', 'hollowPanel', 'wordBudget']));
  });
});

/** One page whose texts have the given roles. */
const textsPage = (texts: [string, string][]): Design => ({
  ...sample(),
  pages: [{ ...sample().pages[0]!, id: 'p1', root: { id: 'r1', type: 'element', tag: 'div', name: 'Page', children: texts.map(([role, t], k) => ({ id: `t${k}`, type: 'text', tag: 'p', role, name: `Text ${k}`, runs: [{ text: t }] })) } }],
}) as unknown as Design;

describe('restating the headline (vb4 P2.4)', () => {
  const core = 'One leaked password unlocks every account you reuse it on.';
  test('a closing box that says the core message again is a warning naming the part, in both modes', () => {
    const d = textsPage([['headline', 'One key opens every door'], ['body', 'Use a password manager'], ['title', 'Reuse one password and every account falls']]);
    const items = checkRestatesHeadline(d, 'p1', core);
    expect(items).toEqual([expect.objectContaining({ check: 'restatesHeadline', severity: 'warning', nodeId: 't2', nodeName: 'Text 2' })]);
    expect(items[0]!.message).toBe('"Reuse one password and every account falls" says the headline or the core message again: cut it, or make it say something new');
  });
  test('a subtitle that repeats the headline\'s words is a warning; the headline itself never is', () => {
    const d = textsPage([['headline', 'Six habits for deeper sleep'], ['body', 'Habits that give you deeper sleep, six of them']]);
    expect(checkRestatesHeadline(d, 'p1').map((i) => i.nodeId)).toEqual(['t1']);
  });
  test('items that share a word or two with the headline, and short labels, are fine', () => {
    const d = textsPage([['headline', 'Six habits for better sleep'], ['title', 'Better sleep starts with a dark room'], ['label', 'Sleep'], ['body', 'No screens one hour before bed']]);
    expect(checkRestatesHeadline(d, 'p1', 'Small habits add up to better sleep.')).toEqual([]);
  });
});

describe('repeated labels (vb4 P2.4)', () => {
  test('the same short label three times on a page is a warning on its first use', () => {
    const d = textsPage([['headline', 'Your accounts'], ['label', 'ACCOUNT'], ['body', 'Bank'], ['label', 'Account'], ['body', 'Email'], ['label', 'account:'], ['body', 'Shop']]);
    expect(checkRepeatedLabel(d, 'p1')).toEqual([expect.objectContaining({ check: 'repeatedLabel', severity: 'warning', nodeId: 't1', message: 'The label "ACCOUNT" appears 3 times on this page: say it once, or give each its own words' })]);
  });
  test('twice is fine, numbered markers differ, and symbols alone do not count', () => {
    expect(checkRepeatedLabel(textsPage([['label', 'Step'], ['label', 'Step'], ['label', '01'], ['label', '02'], ['label', '03'], ['body', '→'], ['body', '→'], ['body', '→']]), 'p1')).toEqual([]);
  });
  test('runCompositionChecks runs both, with the core message from the options', () => {
    const d = textsPage([['headline', 'One key opens every door'], ['title', 'Reuse one password and every account falls'], ['label', 'KEY'], ['label', 'KEY'], ['label', 'KEY']]);
    const m = pg([txt('Header', 64, 200)]);
    const kinds = runCompositionChecks(d, 'p1', m, { mode: 'generation', coreMessage: 'One leaked password unlocks every account you reuse it on.' }).map((i) => i.check);
    expect(kinds).toEqual(expect.arrayContaining(['restatesHeadline', 'repeatedLabel']));
  });
});

describe('diagram shapes (vb4 P3.2)', () => {
  const shape = (id: string, y: number, h: number, over: Parameters<typeof node>[1] = {}) => el(id, y, h, { box: { x: 200, y, w: 240, h }, drawn: 'filled', ...over });
  const between = (...parts: ReturnType<typeof node>[]) => checkLargestGap(page([txt('Headline', 64, 200), ...parts, txt('Close', 900, 300)]), 'generation').map((i) => i.measured?.px);
  test('filled shapes and outlines are content: the space they hold is not empty', () => {
    expect(between()).toEqual([636]);
    expect(between(shape('Circle', 300, 540))).toEqual([]);
    expect(between(shape('Ring', 300, 540, { drawn: 'outline' }))).toEqual([]);
  });
  test('a rail, a long open curve and a wide card drawn in SVG do not hide empty space', () => {
    expect(between(shape('Rail', 264, 636, { box: { x: 200, y: 264, w: 6, h: 636 }, drawn: 'stroke' }))).toEqual([636]);
    expect(between(shape('Road', 264, 636, { drawn: 'stroke' }))).toEqual([636]);
    expect(between(shape('Card', 264, 636, { box: { x: 64, y: 264, w: 952, h: 636 } }))).toEqual([636]);
  });
});

test('three bare lines are an error while a slide is made and a warning after; two may be an equals sign', () => {
  const of = (...counts: number[]) => ({ pageId: 'p1', w: 1080, h: 1350, nodes: [], fontsReady: true, bareLines: counts.map((count, i) => ({ id: `n${i}`, count })) });
  expect(checkBareLines(of(2), 'generation')).toEqual([]);
  expect(checkBareLines(of(2, 1), 'generation')).toEqual([expect.objectContaining({ check: 'bareLines', severity: 'error', nodeId: 'n0', message: expect.stringContaining('3 bare lines') })]);
  expect(checkBareLines(of(2, 1), 'edit')[0]!.severity).toBe('warning');
});
