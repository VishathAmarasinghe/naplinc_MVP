import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { apply, readableOps } from '@vb/ops';
import { contrastRatio, hexToRgb, RUNNING_LINK, type Design, type ElementNode, type Hex, type RestyleArgs } from '@vb/schema';
import { closeSharedMeasurer, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { draw, said, submit, tapPage, turn } from '../../test/team.ts';
import { testLibrary } from '../../test/templates.ts';
import { textsOf } from '../edit/carousel.ts';
import { Draft } from '../edit/draft.ts';
import type { FakeResponse } from '../models/fake.ts';
import { readingCheck } from '../review/reading.ts';
import { styleSheetOf } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';
import { startProject } from '../template/start.ts';
import { handleChatMessage } from './handleMessage.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** A carousel made from a template, without any model: the chat works on it like on the agents' own (plan 5.10, faults 9 and 10). Drawn by the real browser. */

let env: TestEnv;
let rt: Runtime;
let id: string;
let base: Design;
const chat: FakeResponse[] = [];
const slides: FakeResponse[] = [];

beforeAll(async () => {
  env = await testEnv({ route: (m) => {
    if (said(m.slice(0, 1)).includes('You change one finished carousel')) return chat.shift() ?? 'Done.';
    if (said(m).includes('# Reviewing a design')) return { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Fine.' };
    if (said(m).includes('The carousel is finished.')) return slides.shift() ?? submit();
    return undefined;
  } });
  rt = { ...env.rt, templates: testLibrary() };
  id = (await startProject(rt, (await rt.templates!.load('beige-line-art'))!, 'From a template', {})).id;
  base = await rt.store.loadDesign(id);
});
afterAll(async () => { await env?.cleanup(); await closeSharedMeasurer(); });

let n = 0;
async function ask(message: string, calls: FakeResponse[], change?: (d: Design) => Design): Promise<{ design: Design; last: string }> {
  await rt.store.restoreVersion(id, 1);
  if (change) await rt.store.saveVersion(id, change(await rt.store.loadDesign(id)), { author: 'agent' });
  chat.splice(0, chat.length, ...calls);
  env.events.length = 0;
  const seen = env.fake.calls.length;
  await handleChatMessage(rt, { projectId: id, runId: `t${++n}`, message, selection: null }, { emit: (e) => { env.events.push(e); } });
  expect(env.events.filter((e) => e.type === 'error')).toEqual([]);
  return { design: await rt.store.loadDesign(id), last: said(env.fake.calls.slice(seen).filter((m) => said(m.slice(0, 1)).includes('You change one finished carousel')).at(-1)!) };
}
const KEEP: RestyleArgs = { summary: 'x', asked: null, pageId: null, palette: null, everySecond: null, theme: null, colors: null, fonts: null, sizes: null, line: null, corner: null };

test('A9. "change the font and the colours everywhere" works, and the style sheet read from the slides is saved', async () => {
  expect(await styleSheetOf(rt, id, base)).toBeNull();
  const { design, last } = await ask('Poppins for the titles and a green accent', [turn('restyle', { ...KEEP, colors: { bg: null, ink: null, accent: '#2E9E5B', accent2: null }, fonts: { heading: { family: 'Poppins', weight: 700 }, secondary: null, body: null, accent: null } })]);
  expect(last).toContain('Restyled 5 slides');
  expect([design.fonts!.heading!.family, design.tokens.accent]).toEqual(['Poppins', '#2E9E5B']);
  expect(design.pages.map((p) => textsOf(p).map((t) => t.text))).toEqual(base.pages.map((p) => textsOf(p).map((t) => t.text)));
  const sheet = (await styleSheetOf(rt, id, design))!;
  expect(sheet).toMatchObject({ origin: { way: 'template', leader: 'beige-line-art' }, layouts: [{ name: 'middle-step' }, expect.anything(), expect.anything()] });
  expect(sheet.sizes.title).toBeGreaterThan(sheet.sizes.item);
});

test('A9. "draw slide 2 again" works, with the words that are on it', async () => {
  const title = textsOf(base.pages[1]!).find((t) => t.role === 'headline')!.text;
  slides.splice(0, slides.length, draw({ slideId: 'p2', layout: 'middle-step', html: tapPage({ headline: title, footer: '' }).replace(/<p data-name="(Kitchen|Garden|Proof)"[^>]*>[^<]*<\/p>/g, '') }), submit());
  const { design, last } = await ask('Draw slide 2 again', [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'Bolder.', words: null })]);
  expect(last, last.slice(-900)).toContain('Drawn again and saved: slide 2 (p2)');
  expect(design.pages.map((p) => p.id)).toEqual(base.pages.map((p) => p.id));
  expect(textsOf(design.pages[1]!).some((t) => t.text === title)).toBe(true);
  expect(await styleSheetOf(rt, id, design)).not.toBeNull();
});

