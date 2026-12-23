import { expect, test, vi } from 'vitest';
import { RESEARCH_LIMITS, type ResearchLlm, type RunEvent } from '@vb/schema';
import { agentCalls, saveFacts, saveStory, TAP_INPUT, teamEnv, turn, write } from '../../../test/team.ts';
import { startRun } from '../../graph/runs.ts';
import { RunBudget } from '../../models/budget.ts';
import type { SearchImpl, SearchRequest } from '../../models/search.ts';
import { readTrace } from '../../trace/trace.ts';
import { buildTeamGraph } from '../graph.ts';
import { pageKey, researchTool } from './research.ts';
import { readSourceTool } from './sources.ts';
import type { ContentCtx, ContentWork } from './state.ts';

const PAGES: Record<string, string> = {
  'https://water.example/report': `<html><head><title>Household water 2026</title></head><body><article><p>${'An introduction about water at home that is long enough to be read as the text of a page. '.repeat(3)}</p><p>A dripping tap wastes 15 litres a day in an average home.</p><p>A dripping tap makes up 15% of the water an average home uses.</p><p>The survey asked 2,000 homes in spring 2026.</p><p>${'A closing paragraph with nothing about the question that was asked here. '.repeat(3)}</p></article></body></html>`,
  'https://other.example/a': `<html><head><title>Taps</title></head><body><article><p>${'Some other words about pipes and gardens for a page that has enough text to read. '.repeat(3)}</p><p>A dripping tap makes up 25% of the water an average home uses.</p></article></body></html>`,
};
const fetched: string[] = [];
const fetchImpl = (async (url: string) => {
  fetched.push(String(url));
  const body = PAGES[String(url)];
  return new Response(body ?? 'gone', { status: body ? 200 : 404, headers: { 'content-type': 'text/html' } });
}) as unknown as typeof fetch;

type Finding = ResearchLlm['findings'][number];
const found = (over: Partial<Finding> = {}): Finding => ({ claim: 'A dripping tap wastes 15 litres a day', quote: 'A dripping tap wastes 15 litres a day in an average home.', url: 'https://water.example/report?utm_source=openai', role: 'original', ...over });
/** A search that answers each question from `by`, and returns the two pages above. */
const search = (by: Record<string, Finding[] | Error>, seen: SearchRequest[] = []): SearchImpl => async (req) => {
  seen.push(req);
  const answer = Object.entries(by).find(([q]) => req.user.includes(q))?.[1] ?? [];
  if (answer instanceof Error) throw answer;
  return { text: JSON.stringify({ findings: answer, missing: answer.length ? '' : 'Nothing about this.' }), calls: 1, usage: { input: 1000, cachedInput: 0, output: 100 },
    pages: [{ url: 'https://water.example/report?utm_source=openai', title: 'Household water 2026' }, { url: 'https://other.example/a', title: 'Taps' }] };
};
const work = (over: Partial<ContentWork> = {}): ContentWork => ({ sources: [{ id: 's1', kind: 'notes', role: 'unknown', paragraphs: [{ id: 'p1', text: 'My private plan for Acme.' }] }], facts: [], conflicts: [], dropped: [], storyline: null, searched: 0, found: [], judged: {}, questions: 0, pendingQuestion: null, attempt: null, unchecked: [], message: null, ...over }) as ContentWork;

async function env(by: Parameters<typeof search>[0]) {
  fetched.length = 0;
  const seen: SearchRequest[] = [];
  const t = await teamEnv([], { searchImpl: search(by, seen) });
  const ctx = { rt: t.rt, projectId: t.projectId, runId: 'r1', input: TAP_INPUT, mode: 'batch', scenarioAnswer: null, stage: 'words', emit: () => {}, fetch: { fetchImpl } } as unknown as ContentCtx;
  const budget = new RunBudget(1);
  const run = async (questions: string[], w = work()) => {
    const out = await researchTool(ctx).run({ questions: questions.map((question) => ({ question, why: 'x' })) }, w, { budget } as never);
    return { ...out, w: { ...w, ...out.patch } as ContentWork };
  };
  return { t, ctx, budget, seen, run };
}

