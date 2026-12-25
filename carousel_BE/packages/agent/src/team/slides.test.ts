import { expect, test, vi } from 'vitest';
import { COST_CAP_USD, TEAM_LIMITS, walkNodes, type Design, type Node, type RunEvent, type Storyline } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import {
  agentCalls, callsIn, cover, directions, draw, edit, FOOTER, LETTER, pageOf, plainPage, plan, REVIEW, see, stageOf, style, title, said, saveStory, saveTexts, saveFacts, scriptRoute, submit, TAP_INPUT, tapPage, tapSlide, teamEnv, text, turn, words, write, type TeamEnv,
} from '../../test/team.ts';
import { forgetBudget } from '../graph/steps.ts';
import type { FakeRoute } from '../models/fake.ts';
import { activeRun, cancelRun, continueRun, readRunRecord, recoverRuns, ResumeError, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { CONCEPT_FILE } from '../review/problems.ts';
import { readTrace } from '../trace/trace.ts';
import { claimsOf } from './design/gate.ts';
import { teamGraph } from './graph.ts';
import { pageWords } from './storyline.ts';
import type { TeamState } from './state.ts';

vi.setConfig({ testTimeout: 30_000 });

/** After the pick (docs/carousel-plan.md 3.2): the other slides at the same time, a failed one again, the final review. */

const WORDS = [saveFacts(), saveStory(), write(LETTER)];
const start = (t: TeamEnv, mode: 'batch' | 'interactive' = 'batch') => startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode, sink: t.sink });
const stateOf = async (t: TeamEnv, runId: string) => (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
const json = async <T>(t: TeamEnv, file: string) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, file))!.toString('utf8')) as T;
const kinds = (events: RunEvent[]) => events.filter((e) => e.type === 'interrupt').map((e) => (e as Extract<RunEvent, { type: 'interrupt' }>).kind);
const approve: ResumeValue = { kind: 'approve_copy', action: 'approve', version: 1, edits: [] };
const pick = (conceptId: string): ResumeValue => ({ kind: 'pick_concept', action: 'pick', conceptId });
/** What the agent read last before this call, its text parts only. */
const lastOf = (call: Parameters<typeof said>[0]) => {
  const c = call.at(-1)!.content;
  return typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? (p as { text: string }).text : '')).join('\n');
};
const lastCard = (events: RunEvent[]) => events.filter((e) => e.type === 'interrupt').at(-1);

const message = (m: string, attachParts: string[] = []) => turn('message_content', { slideId: 'p2', message: m, attachParts });
const ASK = 'The page reads well, but the proof line runs over two lines at 72px and pushes the places together. I tried a smaller size and it looked weak. Could the proof be shorter, about six words, with the same meaning?';
const ANSWER = 'Yes: a shorter proof keeps the meaning and the fact behind it. I saved it as the new t1, so the litres stay exact. Keep the tap first, as before; the proof can stay small.';
const shorterProof = (line: string) => saveTexts([text('t1', line, { factIds: ['f2'] }), ...tapSlide().texts.slice(1)]);

