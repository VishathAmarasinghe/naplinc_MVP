import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { alternateOf, alternateOps, apply, paletteOps } from '@vb/ops';
import { walkNodes, type Design, type ElementNode, type LlmOp, type Operation, type RestyleArgs } from '@vb/schema';
import { both, claimRoute, designerRoute, directions, draw, FOOTER, LETTER, said, saveFacts, saveStory, submit, TAP_INPUT, tapPage as tapPageOf4, teamEnv, title, turn, words, write, type TeamEnv } from '../../test/team.ts';
import { textsOf } from '../edit/carousel.ts';
import { commitDraft } from '../edit/commit.ts';
import { Draft } from '../edit/draft.ts';
import { altTexts } from '../export/postText.ts';
import { resumeRun, startRun } from '../graph/runs.ts';
import type { FakeResponse } from '../models/fake.ts';
import { styleSheetOf } from '../review/problems.ts';
import { handleChatMessage } from './handleMessage.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/**
 * Typical requests on a finished carousel (docs/carousel-plan.md phase 3, "ten typical edit requests do what was asked and
 * nothing else"): the model's calls are scripted; what code makes of them is tested, on one carousel the agents drew.
 */

/** Slide 2 as in the other tests, in a carousel of five. */
const tapPage = (over: Parameters<typeof tapPageOf4>[0] = {}) => tapPageOf4({ footer: FOOTER.replace('2/4', '2/5'), ...over });

let t: TeamEnv;
let base: Design;
/** The first saved version, to start every request from the same carousel. */
let first: number;
const chat: FakeResponse[] = [];
const slides: FakeResponse[] = [];
const PASS = { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Fine.' };

beforeAll(async () => {
  const story = words();
  const five = [...story.slides.slice(0, 3), { ...story.slides[2]!, id: 'p4', message: 'The garden hides most of the leaks.', title: title('ga', 'Most leaks hide in the garden', { factIds: ['f1'] }) }, { ...story.slides[3]!, id: 'p5' }];
  const page = (words: string) => tapPage({ headline: words }).replace(/<p data-name="(Kitchen|Garden|Proof)"[^>]*>[^<]*<\/p>/g, '');
  const pages: Record<string, string> = { p3: page('We shut the valve for a day'), p4: page('Most leaks hide in the garden') };
  const plans = [{ slideId: 'p2', layout: 'picture under', background: 'A', visual: 'one tap with a pipe to each place' }, { slideId: 'p3', layout: 'text and picture', background: 'A', visual: 'a bucket filling up' }, { slideId: 'p4', layout: 'picture under', background: 'A', visual: 'a wet garden bed' }] as const;
  const looks = directions([0, 1, 2].map((i) => ({ style: { ...directions().directions[i]!.style, slides: [...plans] } })));
  t = await teamEnv([saveFacts(), saveStory({ slides: five }), write(LETTER)], { route: both(claimRoute(), (m) => {
    const all = said(m);
    const system = said(m.slice(0, 1));
    if (system.includes('You change one finished carousel')) return chat.shift() ?? 'Done.';
    if (system.includes('# Reviewing a design')) return PASS;
    if (all.includes('The carousel is finished.')) return slides.shift();
    if (/draw its cover \(p1\)/.test(all) && !/This is p2, version 1/.test(all) && /This is p1, version 1/.test(all)) return draw({ html: tapPage() });
    const at = /Draw (p\d), slide \d of 5/.exec(all.slice(all.lastIndexOf('Draw p')));
    if (at && all.includes('of the look the user picked')) return all.includes('This is ' + at[1] + ', version 1') ? submit() : draw({ slideId: at[1]!, layout: at[1] === 'p5' ? 'closing' : 'picture under', html: pages[at[1]!] ?? tapPage({ headline: 'Find yours before the next holiday' }).replace(/<p data-name="(Kitchen|Garden|Proof)"[^>]*>[^<]*<\/p>/g, '') });
    if (all.includes('Plan three directions') && !all.includes('Now make this one direction')) return turn('plan_directions', looks);
    return designerRoute()(m);
  }) });
  const { runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', sink: t.sink });
  await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'approve', version: 1, edits: [] }, t.sink);
  const { status } = await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, t.sink);
  expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
  base = await t.rt.store.loadDesign(t.projectId);
  first = base.version;
  expect(base.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
});
afterAll(() => t?.cleanup());

let n = 0;
/** One message to the finished carousel, as it was first; returns it afterwards and what the user read. */
async function ask(message: string, calls: FakeResponse[], change?: (d: Design) => void): Promise<{ design: Design; reply: string; last: string }> {
  await t.rt.store.restoreVersion(t.projectId, first);
  if (change) { const d = structuredClone(await t.rt.store.loadDesign(t.projectId)); change(d); await t.rt.store.saveVersion(t.projectId, d, { author: 'user' }); }
  chat.splice(0, chat.length, ...calls);
  t.events.length = 0;
  const seen = t.fake.calls.length;
  await handleChatMessage(t.rt, { projectId: t.projectId, runId: `chat${++n}`, message, selection: null }, t.sink);
  const errors = t.events.filter((e) => e.type === 'error');
  expect(errors).toEqual([]);
  const mine = t.fake.calls.slice(seen).filter((m) => said(m.slice(0, 1)).includes('You change one finished carousel'));
  return { design: await t.rt.store.loadDesign(t.projectId), reply: t.events.flatMap((e) => (e.type === 'message_delta' ? [e.text] : [])).join(''), last: said(mine.at(-1)!) };
}
const edit = (ops: LlmOp[], summary = 'Edit', asked: string | null = null) => turn('apply_edit', { summary, asked, ops });
const page = (d: Design, id: string) => d.pages.find((p) => p.id === id)!;
/** Slides that differ from the first version, by id. */
const changed = (d: Design) => d.pages.filter((p) => JSON.stringify(p) !== JSON.stringify(base.pages.find((x) => x.id === p.id))).map((p) => p.id);
const part = (d: Design, id: string, name: string) => [...walkNodes(page(d, id).root)].find((x) => x.name === name) as ElementNode;
const wordsOf = (d: Design, id: string, name: string) => (part(d, id, name)?.runs ?? []).map((r) => r.text).join('');
const allWords = (d: Design) => d.pages.map((p) => textsOf(p).map((x) => x.text));
const KEEP: RestyleArgs = { summary: 'x', asked: null, pageId: null, palette: null, everySecond: null, theme: null, colors: null, fonts: null, sizes: null, line: null, corner: null };

test('1. "Make slide 2 shorter": only the words of slide 2 change', async () => {
  const proof = part(base, 'p2', 'Proof');
  const { design, last } = await ask('Make slide 2 shorter', [edit([{ op: 'setRuns', id: proof.id, runs: [{ text: '40 litres saved in a day', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }])]);
  expect(changed(design)).toEqual(['p2']);
  expect(wordsOf(design, 'p2', 'Proof')).toBe('40 litres saved in a day');
  for (const piece of ['Style sheet of the carousel:', 'f2: A closed day saved 40 litres', 'Text of the post:']) expect(last).toContain(piece);
});

test('2. "Swap 3 and 4": the order changes, the page numbers follow, nothing else', async () => {
  const { design, last } = await ask('Swap slides 3 and 4', [turn('edit_slides', { summary: 'Slides 3 and 4 swapped', asked: null, changes: [{ op: 'swap', pageId: 'p3', withPageId: 'p4' }] })]);
  expect(design.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p4', 'p3', 'p5']);
  expect(['p2', 'p4', 'p3'].map((id) => wordsOf(design, id, 'Page number'))).toEqual(['2/5', '3/5', '4/5']);
  expect(allWords(design).flat().sort()).toEqual(allWords(base).flat().sort());
  expect(last).toContain('The slides are now: slide 1 p1, slide 2 p2, slide 3 p4');
  // Nothing on a slide moved, so no review is paid for.
  expect(t.events.some((e) => e.type === 'design_review')).toBe(false);
});

test('3. "Delete slide 3": it goes, the numbers follow; the cover, the closing and the smallest carousel are held', async () => {
  const { design } = await ask('Delete slide 3', [turn('edit_slides', { summary: 'Slide 3 deleted', asked: null, changes: [{ op: 'delete', pageId: 'p3' }] })]);
  expect(design.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p4', 'p5']);
  expect(wordsOf(design, 'p4', 'Page number')).toBe('3/4');
  for (const [changes, why] of [
    [[{ op: 'delete', pageId: 'p1' }], 'p1 is the cover'], [[{ op: 'move', pageId: 'p2', afterPageId: 'p5' }], 'no slide comes after the closing'],
    [[{ op: 'delete', pageId: 'p3' }, { op: 'delete', pageId: 'p4' }], 'at least 4 slides'], [[{ op: 'swap', pageId: 'p2', withPageId: 'p9' }], 'there is no slide "p9"'],
  ] as const) {
    const r = await ask('Do it', [turn('edit_slides', { summary: 'x', asked: null, changes })]);
    expect(changed(r.design)).toEqual([]);
    expect(r.last).toContain(why);
  }
});

test('4. "Change the accent colour everywhere": every slide follows, words and places stay; undo brings the old sheet back', async () => {
  const { design } = await ask('Make the accent green everywhere', [turn('restyle', { ...KEEP, colors: { bg: null, ink: null, accent: '#2E9E5B', accent2: null } })]);
  expect(design.tokens.accent).toBe('#2E9E5B');
  expect(design.tokens.bg).toBe(base.tokens.bg);
  expect(allWords(design)).toEqual(allWords(base));
  expect((await styleSheetOf(t.rt, t.projectId, design))!.tokens.accent).toBe('#2E9E5B');
});

test('5. "Bigger titles and rounder corners": the sizes follow by job on all slides; the sheet of that version is kept with it', async () => {
  const { design } = await ask('Smaller titles please', [turn('restyle', { ...KEEP, sizes: { coverTitle: null, title: 80, item: null, body: null, label: null, number: null } })]);
  for (const id of ['p2', 'p3', 'p4']) expect(part(design, id, 'Headline').style!['font-size']).toBe('80px');
  expect(part(design, 'p1', 'Headline').style!['font-size']).toBe('136px');
  expect((await styleSheetOf(t.rt, t.projectId, design))!.sizes.title).toBe(80);
  const before = (await t.rt.store.undo(t.projectId))!.design;
  expect((await styleSheetOf(t.rt, t.projectId, before))!.sizes.title).toBe(96);
});

test('6. "Another title font": what the user set by hand stays, and they hear it', async () => {
  const fonts = { heading: { family: 'Poppins', weight: 700 }, secondary: null, body: null, accent: null };
  const free = await ask('Use Poppins for the titles', [turn('restyle', { ...KEEP, fonts })]);
  expect(free.design.fonts!.heading).toEqual({ family: 'Poppins', weight: 700 });
  expect(changed(free.design)).toEqual([]);
  const held = await ask('Use Poppins for the titles and make them smaller', [turn('restyle', { ...KEEP, fonts, sizes: { coverTitle: null, title: 80, item: null, body: null, label: null, number: null } })], (d) => {
    d.lockedTokens = ['font-heading'];
    part(d, 'p3', 'Headline').locked = ['style.font-size'];
  });
  expect(held.design.fonts!.heading!.family).toBe('Outfit');
  expect(['p2', 'p3', 'p4'].map((id) => part(held.design, id, 'Headline').style!['font-size'])).toEqual(['80px', '96px', '80px']);
  expect(held.last).toContain('chose the heading font by hand');
  expect(held.last).toContain('Edited by hand, so left as they are');
});

test('7. "Colours nobody can read" are refused with the reason, and nothing changes', async () => {
  const { design, last } = await ask('Light grey on white', [turn('restyle', { ...KEEP, colors: { bg: '#FFFFFF', ink: '#EEEEEE', accent: null, accent2: null } })]);
  expect(design.tokens).toEqual(base.tokens);
  expect(last).toContain('Nothing was changed:');
});

test('8. "Put our handle in the footer": changed on one slide, code copies it to the others with their own numbers', async () => {
  const brand = part(base, 'p2', 'Brand');
  const op: LlmOp = { op: 'setRuns', id: brand.id, runs: [{ text: '@naplinc', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] };
  const { design, last } = await ask('Put our handle in the footer instead of the name', [edit([op])]);
  expect(['p2', 'p3', 'p4'].map((id) => wordsOf(design, id, 'Brand'))).toEqual(['@naplinc', '@naplinc', '@naplinc']);
  expect(['p2', 'p3', 'p4'].map((id) => wordsOf(design, id, 'Page number'))).toEqual(['p2', 'p3', 'p4'].map((id) => wordsOf(base, id, 'Page number')));
  expect(changed(design)).toEqual(['p2', 'p3', 'p4']);
  expect(last).toContain('The footer changed on p2');
  expect(changed((await ask('Only on slide 2, put our handle in the footer', [edit([op])])).design)).toEqual(['p2']);
});

test('9. "Add a slide about price": the designer draws it with its own words, the others keep theirs', async () => {
  const wordsOfIt = { job: 'point', message: 'A new valve is cheap.', title: 'A new valve costs less than a dinner', titleFactIds: [], texts: [] };
  const args = { pageId: null, afterPageId: 'p3', wish: 'A slide about what a new valve costs, with one large valve.', words: wordsOfIt };
  const page4 = tapPage({ headline: 'A new valve costs less than a dinner', footer: '' }).replace(/<p data-name="(Kitchen|Garden|Proof)"[^>]*>[^<]*<\/p>/g, '');
  slides.splice(0, slides.length, draw({ slideId: 'p6', layout: 'text and picture', html: page4 }), submit());
  const { design, last } = await ask('Add a slide about the price of a valve: it costs less than a dinner', [turn('draw_slide', args)]);
  expect(last).toContain('Added and saved: slide 4 (p6)');
  expect(design.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p6', 'p4', 'p5']);
  expect(design.pages.map((p) => p.role)).toEqual(['cover', 'content', 'content', 'content', 'content', 'closing']);
  expect(wordsOf(design, 'p6', 'Page number')).toBe('4/6');
  expect(wordsOf(design, 'p4', 'Page number')).toBe('5/6');
  expect(['p1', 'p3', 'p4', 'p5'].map((id) => textsOf(page(design, id)).map((x) => x.text))).toEqual(['p1', 'p3', 'p4', 'p5'].map((id) => textsOf(page(base, id)).map((x) => x.text)));
  const ids = design.pages.flatMap((p) => [...walkNodes(p.root)].map((x) => x.id));
  expect(new Set(ids).size).toBe(ids.length);
  const task = said(t.fake.calls.find((m) => said(m).includes('The user wants one more slide, after p3'))!);
  expect(task).toContain('Draw p6, slide 4 of 6');
  expect(altTexts(design, { p6: 'a valve' })[3]!.text).toContain('A new valve costs less than a dinner. The picture: a valve.');
  // Without words there is nothing to draw.
  const none = await ask('Add a slide about our price', [turn('draw_slide', { ...args, words: null })]);
  expect(none.last).toContain('a new slide needs words');
  expect(changed(none.design)).toEqual([]);
});

test('10. "Another drawing on slide 2": one slide is drawn again with the words the user edited, which stay theirs; the footer stays', async () => {
  const line = 'We saved 40 litres in one day';
  slides.splice(0, slides.length, draw({ slideId: 'p2', html: tapPage({ line, footer: '' }) }), submit());
  const { design, last } = await ask('Draw slide 2 differently', [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'Show the tap from above.', words: null })], (d) => {
    const p = part(d, 'p2', 'Proof');
    p.runs = [{ text: line }];
    p.locked = ['runs'];
  });
  expect(last, last.slice(-600)).toContain('Drawn again and saved: slide 2 (p2)');
  expect(changed(design)).toEqual(['p2']);
  expect(part(design, 'p2', 'Proof').locked).toEqual(['runs']);
  expect(wordsOf(design, 'p2', 'Brand')).toBe(wordsOf(base, 'p2', 'Brand'));
  expect(wordsOf(design, 'p2', 'Page number')).toBe(wordsOf(base, 'p2', 'Page number'));
  // The designer read the user's words as the slide's words.
  expect(said(t.fake.calls.find((m) => said(m).includes('The user wants p2 changed: Show the tap from above.'))!)).toContain(line);
});

test('drawing takes minutes: work of the user on other slides meanwhile stays, and only a change of the same slide wins over the drawing', async () => {
  const during = async (change: (d: Design) => void) => {
    slides.splice(0, slides.length, draw({ slideId: 'p2', html: tapPage({ footer: '' }) }), submit());
    const { emit } = t.sink;
    // The canvas saves while the designer draws.
    let saved: Promise<unknown> | null = null;
    t.sink.emit = (e) => {
      emit(e);
      if (!saved && e.type === 'agent_step' && e.agent === 'design') saved = (async () => { const d = structuredClone(await t.rt.store.loadDesign(t.projectId)); change(d); await t.rt.store.saveVersion(t.projectId, d, { author: 'user', label: 'By hand' }); })();
    };
    try {
      const r = await ask('Draw slide 2 differently', [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'Show the tap from above.', words: null })]);
      await saved;
      return r;
    } finally { t.sink.emit = emit; }
  };
  const kept = await during((d) => { part(d, 'p3', 'Headline').runs = [{ text: 'Typed while it was drawn' }]; byHand(d, [{ op: 'duplicatePage', pageId: 'p3', as: 'p3copy' }]); });
  expect(kept.last, kept.last.slice(-500)).toContain('Drawn again and saved: slide 2 (p2)');
  expect(kept.design.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p3copy', 'p4', 'p5']);
  expect(wordsOf(kept.design, 'p3', 'Headline')).toBe('Typed while it was drawn');
  const ids = kept.design.pages.flatMap((p) => [...walkNodes(p.root)].map((x) => x.id));
  expect(new Set(ids).size).toBe(ids.length);

  const lost = await during((d) => { part(d, 'p2', 'Headline').runs = [{ text: 'Mine' }]; });
  expect(lost.last).toContain('the user changed or removed this slide on the canvas meanwhile');
  expect(wordsOf(lost.design, 'p2', 'Headline')).toBe('Mine');
});

test('a slide that cannot be drawn leaves the carousel as it was', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    slides.splice(0, slides.length, new Error('model exploded'), new Error('model exploded'), new Error('model exploded'));
    await t.rt.store.restoreVersion(t.projectId, first);
    chat.splice(0, chat.length, turn('draw_slide', { pageId: 'p3', afterPageId: null, wish: 'Bolder.', words: null }), 'It did not work.');
    await handleChatMessage(t.rt, { projectId: t.projectId, runId: 'broken', message: 'Bolder slide 3', selection: null }, t.sink);
    expect(changed(await t.rt.store.loadDesign(t.projectId))).toEqual([]);
  } finally { error.mockRestore(); }
});

test('"A shorter post text": the text beside the carousel changes, no slide does', async () => {
  const { design } = await ask('Make the post text shorter', [turn('write_post_text', { text: 'Where is your main tap?' })]);
  expect(changed(design)).toEqual([]);
  expect((await t.rt.store.readSide(t.projectId, 'post'))!.toString('utf8').trim()).toBe('Where is your main tap?');
  // It is a version, so undo takes it back.
  await t.rt.store.undo(t.projectId);
  expect((await t.rt.store.readSide(t.projectId, 'post'))?.toString('utf8').trim()).not.toBe('Where is your main tap?');
});

// ── Next to the user's own work (docs/carousel-frontend-plan.md 5.10, A) ──────────────────────────────────────────

const RUN = { mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null } as const;
const byHand = (d: Design, ops: Operation[]) => { const r = apply(d, ops, { author: 'user' }); expect(r.skipped).toEqual([]); Object.assign(d, r.design); };
const PALETTE = { bg: '#0F2A24', ink: '#EAF5EF', accent: '#E9C46A', accent2: '#7FC8A9' } as const;
const star = (id: string, more: Partial<ElementNode> = {}): ElementNode => ({
  id, tag: 'svg', name: 'Star', role: 'decoration', attrs: { viewBox: '0 0 100 100' }, style: { position: 'absolute', left: '900px', top: '80px', width: '100px', height: '100px' },
  children: [{ id: `${id}a`, tag: 'path', attrs: { d: 'M10 10H90V90Z', fill: '$accent' } }], ...more,
});

test('A1. after a click on a palette, "make it warmer" changes the colours; the same call without the words of the wish does not', async () => {
  const colors = { bg: '#FFF4E6', ink: '#2B1A10', accent: '#C2410C', accent2: null };
  const click = (d: Design) => byHand(d, paletteOps(d, 'dark-7', PALETTE, 'all'));
  const { design, last } = await ask('Make it warmer', [turn('restyle', { ...KEEP, asked: 'Make it warmer', colors })], click);
  expect([design.tokens.bg, design.tokens.accent]).toEqual(['#FFF4E6', '#C2410C']);
  expect(design.lockedTokens).toContain('bg');
  expect(last).toContain('Replaced although the user had edited it by hand');
  const side = await ask('Make slide 4 calmer', [turn('restyle', { ...KEEP, asked: 'make it warmer', colors })], click);
  expect(side.design.tokens.bg).toBe(PALETTE.bg);
  expect(side.last).toContain('is not in the user\'s message');
});

test('A2. a wish changes words and slides the user edited by hand; what is locked as a whole always stays', async () => {
  const proof = part(base, 'p2', 'Proof');
  const shorter: LlmOp = { op: 'setRuns', id: proof.id, runs: [{ text: '40 litres a day', ...RUN }] };
  const typed = (d: Design) => byHand(d, [{ op: 'setRuns', id: proof.id, runs: [{ text: 'We saved 40 litres in one day', highlight: { color: '$accent', radius: 20, spread: 20 } }] }]);
  const wish = await ask('Make the proof on slide 2 shorter', [edit([shorter], 'Shorter', 'Make the proof on slide 2 shorter')], typed);
  expect(wordsOf(wish.design, 'p2', 'Proof')).toBe('40 litres a day');
  expect(part(wish.design, 'p2', 'Proof').locked).toContain('runs');
  expect(wordsOf((await ask('Make slide 2 calmer', [edit([shorter])], typed)).design, 'p2', 'Proof')).toBe('We saved 40 litres in one day');
  const pinned = await ask('Make the proof on slide 2 shorter', [edit([shorter], 'Shorter', 'Make the proof on slide 2 shorter')], (d) => { part(d, 'p2', 'Proof').pinned = true; });
  expect(wordsOf(pinned.design, 'p2', 'Proof')).toBe(wordsOf(base, 'p2', 'Proof'));

  const gone = (asked: string | null) => turn('edit_slides', { summary: 'Slide 2 deleted', asked, changes: [{ op: 'delete', pageId: 'p2' }] });
  expect((await ask('Delete slide 2', [gone('Delete slide 2')], typed)).design.pages.map((p) => p.id)).toEqual(['p1', 'p3', 'p4', 'p5']);
  const kept = await ask('Tidy up', [gone(null)], typed);
  expect(kept.design.pages).toHaveLength(5);
  expect(kept.last).toContain('quote those words in "asked"');
});

test('A3. new words keep the colour, line and highlight of the words that stay, and the agent can write them itself', async () => {
  const proof = part(base, 'p2', 'Proof');
  const highlight = { color: '$accent', radius: 20, spread: 20 } as const;
  const styled = (d: Design) => { part(d, 'p2', 'Proof').runs = [{ text: 'We saved ' }, { text: '40 litres', highlight, underline: true }, { text: ' in one day' }]; };
  const { design } = await ask('Shorter', [edit([{ op: 'setRuns', id: proof.id, runs: [{ text: 'Saved: 40 litres', ...RUN }] }])], styled);
  expect(part(design, 'p2', 'Proof').runs).toEqual([{ text: 'Saved: ' }, { text: '40 litres', highlight, underline: true }]);
  const own = await ask('Underline "one day" in green and take the highlight away', [edit([{ op: 'setRuns', id: proof.id, runs: [{ text: 'We saved 40 litres in ', ...RUN, underline: false, highlight: { color: 'none', radius: 0, spread: 0 } }, { text: 'one day', ...RUN, underline: true, color: '#2E9E5B' }] }])], styled);
  expect(part(own.design, 'p2', 'Proof').runs).toEqual([{ text: 'We saved 40 litres in ', underline: false }, { text: 'one day', underline: true, color: '#2E9E5B' }]);
});

test('A4. a part that is the same on several slides changes on all of them, unless the user means this one only', async () => {
  const three = (d: Design) => byHand(d, ['p2', 'p3', 'p4'].map((id): Operation => ({ op: 'insert', parentId: page(d, id).root.id, node: star(`s${id}`, { link: 'star' }) })));
  const move: LlmOp = { op: 'set', id: 'sp3', path: 'style.left', valueJson: '"500px"' };
  const lefts = (d: Design) => ['p2', 'p3', 'p4'].map((id) => part(d, id, 'Star').style!.left);
  const all = await ask('Move the star to the middle', [edit([move])], three);
  expect(lefts(all.design)).toEqual(['500px', '500px', '500px']);
  expect(all.last).toContain('The same part is on p2, p3, p4: changed on all of them.');
  expect(lefts((await ask('Move the star only on slide 3', [edit([move])], three)).design)).toEqual(['900px', '500px', '900px']);
});

test('A5. the agent reads backgrounds, links, locks and slides with colours of their own', async () => {
  const { last } = await ask('What is on slide 2?', ['A tap.'], (d) => {
    byHand(d, [{ op: 'setBackground', pageId: 'p2', layers: [{ type: 'solid', color: '$bg' }, { type: 'dots', color: '$ink', gap: 40, opacity: 0.2 }] }, ...alternateOps(d, 'accent').slice(1)]);
    byHand(d, ['p2', 'p3'].map((id): Operation => ({ op: 'insert', parentId: page(d, id).root.id, node: star(`s${id}`, { link: 'star', pinned: true }) })));
  });
  for (const piece of ['background: solid $bg + dots $ink, 40px apart, 0.2', 'colours of its own (every second slide: accent)', 'chosen by hand: background, colours', '"Star" svg (locked as a whole by the user) (the same part on 2 slides) (put here by the user)']) expect(last).toContain(piece);
});

test('A6. a background picked by hand is not replaced by a side effect', () => {
  const d = structuredClone(base);
  const layers = [{ type: 'solid' as const, color: '#FFEECC' as const }];
  byHand(d, [{ op: 'setBackground', pageId: 'p2', layers }]);
  const op: Operation = { op: 'setBackground', pageId: 'p2', layers: [{ type: 'solid', color: '$accent' }] };
  expect(apply(d, [op], { author: 'agent' }).skipped[0]).toMatchObject({ reason: 'locked', message: 'the background of p2 was chosen by hand' });
  expect(apply(d, [op], { author: 'agent', asked: () => true }).opened).toHaveLength(1);
});

test('A7. every second slide follows new colours; a ready palette, one slide, and every second slide can be asked for', async () => {
  const colors = { bg: null, ink: null, accent: '#2E9E5B', accent2: null };
  const { design } = await ask('A green accent', [turn('restyle', { ...KEEP, colors })], (d) => byHand(d, alternateOps(d, 'accent')));
  expect(design.pages.map((p) => alternateOf(design, p))).toEqual([null, 'accent', null, 'accent', null]);
  expect(page(design, 'p2').tokens!.bg).toBe('#2E9E5B');
  const ready = await ask('Use palette dark-7', [turn('restyle', { ...KEEP, palette: 'dark-7' })]);
  expect(ready.design.tokens).toMatchObject(PALETTE);
  const one = await ask('Only slide 3 in dark', [turn('restyle', { ...KEEP, palette: 'dark-7', pageId: 'p3' })]);
  expect([one.design.tokens.bg, page(one.design, 'p3').tokens!.bg]).toEqual([base.tokens.bg, PALETTE.bg]);
  const second = await ask('Every second slide lighter', [turn('restyle', { ...KEEP, everySecond: 'tint' })]);
  expect(second.design.pages.map((p) => alternateOf(second.design, p))).toEqual([null, 'tint', null, 'tint', null]);
  expect((await ask('Palette nope', [turn('restyle', { ...KEEP, palette: 'nope' })])).last).toContain('There is no palette "nope"');
});

test('A8. a slide that is drawn again keeps what the user put on it, its colours and its background', async () => {
  slides.splice(0, slides.length, draw({ slideId: 'p2', html: tapPage({ footer: '' }) }), submit());
  const layers = [{ type: 'solid' as const, color: '#FFEECC' as const }];
  const { design, last } = await ask('Draw slide 2 differently', [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'Show the tap from above.', words: null })], (d) => {
    byHand(d, [{ op: 'insert', parentId: page(d, 'p2').root.id, afterId: null, node: star('mine') }, { op: 'setBackground', pageId: 'p2', layers }]);
    byHand(d, paletteOps(d, 'x', { ...PALETTE, bg: '#FFEECC', ink: '#111111' }, { pageId: 'p2' }));
  });
  expect(last).toContain('Kept from the user: Star.');
  const p2 = page(design, 'p2');
  expect(p2.root.children![0]!.id).toBe('mine');
  expect(p2.background).toEqual(layers);
  expect([p2.tokens!.bg, p2.locked]).toEqual(['#FFEECC', ['background', 'tokens']]);
  const tasks = t.fake.calls.map((m) => said(m)).filter((m) => m.includes('The user wants p2 changed: Show the tap from above.'));
  expect(tasks.join('\n')).toMatch(/do not draw them and leave their places calm: \\?"Star\\?" \(left 900px, top 80px, width 100px, height 100px\)/);
  // Inside the drawing a part that is locked as a whole cannot be kept: nothing is drawn.
  const stuck = await ask('Draw slide 2 differently', [turn('draw_slide', { pageId: 'p2', afterPageId: null, wish: 'x', words: null })], (d) => { part(d, 'p2', 'Brand').pinned = true; });
  expect(stuck.last).toContain('the user locked Brand as a whole');
});

test('A11. the style sheet follows a background the agent changes', async () => {
  const project = t.projectId;
  await t.rt.store.restoreVersion(project, first);
  const now = await t.rt.store.loadDesign(project);
  const draft = new Draft(t.rt, project, now);
  draft.apply(now.pages.map((p): Operation => ({ op: 'setBackground', pageId: p.id, layers: [{ type: 'solid', color: '$panel' }] })));
  await commitDraft(t.rt, draft, { label: 'Grounds' });
  expect((await styleSheetOf(t.rt, project, await t.rt.store.loadDesign(project)))!.backgrounds.some((b) => JSON.stringify(b.layers) === '[{"type":"solid","color":"$panel"}]')).toBe(true);
});