test('questions are searched at once; proven findings become facts with their page, and only the question leaves the house', async () => {
  const e = await env({ 'How much': [found()], 'How many homes': [found({ claim: 'The survey asked 2,000 homes', quote: 'asked 2,000 homes in spring 2026' })] });
  try {
    const { w, text } = await e.run(['How much water does a dripping tap waste?', 'How many homes were asked?']);
    expect(w.facts.map((f) => [f.id, f.sourceId, f.quote, f.approved])).toEqual([
      ['f1', 's2', 'A dripping tap wastes 15 litres a day in an average home.', true], ['f2', 's2', 'asked 2,000 homes in spring 2026', true],
    ]);
    // One page is one source and is opened once; only the passages around the quotes are kept.
    expect(fetched).toEqual(['https://water.example/report']);
    expect(w.sources[1]!.url).toBe('https://water.example/report');
    expect(w.sources[1]).toMatchObject({ id: 's2', kind: 'web', role: 'original', title: 'Household water 2026' });
    expect(w.sources[1]!.paragraphs.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(w).toMatchObject({ searched: 2, found: expect.arrayContaining(['https://other.example/a']) });
    expect(text).toContain('- f1: A dripping tap wastes 15 litres a day');
    expect(text).toContain('- https://other.example/a (Taps)');
    expect(text).toContain('4 questions left in this run.');
    expect(JSON.stringify(e.seen)).not.toContain('Acme');
    // Two searches at $0.01 and their tokens are paid from the run's budget and stand in its trace.
    const trace = await readTrace(e.t.rt.store, e.t.projectId, 'r1');
    expect(trace.map((x) => x.node)).toEqual(['research', 'research']);
    expect(trace[0]!.usd).toBeCloseTo(0.01 + (1000 * 0.1 + 100 * 0.5) / 1e6, 6);
    expect(e.budget.totalUsd).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 6);
    expect(await e.t.rt.store.readProjectFile(e.t.projectId, 'source/fetched-s2.html')).not.toBeNull();
  } finally { await e.t.cleanup(); }
});

test('a finding is dropped when its page does not say it, cannot be opened, or was never found by the search', async () => {
  const e = await env({ Tap: [found({ claim: 'A tap wastes 99 litres', quote: 'wastes 99 litres' }), found({ url: 'https://evil.example/x?q=secret' })] });
  try {
    const { w, text } = await e.run(['Tap waste?']);
    expect(w.facts).toEqual([]);
    expect(w.sources).toHaveLength(1);
    expect(text).toContain('"A tap wastes 99 litres": the page does not say it');
    expect(text).toContain('its address was not among the pages found');
    expect(fetched.some((u) => u.includes('evil'))).toBe(false);
  } finally { await e.t.cleanup(); }
});

test('two pages that disagree are reported as a conflict, and one of them is not approved', async () => {
  const e = await env({ Tap: [found({ claim: 'A dripping tap is 15% of the water at home', quote: 'makes up 15% of the water' }), found({ claim: 'A dripping tap is 25% of the water at home', quote: 'makes up 25% of the water', url: 'https://other.example/a', role: 'secondary' })] });
  try {
    const { w, text } = await e.run(['Tap waste?']);
    expect(w.facts.map((f) => f.approved)).toEqual([true, false]);
    expect(w.conflicts).toMatchObject([{ factIds: ['f1', 'f2'], preferredFactId: 'f1' }]);
    expect(text).toContain('decide it in `settle` of save_facts');
  } finally { await e.t.cleanup(); }
});