test('the other slides are drawn at the same time from the sheet and the first two, never more than three at once', async () => {
  const TITLES = ['Check the cellar first', 'Turn it once by hand', 'Hang a red label on it', 'Grease the thread in spring', 'Show it to your children'];
  const MESSAGES = ['Most valves hide below the stairs.', 'A stuck valve is no help in a flood.', 'Guests must find it in the dark.', 'Lime grows on brass over the winter.', 'Whoever is home must know the way.'];
  const more = Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, job: 'point' as const, message: MESSAGES[i]!, note: '', title: title(`xt${i}`, TITLES[i]!), texts: [], groups: [], showable: [{ what: 'The valve, drawn large', labelIds: [], factIds: ['f1'], note: '' }] }));
  const base = words();
  const slides = [...base.slides.slice(0, 3), ...more, base.slides[3]!];
  const planned = style({ slides: slides.slice(1, -1).map((x, i) => ({ slideId: x.id, layout: i % 2 ? 'text and picture' : 'picture under', background: 'A', visual: `a drawing for ${x.id}` })) });
  const plans = plan(directions().directions.map((d) => ({ style: { ...d.style, slides: planned.slides } })));
  let busy = 0, most = 0;
  const pageFor = (id: string) => (id.startsWith('x') ? plainPage(id, { headline: more.find((x) => x.id === id)!.title.text }) : pageOf(id));
  const route: FakeRoute = (m) => {
    const at = stageOf(m);
    if (!said(m.slice(0, 1)).includes('Senior Art Director')) return undefined;
    if (at.stage === 'directions') return plans;
    const footer = (html: string) => html.replace('2/4', '2/9');
    if (at.stage === 'draft' && !said(m).includes('This is p2,') && said(m).includes('This is p1,')) return draw({ html: footer(tapPage()) });
    if (at.stage === 'slide' && !said(m).includes(`This is ${at.slide},`)) return draw({ slideId: at.slide!, layout: at.slide === 'p4' ? 'closing' : 'picture under', html: pageFor(at.slide!) });
    return undefined;
  };
  const t = await teamEnv([saveFacts(), saveStory({ slides }), write(LETTER)], { scripts: route });
  const step = t.rt.models.step.bind(t.rt.models);
  t.rt.models.step = async (ctx, args) => {
    const slide = JSON.stringify(args.messages).includes('of the look the user picked');
    if (slide) most = Math.max(most, ++busy);
    try { if (slide) await new Promise((r) => setTimeout(r, 15)); return await step(ctx, args); } finally { if (slide) busy--; }
  };
  try {
    const { runId, status } = await start(t);
    expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
    expect(most).toBe(TEAM_LIMITS.slidesAtOnce);
    const s = await stateOf(t, runId);
    expect(Object.keys(s.slides)).toHaveLength(7);
    const design = await t.rt.store.loadDesign(t.projectId);
    expect(design.pages.map((p) => p.role)).toEqual(['cover', ...Array.from({ length: 7 }, () => 'content'), 'closing']);
    const numbers = design.pages.map((p) => [...walkNodes(p.root)].filter((n) => n.name === 'Page number').map((n) => (n as unknown as { runs: { text: string }[] }).runs[0]!.text)[0]);
    expect(numbers).toEqual([undefined, '2/9', '3/9', '4/9', '5/9', '6/9', '7/9', '8/9', undefined]);
    // What one of them starts from: its plan, the storyline, the HTML and the pictures of the first two slides, a fresh conversation.
    const first = callsIn(t, 'slide', 'x0')[0]!;
    expect(first.map((m) => m.getType())).toEqual(['system', 'human']);
    for (const part of [TAP_INPUT.text!, LETTER, 'What the user asked for about the design holds for your slide too', 'Draw x0, slide 4 of 9', 'the layout "picture under" on background A, showing a drawing for x0', 'Show it to your children', '```html\n<div data-name="Page"', 'do not draw one, and end your content above y 1206']) expect(lastOf(first)).toContain(part);
    expect(JSON.stringify(first.at(-1)!.content).match(/"type":"image_url"/g)).toHaveLength(2);
  } finally { await t.cleanup(); }
});

