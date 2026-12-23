import type { BaseMessage } from '@langchain/core/messages';
import { expect, test, vi } from 'vitest';
import { themeTokens, type DesignDraft, type ElementNode } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { baseState, branchOf, designLlm, PAGE_HTML, sampleBrief, sampleConcept, sampleFacts } from '../../test/graphState.ts';
import { testEnv } from '../../test/helpers.ts';
import type { GraphState } from '../graph/types.ts';
import { RunBudget } from '../models/budget.ts';
import { buildCarouselNode } from './buildCarousel.ts';
import { withSwipeNotes } from './design.ts';

// Whole runs with several branches (vb4 P2.6 adds a self-critique step per branch): ~1–2 s alone, but over 5 s when the
// full suite runs on a loaded machine.
vi.setConfig({ testTimeout: 20_000 });

const PLAN = [
  { role: 'cover' as const, message: 'One key opens every door' },
  { role: 'content' as const, message: 'Most people reuse one password' },
  { role: 'content' as const, message: 'One leak opens every account' },
  { role: 'closing' as const, message: 'Use a password manager' },
];
const pageHtml = (n: number) => `<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px"><h2 data-name="Title" data-role="title" style="font-size:72px">Page ${n} title</h2><p data-name="Body" style="font-size:28px">Page ${n} body</p></div>`;
const text = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : (x.content as { type: string; text?: string }[]).map((p) => p.text ?? '').join('\n'))).join('\n');
const pageOf = (m: BaseMessage[]) => Number(text(m).match(/Design page (\d+) of \d+/)?.[1] ?? 0);

function route(fail?: number) {
  return (m: BaseMessage[]) => {
    const n = pageOf(m);
    if (!n) return undefined;
    if (n === fail) return new Error(`page ${n} exploded`);
    return designLlm({ pages: [{ role: PLAN[n - 1]!.role, html: pageHtml(n), layoutPlan: 'plan', footerNote: null, blockJson: null, background: [{ type: 'solid', color: 'var(--bg)', angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null }] }], usedFactIds: ['f1'] });
  };
}

async function setup(fail?: number, before?: (m: BaseMessage[]) => unknown) {
  const pages = route(fail);
  const env = await testEnv({ measurer: fakeMeasurer(), route: (m) => (before?.(m) ?? pages(m)) as never });
  const concept = sampleConcept({ pages: PLAN });
  const draft: DesignDraft = {
    conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, env.rt.brand.defaultTheme), usedFactIds: ['f1'], round: 0, pagePlan: PLAN,
    pages: [{ id: 'p1', html: PAGE_HTML, background: [{ type: 'gradient', angle: 160, from: '$bg', to: '$bg-dark' }] }],
  };
  const s: GraphState = baseState(env.projectId, {
    input: { kind: 'idea', text: 'reuse', format: 'carousel' }, brief: sampleBrief({ format: 'carousel', pages: 4 }), facts: sampleFacts(),
    concepts: [concept], branches: { c1: { ...branchOf(concept), draft, status: 'ready' } }, chosenConceptId: 'c1',
  });
  return { env, s };
}
const titles = (root: ElementNode) => JSON.stringify(root);