test('questions that ask the same, too many of them, and a used-up run are refused without a search', async () => {
  const e = await env({});
  try {
    expect((await e.run(['How much water does a tap waste?', 'How much water a tap does waste'])).text).toContain('asks the same as another question');
    expect((await e.run(['a?', 'b?', 'c?', 'd?', 'e?'])).text).toContain('5 questions, and you may ask 4 now');
    expect((await e.run(['Pipes?'], work({ searched: RESEARCH_LIMITS.questionsPerRun }))).text).toContain('this run had its 6 questions');
    expect((await e.run(['x'.repeat(201)])).text).toContain('is longer than 200 characters');
    expect(e.seen).toEqual([]);
  } finally { await e.t.cleanup(); }
});

test('one search that fails does not lose the other', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const e = await env({ Tap: [found()], Pipes: Object.assign(new Error('bad request'), { status: 400 }) });
  try {
    const { w, text } = await e.run(['Tap waste?', 'Pipes in old houses?']);
    expect(w.facts).toHaveLength(1);
    expect(text).toContain('No answer: the search did not work.');
  } finally { error.mockRestore(); await e.t.cleanup(); }
});

test('read_source opens a page the research found, and keeps it as a web source', async () => {
  const e = await env({ Tap: [found()] });
  try {
    const { w } = await e.run(['Tap waste?']);
    const out = await readSourceTool(e.ctx).run({ target: 'https://other.example/a' }, w, { budget: e.budget } as never);
    expect(out.patch!.sources!.at(-1)).toMatchObject({ id: 's3', kind: 'web', title: 'Taps' });
  } finally { await e.t.cleanup(); }
});

test('the agent has the tool only when the run may search', async () => {
  const at = async (over: object, searchImpl?: SearchImpl) => {
    const t = await teamEnv([saveFacts(), saveStory(), write()], searchImpl ? { searchImpl } : {});
    try {
      await startRun(t.rt, { projectId: t.projectId, input: { ...TAP_INPUT, ...over }, mode: 'interactive', sink: t.sink });
      return String(agentCalls(t)[0]!.at(-1)!.content);
    } finally { await t.cleanup(); }
  };
  expect(await at({}, search({}))).toContain('You may search the web with `research`, at most 6 questions.');
  expect(await at({ research: 'off' }, search({}))).toContain('There is no web search in this run');
  expect(await at({})).toContain('There is no web search in this run');
});

test('in a run: an idea is researched, the storyline uses what was found, and every cost is in the total', async () => {
  const t = await teamEnv([saveFacts(), turn('research', { questions: [{ question: 'Tap waste?', why: 'the size' }] }), saveStory(), write()], { searchImpl: search({ Tap: [found()] }) });
  try {
    const { runId, status } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', sink: t.sink }, { graph: buildTeamGraph(t.rt, { fetch: { fetchImpl } }) });
    expect(status).toBe('interrupted');
    const card = (t.events.filter((e) => e.type === 'interrupt').at(-1) as Extract<RunEvent, { type: 'interrupt' }>).data as { sources: { id: string; kind: string; url?: string }[] };
    expect(card.sources.find((s) => s.kind === 'web')?.url).toContain('water.example');
    const total = t.events.filter((e): e is Extract<RunEvent, { type: 'cost_update' }> => e.type === 'cost_update').at(-1)!.totalUsd;
    expect(total).toBeCloseTo((await readTrace(t.rt.store, t.projectId, runId)).reduce((a, x) => a + x.usd, 0), 6);
  } finally { await t.cleanup(); }
});

test('pageKey: tracking marks, the fragment, "www." and a last slash do not make another page', () => {
  expect(new Set(['https://www.a.example/x/?utm_source=openai#top', 'https://a.example/x', 'http://a.example/x/'].map(pageKey)).size).toBe(1);
  expect(pageKey('https://a.example/x?id=2')).not.toBe(pageKey('https://a.example/x?id=3'));
  expect(pageKey('not a link')).toBeNull();
});