test('a slide drawn again keeps what runs through all slides, and leaves it out where the user took it away', async () => {
  const title = textsOf(base.pages[1]!).find((t) => t.role === 'headline')!.text;
  const again = () => slides.splice(0, slides.length, draw({ slideId: 'p2', layout: 'middle-step', html: tapPage({ headline: title, footer: '' }).replace(/<p data-name="(Kitchen|Garden|Proof)"[^>]*>[^<]*<\/p>/g, '') }), submit());
  const line = (i: number): ElementNode => ({ id: `n${7000 + i}`, tag: 'div', name: 'Running part', role: 'decoration', link: RUNNING_LINK, style: { position: 'absolute', left: '0px', top: '1170px', width: '1080px', height: '6px', background: '$accent', 'z-index': '-1' } });
  const withLine = (not: number[]) => (d: Design): Design => ({ ...d, nextId: Math.max(d.nextId, 7100), pages: d.pages.map((p, i) => (not.includes(i) ? p : { ...p, root: { ...p.root, children: [line(i), ...p.root.children!] } })) });
  const on = (d: Design) => d.pages.map((p) => p.root.children!.filter((x) => x.link === RUNNING_LINK).length);
  const wish = [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'Bolder.', words: null })];
  again();
  expect(on((await ask('Draw slide 2 again', [...wish], withLine([]))).design)).toEqual(base.pages.map(() => 1));
  again();
  expect(on((await ask('Draw slide 2 again', [...wish], withLine([1]))).design)).toEqual(base.pages.map((_, i) => (i === 1 ? 0 : 1)));
});

test('A10. words that nobody can read on a new background are found in the drawn pixels, and only those that were fine before', async () => {
  await rt.store.restoreVersion(id, 1);
  const draft = new Draft(rt, id, await rt.store.loadDesign(id));
  draft.apply([{ op: 'setBackground', pageId: 'p2', layers: [{ type: 'solid', color: '$bg' }, { type: 'gradient', angle: 180, from: '$ink', to: '$ink' }] }]);
  const faint = await draft.newHardToRead(['p2']);
  expect(faint.length).toBeGreaterThan(0);
  expect(await new Draft(rt, id, draft.design).newHardToRead(['p2'])).toEqual([]);
});

test('"make them readable" keeps the accent: the nearest shade that reads, for a whole text or only for its accent words', async () => {
  const design = sampleDesign((d) => {
    d.pages = [d.pages[0]!];
    d.claims = [];
    d.tokens = { ...d.tokens, bg: '#FFFFFF', ink: '#111111', accent: '#F2B8C6', accent2: '#F2B8C6' };
    d.pages[0]!.background = [{ type: 'solid', color: '$bg' }];
    const p = (node: string, more: Partial<ElementNode>): ElementNode => ({ id: node, tag: 'p', name: node, style: { 'font-size': '48px', color: '$ink', position: 'absolute', left: '100px', top: node === 'n91' ? '200px' : '500px', width: '800px' }, ...more });
    d.pages[0]!.root = { id: 'n90', tag: 'div', name: 'Page', style: { width: '1080px', height: '1350px', position: 'relative' }, children: [
      p('n91', { style: { 'font-size': '48px', color: '$accent', position: 'absolute', left: '100px', top: '200px', width: '800px' }, runs: [{ text: 'All of it in the accent colour' }] }),
      p('n92', { runs: [{ text: 'Only ' }, { text: 'these important words', color: '$accent' }, { text: ' are' }] }),
    ] };
    d.nextId = 100;
  });
  const texts = await readingCheck(rt, env.projectId, design);
  expect(texts.map((t) => t.nodeId).sort()).toEqual(['n91', 'n92']);
  const fixed = apply(design, readableOps(design, texts), { author: 'user' });
  expect(fixed.skipped).toEqual([]);
  const [all, some] = fixed.design.pages[0]!.root.children as [ElementNode, ElementNode];
  expect(some.runs!.map((r) => !!r.color)).toEqual([false, true, false]);
  expect(some.style!.color).toBe('$ink');
  for (const c of [all.style!.color, some.runs![1]!.color] as Hex[]) {
    const { r, g, b } = hexToRgb(c);
    expect(r).toBeGreaterThan(Math.max(g, b)); // still the pink family, not black
    expect(contrastRatio(c, '#FFFFFF')).toBeGreaterThanOrEqual(4.4);
  }
  expect(await readingCheck(rt, env.projectId, fixed.design)).toEqual([]);
});