test('build_carousel produces pages in plan order with cover first and closing last', async () => {
  const { env, s } = await setup();
  try {
    const out = await buildCarouselNode(env.rt, s);
    const b = out.branches!['c1']!;
    expect(b.design!.format.kind).toBe('carousel');
    expect(b.design!.pages.map((p) => p.role)).toEqual(['cover', 'content', 'content', 'closing']);
    expect(b.design!.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(titles(b.design!.pages[0]!.root)).toContain('62% reuse');
    for (const n of [2, 3, 4]) expect(titles(b.design!.pages[n - 1]!.root)).toContain(`Page ${n} title`);
    // Code writes the swipe cue on every page but the last (vb4 P7.1).
    expect(b.design!.pages.map((p) => p.footerNote)).toEqual(['Swipe →', 'Swipe →', 'Swipe →', undefined]);
    expect(b.status).toBe('ready');
    expect(b.reason).toBeUndefined();
    expect(b.roundTrip.map((t) => t.pageId)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(b.reports.at(-1)!.items.filter((i) => i.check === 'consistency')).toEqual([]);
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/design.json'))!.toString('utf8'));
    expect(saved.pages).toHaveLength(4);
    expect(out.costs!.length).toBe(3);
  } finally { await env.cleanup(); }
});

test('page 3+ prompts include cover and page 2 html', async () => {
  const { env, s } = await setup();
  try {
    await buildCarouselNode(env.rt, s);
    const byPage = new Map(env.fake.calls.map((c) => [pageOf(c), text(c)]));
    expect(byPage.get(2)).toContain('data-name="Headline"');
    expect(byPage.get(2)).not.toContain('Page 2 body');
    expect(byPage.get(2)).toContain('Most people reuse one password');
    for (const n of [3, 4]) {
      expect(byPage.get(n)).toContain('data-name="Headline"');
      expect(byPage.get(n)).toContain('Page 2 body');
      expect(byPage.get(n)).toContain(PLAN[n - 1]!.message);
      expect(byPage.get(n)).toContain('<untrusted_source');
      // Each page knows what the others say, so it can leave that out.
      expect(byPage.get(n)).toContain(`The other pages say this, so leave it off this page:\n- page 1: ${PLAN[0]!.message}`);
      expect(byPage.get(n)).not.toContain(`- page ${n}: `);
      expect(byPage.get(n)).not.toContain('every one appears on the page');
    }
    expect(env.fake.calls[0]![0]!.content).toContain('one page of a carousel');
  } finally { await env.cleanup(); }
});

test('a page failing twice is left out and reported', async () => {
  const { env, s } = await setup(3);
  try {
    const out = await buildCarouselNode(env.rt, s);
    const b = out.branches!['c1']!;
    expect(env.fake.calls.filter((c) => pageOf(c) === 3)).toHaveLength(2);
    expect(b.design!.pages.map((p) => p.role)).toEqual(['cover', 'content', 'closing']);
    expect(titles(b.design!.pages[2]!.root)).toContain('Page 4 title');
    expect(b.reason).toMatch(/left out page 3 of 4 .*page 3 exploded/);
    expect(b.status).toBe('ready');
  } finally { await env.cleanup(); }
});

test('batch mode builds every chosen concept', async () => {
  const { env, s } = await setup();
  try {
    const c2 = sampleConcept({ id: 'c2', idea: 'Second idea', pages: PLAN });
    const two: GraphState = {
      ...s, mode: 'batch', concepts: [...s.concepts, c2], chosenConceptIds: ['c1', 'c2'],
      branches: { ...s.branches, c2: { ...s.branches['c1']!, conceptId: 'c2', concept: c2, draft: { ...s.branches['c1']!.draft!, conceptId: 'c2' } } },
    };
    const out = await buildCarouselNode(env.rt, two);
    expect(Object.keys(out.branches!).sort()).toEqual(['c1', 'c2']);
    expect(out.branches!['c2']!.design!.pages).toHaveLength(4);
  } finally { await env.cleanup(); }
});

test('the carousel goes through review and fix: only the page the review names is redrawn, with the cover as style reference', async () => {
  const scores = (v: number) => ({ hierarchy: v, focus: v, balance: v, typography: v, spacing: v, polish: v });
  const reviews = [
    { scores: { ...scores(4), balance: 2 }, findings: [{ priority: 'P1', pageId: 'p3', partId: null, problem: 'Page 3 stops halfway.', fix: 'Spread the items.', needsUser: false }], summary: 'p3 is empty.' },
    { scores: scores(4), findings: [], summary: 'Good.' },
  ];
  const fixAsks: string[] = [];
  const { env, s } = await setup(undefined, (m) => {
    const t = text(m);
    if (t.includes('Mode: generation')) return reviews.shift();
    if (t.includes('## This task: fix a page you designed')) {
      fixAsks.push(t);
      return { ...designLlm({ pages: [{ role: 'content', html: pageHtml(3).replace('Page 3 title', 'Page 3 fixed'), layoutPlan: 'plan', footerNote: null, blockJson: null, background: [] }] }), changes: ['P1: spread'], notFixed: [] };
    }
    return undefined;
  });
  try {
    const events: string[] = [];
    const out = await buildCarouselNode(env.rt, s, { sink: { emit: (e) => { if (e.type === 'fix_started' || e.type === 'review_done') events.push(`${e.type}:${e.round}`); } } });
    const b = out.branches!['c1']!;
    expect(b.status).toBe('ready_after_fix');
    expect(fixAsks).toHaveLength(1);
    expect(fixAsks[0]).toContain('Return the page.');
    expect(fixAsks[0]).toContain('cover_html');
    expect(titles(b.design!.pages[2]!.root)).toContain('Page 3 fixed');
    expect(titles(b.design!.pages[1]!.root)).toContain('Page 2 title');
    // the cover branch used round 0; the carousel stage continues at 1
    expect(events).toEqual(['review_done:1', 'fix_started:1', 'review_done:2']);
    expect(await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/rounds/2/review.json')).not.toBeNull();
  } finally { await env.cleanup(); }
});

test('swipe notes: a cover alone knows more pages follow; a call to action stays on the last page only (vb4 P7.1)', () => {
  const page = (id: string, footerNote?: string) => ({ id, html: PAGE_HTML, background: [], ...(footerNote ? { footerNote } : {}) });
  const draft = (pages: DesignDraft['pages'], pagePlan?: DesignDraft['pagePlan']): DesignDraft => ({ conceptId: 'c1', approach: 'free', tokens: {}, usedFactIds: [], round: 0, pages, ...(pagePlan ? { pagePlan } : {}) });
  const notes = (d: DesignDraft) => withSwipeNotes(d).pages.map((p) => p.footerNote);
  expect(notes(draft([page('p1', 'Save this')], PLAN))).toEqual(['Swipe →']);
  expect(notes(draft([page('p1', 'Swipe for the steps'), page('p2'), page('p3', 'Save this')]))).toEqual(['Swipe for the steps', 'Swipe →', 'Save this']);
  expect(notes(draft([page('p1'), page('p2', 'Swipe →')]))).toEqual(['Swipe →', undefined]);
  expect(notes(draft([page('p1', 'Save this')]))).toEqual(['Save this']);
});

test('a page whose answers stay invalid is left out, and what it cost is in the costs', async () => {
  const { env, s } = await setup(undefined, (m) => (pageOf(m) === 3 ? { nonsense: true } : undefined));
  try {
    const budget = new RunBudget(1);
    const out = await buildCarouselNode(env.rt, s, { budget });
    expect(out.branches!['c1']!.reason).toMatch(/left out page 3 of 4/);
    // two tries of page 3, each with its repair, and pages 2 and 4
    expect(out.costs!.map((c) => c.node)).toEqual(Array.from({ length: 6 }, () => 'design_page'));
    expect(budget.entries).toHaveLength(6);
  } finally { await env.cleanup(); }
});