test('a slide that leaves nothing is tried again alone; one that fails every time gets its words set plainly, the user hears it, and the final review draws it', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const boom = () => new Error('model exploded');
  const scripts = scriptRoute({
    'slide:p3': [boom(), draw({ slideId: 'p3' }), submit(), submit()],
    'slide:p4': [boom(), boom()],
    'polish:c1': [draw({ slideId: 'p4', review: REVIEW }), see(), submit()],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const s = await stateOf(t, runId);
    expect(s.slides['c1/p3']).toMatchObject({ tries: 2, current: 1, failure: '' });
    expect(s.slides['c1/p4']).toMatchObject({ tries: 2, current: null, failure: 'the draft broke off: model exploded' });
    expect(said(callsIn(t, 'slide', 'p3')[1]!)).toContain('An earlier try left no slide (the draft broke off: model exploded)');
    const told = t.events.filter((e) => e.type === 'error').map((e) => (e as Extract<RunEvent, { type: 'error' }>).error.message);
    expect(told).toContain('Slide 4 could not be designed (the draft broke off: model exploded). Its words are set plainly in the style of the carousel.');
    const review = callsIn(t, 'polish', 'c1');
    expect(lastOf(review[0]!)).toContain('p4 could not be designed: code set the words plainly. Draw it anew first.');
    expect(said(review[2]!.slice(-2))).toContain('- p4: version 2, closing, background A');
    // Drawn since: no slide of the saved carousel is a plain one.
    expect(s.drafts.c1).toMatchObject({ plain: [], used: { p1: 1, p2: 1, p3: 1, p4: 2 } });
    expect((await t.rt.store.loadDesign(t.projectId)).pages).toHaveLength(4);
    expect((await readRunMetrics(t.rt.store, t.projectId, runId))!.status).toBe('done');
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('while slides are drawn at the same time the words and the shared footer are fixed; the final review sees all slides again after a change', async () => {
  const move = (id: string) => edit([{ op: 'set', id, path: 'style.opacity', valueJson: '0.9' }], REVIEW, 'p3');
  const scripts = scriptRoute({
    'slide:p3': [draw({ slideId: 'p3' }), turn('message_content', { slideId: 'p3', message: ASK, attachParts: [] }), move('n20006'), submit(), submit()],
    'polish:c1': [edit([{ op: 'setRuns', id: 'n10010', runs: [{ text: '@naplinc', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }]), submit(), submit()],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const slide = callsIn(t, 'slide', 'p3').map((m) => said(m.slice(-2)));
    expect(slide[1]).toContain('n20006 [label] "Brand"');
    expect(slide[2]).toContain('Not sent: while the slides are drawn at the same time the words stay as they are.');
    expect(slide[3]).toContain('the footer is the one of the first content slide, copied by code; change it there');
    const review = callsIn(t, 'polish', 'c1').map((m) => said(m.slice(-2)));
    expect(review[2]).toContain('Not yet: slides changed since you last saw them all together.');
    expect(review[2]).toContain('image_url');
    // The footer changed on its slide: every slide that shares it has the new one.
    const s = await stateOf(t, runId);
    const design = s.branches.c1!.design!;
    expect(design.pages.map((p) => JSON.stringify(p).includes('"text":"@naplinc"'))).toEqual([false, true, true, false]);
    expect(await t.rt.store.readProjectFile(t.projectId, 'concepts/c1/all-slides.png')).toBeTruthy();
  } finally { await t.cleanup(); }
});

test('a server stop while the other slides are drawn: finished ones stay, the rest goes on, nothing is paid twice', async () => {
  const mark = plainPage('p4', { body: '<svg data-role="decoration" data-name="Ripple" viewBox="0 0 10 10" style="position:absolute;left:0;top:0;width:10px;height:10px"><circle cx="5" cy="5" r="4.25" fill="var(--accent)"/></svg>' });
  const scripts = scriptRoute({ 'slide:p4': [draw({ slideId: 'p4', html: mark }), submit(), submit()] });
  const m = fakeMeasurer();
  let stop: (() => Promise<void>) | null = null;
  const measurer = { ...m, screenshot: async (html: string, opts?: { hideText?: boolean; onlyText?: boolean }) => { if (stop && html.includes('4.25')) { const s = stop; stop = null; await new Promise((r) => setTimeout(r, 400)); await s(); } return m.screenshot(html, opts); } };
  const t = await teamEnv(WORDS, { scripts, measurer });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    stop = async () => { const r = (await activeRun(t.rt.store, t.projectId))!; await cancelRun(t.rt, r.runId); };
    const { runId, status } = await start(t);
    expect(status).toBe('cancelled');
    await new Promise((r) => setTimeout(r, 300));
    const before = Object.fromEntries(['p3', 'p4'].map((id) => [id, callsIn(t, 'slide', id).length]));
    const record = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    await t.rt.store.writeProjectFile(t.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'running' }));
    forgetBudget(runId);
    const again = await teamEnv([], { workspace: t.root, scripts });
    try {
      await recoverRuns(again.rt);
      expect((await continueRun(again.rt, runId, again.sink)).status).toBe('done');
      expect(callsIn(again, 'draft', 'c1')).toHaveLength(0);
      // Each slide made exactly the calls it makes without a stop: one drawing, a refused submit, a submit.
      expect(['p3', 'p4'].map((id) => before[id]! + callsIn(again, 'slide', id).length)).toEqual([3, 3]);
      const s = await stateOf(again, runId);
      expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: 1, p3: 1, p4: 1 }, plain: [] });
      const trace = await readTrace(again.rt.store, t.projectId, runId);
      expect((await readRunMetrics(again.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(trace.reduce((x, y) => x + y.usd, 0), 9);
    } finally { await again.cleanup(); }
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('no credits left while the slides are drawn: the run stops and says so, no slide is set plainly, and with credits it goes on (paid run C2, 2026-12-24)', async () => {
  const empty = () => Object.assign(new Error('429 You have no credits remaining. Add credits to continue using the API'), { status: 429 });
  const t = await teamEnv(WORDS, { scripts: scriptRoute({ 'slide:p3': [empty()], 'slide:p4': [empty()] }) });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('stopped');
    expect(t.events.filter((e) => e.type === 'error').at(-1)).toMatchObject({ error: { message: expect.stringContaining('no credits left'), retryable: true } });
    expect((await readRunRecord(t.rt.store, t.projectId, runId))!.status).toBe('stopped');
    const again = await teamEnv([], { workspace: t.root, scripts: scriptRoute({}) });
    try {
      expect((await continueRun(again.rt, runId, again.sink)).status).toBe('done');
      expect(callsIn(again, 'draft', 'c1')).toHaveLength(0);
      expect((await stateOf(again, runId)).drafts.c1).toMatchObject({ plain: [], polish: { submitted: true } });
    } finally { await again.cleanup(); }
  } finally { await t.cleanup(); }
});

test('a server stop in the final review: it goes on where it was, and no slide is drawn or paid again', async () => {
  const scripts = scriptRoute({ 'polish:c1': [see(), draw({ slideId: 'p3', review: REVIEW }), submit(), submit()] });
  const t = await teamEnv(WORDS, { scripts });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const step = t.rt.models.step.bind(t.rt.models);
  let reviews = 0;
  t.rt.models.step = async (ctx, args) => {
    const out = await step(ctx, args);
    // Stopped after the answer to its second question was paid.
    if (JSON.stringify(args.messages).includes('Final review of direction') && ++reviews === 2) await cancelRun(t.rt, (await activeRun(t.rt.store, t.projectId))!.runId);
    return out;
  };
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('cancelled');
    await new Promise((r) => setTimeout(r, 300));
    const record = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    await t.rt.store.writeProjectFile(t.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'running' }));
    forgetBudget(runId);
    const again = await teamEnv([], { workspace: t.root, scripts });
    try {
      await recoverRuns(again.rt);
      expect((await continueRun(again.rt, runId, again.sink)).status).toBe('done');
      expect([...callsIn(again, 'draft', 'c1'), ...callsIn(again, 'slide', 'p3'), ...callsIn(again, 'slide', 'p4')]).toEqual([]);
      const s = await stateOf(again, runId);
      expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: 1, p3: 2, p4: 1 }, polish: { submitted: true } });
      expect((await again.rt.store.loadDesign(t.projectId)).pages).toHaveLength(4);
      const trace = await readTrace(again.rt.store, t.projectId, runId);
      expect((await readRunMetrics(again.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(trace.reduce((x, y) => x + y.usd, 0), 9);
    } finally { await again.cleanup(); }
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('what the designer of a single slide leaves for the final review reaches it (paid run C2: the note was lost)', async () => {
  const NOTE = 'The bucket fills well and the title leads. The closing says nearly the same as this slide, and the words are fixed now, so the final review should ask which one stays.';
  const t = await teamEnv(WORDS, { scripts: scriptRoute({ 'slide:p3': [draw({ slideId: 'p3' }), submit(), submit(NOTE)] }) });
  try {
    await start(t);
    const task = lastOf(callsIn(t, 'polish', 'c1')[0]!);
    expect(task).toContain('What the designers of the single slides left for you');
    expect(task).toContain(`- p3: ${NOTE}`);
  } finally { await t.cleanup(); }
});

test('a step slide shows its number, counted by code; a plain slide has it by itself', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const boom = () => new Error('model exploded');
  const slides = words().slides.map((x) => (['p2', 'p3'].includes(x.id) ? { ...x, job: 'step' as const } : x));
  const number = (n: number) => `<p data-name="Step number" data-role="label" style="position:absolute;left:64px;top:290px;width:300px;font-size:32px;line-height:1.2;color:var(--ink)">Step ${n}</p>`;
  const scripts = scriptRoute({
    'draft:c1': [draw({ slideId: 'p1' }), draw(), draw({ html: tapPage({ body: number(1) }), review: REVIEW }), submit(), submit()],
    'slide:p3': [boom(), boom()],
  });
  const t = await teamEnv([saveFacts(), saveStory({ slides }), write(LETTER)], { scripts });
  try {
    const { runId } = await start(t);
    const draft = callsIn(t, 'draft', 'c1').map((m) => said(m.slice(-2)));
    expect(draft[0]).toContain('It is step 1 of 2: show "Step 1" once, as a small label of its own above the title');
    expect(draft[2]).toContain('The slide does not show that it is step 1 of 2');
    expect(draft[3]).not.toContain('does not show that it is step');
    const s = await stateOf(t, runId);
    expect(s.drafts.c1!.plain).toEqual(['p3']);
    expect(JSON.stringify(s.branches.c1!.design!.pages[2])).toContain('"text":"Step 2"');
  } finally { error.mockRestore(); await t.cleanup(); }
});
