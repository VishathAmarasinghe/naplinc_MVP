import type { BaseMessage } from '@langchain/core/messages';
import { InMemorySpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base';
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import type { FactsLlm } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { briefLlm, conceptsLlm, designLlm } from '../../test/graphState.ts';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { draw, LETTER, plan, saveCopy, saveFacts, scriptRoute, submit, TAP_INPUT, teamEnv, turn, write } from '../../test/team.ts';
import { handleChatMessage } from '../chat/handleMessage.ts';
import { forgetBudget } from '../graph/graph.ts';
import { readRunRecord, resumeRun, startRun } from '../graph/runs.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { FakeToolTurn } from '../models/fake.ts';
import { checkLangfuse, observe, startLangfuse, stopLangfuse } from './langfuse.ts';

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopLangfuse);
afterAll(closeSharedMeasurer);

const KEYS = { LANGFUSE_PUBLIC_KEY: 'pk-lf-test', LANGFUSE_SECRET_KEY: 'sk-lf-test' };

/** Spans are copied as they end: stopping the provider clears the exporter. */
class Kept extends InMemorySpanExporter {
  readonly kept: ReadableSpan[] = [];
  override export(...[spans, done]: Parameters<InMemorySpanExporter['export']>): void { this.kept.push(...spans); super.export(spans, done); }
}
async function traced(fn: () => Promise<void>) {
  const exporter = new Kept();
  expect(startLangfuse(KEYS, { exporter })).toMatchObject({ on: true });
  try { await fn(); } finally { await stopLangfuse(); }
  const spans = exporter.kept;
  const byId = new Map(spans.map((s) => [s.spanContext().spanId, s]));
  const parentOf = (s: ReadableSpan) => byId.get(s.parentSpanContext?.spanId ?? '')?.name ?? null;
  const attr = (s: ReadableSpan, key: string) => s.attributes[`langfuse.observation.${key}`] as string;
  return { spans, named: (n: string) => spans.filter((s) => s.name === n), parentOf, attr, json: (s: ReadableSpan, key: string) => JSON.parse(attr(s, key)) };
}

describe('startLangfuse', () => {
  test('stays off without both keys, and says why', () => {
    expect(startLangfuse({})).toMatchObject({ on: false });
    expect(startLangfuse({ LANGFUSE_PUBLIC_KEY: 'pk' })).toEqual({ on: false, reason: 'LANGFUSE_SECRET_KEY is missing' });
    expect(startLangfuse({ ...KEYS, LANGFUSE_TRACING_ENABLED: 'false' })).toMatchObject({ on: false });
  });

  test('while off, attributes are never built', async () => {
    const attrs = vi.fn(() => ({}));
    expect(await observe('x', 'span', attrs, async (o) => { o.update(attrs); return 7; })).toBe(7);
    expect(attrs).not.toHaveBeenCalled();
  });

  test('attributes that cannot be built do not fail the work; an error of the work is thrown on and recorded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await traced(async () => {
      expect(await observe('fine', 'span', () => { throw new Error('bad attrs'); }, async () => 1)).toBe(1);
      await expect(observe('broken', 'span', () => ({}), async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    expect(t.attr(t.named('broken')[0]!, 'level')).toBe('ERROR');
    expect(t.attr(t.named('broken')[0]!, 'status_message')).toBe('boom');
  });

  test('checkLangfuse names refused keys and an unreachable server', async () => {
    const answer = (status: number) => (async () => new Response('{}', { status })) as unknown as typeof fetch;
    expect(await checkLangfuse(KEYS, answer(200))).toBeNull();
    expect(await checkLangfuse(KEYS, answer(401))).toMatch(/refused the keys/);
    expect(await checkLangfuse(KEYS, (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch)).toMatch(/could not reach/);
  });
});

const factsLlm: FactsLlm = {
  facts: [{ claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1' }],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }],
};
const said = (m: BaseMessage[]) => m.map((x) => String(x.content)).join('\n');
const pass = { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Clean.' };
const claims = { texts: Array.from({ length: 30 }, (_, i) => ({ partId: `n${i + 1}`, verdict: 'framing', reason: 'states no fact', suggestion: null })), missingItems: [], mustIncludeMissing: [] };

test('a generation run: one trace per part of the run, steps nested, parallel concepts kept apart', async () => {
  const env = await testEnv({
    responses: [briefLlm(), factsLlm, conceptsLlm()], measurer: fakeMeasurer(),
    route: (m) => (said(m).includes('## This task: look at your page and make it better') ? { critique: ['Fine.'], verdict: 'keep', pages: [], usedFactIds: [] }
      : said(m).includes('Mode: generation') ? pass : said(m).includes('You check the words of one social post design') ? claims
        : /Design this single post/.test(said(m)) ? designLlm() : undefined),
  });
  const sink = { emit() {} };
  try {
    const t = await traced(async () => {
      const { runId } = await startRun(env.rt, { projectId: env.projectId, input: { kind: 'notes', text: 'A 2026 survey of office workers found 62% reuse the same password at work.', format: 'single' }, mode: 'interactive', sink });
      await resumeRun(env.rt, runId, { kind: 'approve_brief', brief: { audience: 'Office workers', coreMessage: 'One leaked password unlocks every account you reuse it on.' }, facts: [{ id: 'f1', approved: true, claim: '62% reuse passwords' }] }, sink);
      expect((await resumeRun(env.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, sink)).status).toBe('done');
    });
    const roots = t.spans.filter((s) => !s.parentSpanContext);
    expect(roots.map((s) => s.name).sort()).toEqual(['continue-post', 'continue-post', 'generate-post']);
    expect(new Set(t.spans.map((s) => s.attributes['session.id']))).toEqual(new Set([env.projectId]));
    expect(t.json(t.named('generate-post')[0]!, 'output')).toMatchObject({ status: 'interrupted', waitingFor: { kind: 'approve_brief' } });
    for (const [child, parent] of [['write-brief', 'generate-post'], ['generate-brief', 'write-brief'], ['extract-facts', 'find-facts'], ['generate-concepts', 'make-concepts'], ['embed-concepts', 'make-concepts'],
      ['design-concept', 'continue-post'], ['draw-design', 'design-concept'], ['generate-design', 'draw-design'], ['judge-design', 'review-design'], ['save-design', 'continue-post']] as const) {
      expect(t.named(child).length, child).toBeGreaterThan(0);
      for (const s of t.named(child)) expect(t.parentOf(s), child).toBe(parent);
    }
    // Three concepts at once: each has its own design call, under its own span.
    expect(t.named('design-concept')).toHaveLength(3);
    expect(new Set(t.named('draw-design').map((s) => s.parentSpanContext!.spanId)).size).toBe(3);
    for (const s of t.spans) expect(s.attributes['langfuse.observation.output'] ?? s.attributes['langfuse.observation.status_message'], s.name).toBeDefined();
    const g = t.named('generate-brief')[0]!;
    expect(t.attr(g, 'type')).toBe('generation');
    expect(t.json(g, 'input').map((m: { role: string }) => m.role)).toEqual(['system', 'user']);
    expect(t.json(g, 'usage_details')).toMatchObject({ input: 100, output: 20, total: 120 });
    expect(t.json(g, 'cost_details').total).toBeGreaterThan(0);
  } finally { await env.cleanup(); }
});

test('a chat edit: the agent holds its model calls and tools side by side, with the screenshot it saw', async () => {
  const env = await testEnv({ responses: [
    new FakeToolTurn([{ name: 'read_part', args: { part: 'n2' } }]),
    new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
    new FakeToolTurn([{ name: 'screenshot', args: { pageId: 'p1', detail: 'low', hideText: false } }]), 'Made it orange.',
  ] });
  try {
    const t = await traced(() => handleChatMessage(env.rt, { projectId: env.projectId, message: 'make this orange', selection: { nodeId: 'n2' }, format: 'carousel', runId: 'r1' }, { emit() {} }));
    const root = t.spans.filter((s) => !s.parentSpanContext);
    expect(root.map((s) => s.name)).toEqual(['answer-message']);
    expect([t.attr(root[0]!, 'input'), t.attr(root[0]!, 'output')]).toEqual(['make this orange', 'Made it orange.']);
    expect(t.parentOf(t.named('edit-post')[0]!)).toBe('answer-message');
    for (const n of ['decide-next-step', 'read_part', 'apply_edit', 'screenshot']) for (const s of t.named(n)) expect(t.parentOf(s), n).toBe('edit-post');
    expect(t.named('decide-next-step')).toHaveLength(4);
    expect(t.attr(t.named('read_part')[0]!, 'level')).toBe('WARNING');
    expect(t.json(t.named('screenshot')[0]!, 'output').image).toMatch(/^data:image\/png;base64,/);
    expect(t.json(t.named('decide-next-step')[0]!, 'output').tool_calls[0].function.name).toBe('read_part');
  } finally { await env.cleanup(); }
});

test('two agents: one trace per post, also over pauses and a restart, with both sides of the approval and every cost', async () => {
  const sink = { emit() {} };
  const t = await teamEnv([turn('ask_user', { question: 'How much did you save?', reason: 'a number helps' }, 'The notes have no price.')]);
  let runId = '';
  const before = await traced(async () => { ({ runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', engine: 'team', sink })); });
  // A new process: tracing starts anew, and only the run's record knows where the trace is.
  forgetBudget(runId);
  // Draft c2 talks: the designer asks, the content agent answers, the designer goes on and finishes.
  const ask = 'The number stands alone at the top and the two places sit far below it, so the page reads as two posts. Could one short line tie the litres to the tap? About six words per line fit.';
  const answer = 'The litres are proof, not the point, so I would not add a line: keep the tap and its places together and let the number be small. Nothing in the words changed.';
  const scripts = scriptRoute({ 'draft:c2': [draw(), turn('message_content', { message: ask, attachParts: [] }), submit(), submit()], 'content:c2': [write(answer)] });
  const again = await teamEnv([saveFacts(), saveCopy(), write(), saveCopy(), write()], { workspace: t.root, scripts });
  try {
    const after = await traced(async () => {
      await resumeRun(again.rt, runId, { kind: 'question', answer: 'Forty litres.' }, sink);
      await resumeRun(again.rt, runId, { kind: 'approve_copy', action: 'change', version: 1, edits: [], comment: 'Say it calmer' }, sink);
      expect((await resumeRun(again.rt, runId, { kind: 'approve_copy', action: 'approve', version: 2, edits: [{ id: 'l2', text: 'Yard' }] }, sink)).status).toBe('interrupted');
      expect((await resumeRun(again.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, sink)).status).toBe('done');
    });
    expect(scripts.left()).toEqual({});
    const spans = [...before.spans, ...after.spans];
    const name = new Map(spans.map((s) => [s.spanContext().spanId, s.name]));
    const under = (n: string) => spans.filter((s) => s.name === n).map((s) => name.get(s.parentSpanContext?.spanId ?? '') ?? null);
    expect(new Set(spans.map((s) => s.spanContext().traceId)).size).toBe(1);
    expect((await readRunRecord(again.rt.store, t.projectId, runId))!.trace!.traceId).toBe(spans[0]!.spanContext().traceId);
    // One root; every other observation has its parent in the trace.
    expect(spans.filter((s) => !name.has(s.parentSpanContext?.spanId ?? '')).map((s) => s.name)).toEqual(['design-post']);
    for (const n of ['until-approval', 'user-answered', 'after-answer', 'user-asked-for-change', 'after-comment', 'user-approved-words', 'after-approval', 'user-picked', 'after-pick']) expect(under(n), n).toEqual(['design-post']);
    expect(under('content-agent')).toEqual(['until-approval', 'after-answer', 'after-comment', 'draft']);
    // Three drafts side by side after the approval, the polish of the picked one after the pick; the designer only inside them.
    expect(under('draft')).toEqual(['after-approval', 'after-approval', 'after-approval']);
    expect(under('polish')).toEqual(['after-pick']);
    expect(new Set(under('design-agent'))).toEqual(new Set(['after-approval', 'draft', 'polish']));
    for (const p of under('message_content')) expect(p).toBe('design-agent');
    // The message is on both sides: sent by the designer, received by the content agent; the answer the other way.
    const talked = after.named('content-agent').find((x) => after.attr(x, 'input').includes(ask))!;
    expect(after.attr(talked, 'input')).toContain('from the designer, working on direction c2');
    expect(after.attr(talked, 'output')).toBe(answer);
    expect(after.named('design-agent').some((x) => after.attr(x, 'output') === ask)).toBe(true);
    expect(after.named('design-agent').some((x) => after.attr(x, 'input')?.includes(answer))).toBe(true);
    // Each draft is its own: the one that talked is the one for c2.
    const c2 = after.named('draft').find((x) => after.attr(x, 'input').startsWith('Direction c2'))!;
    expect(after.json(c2, 'output')).toMatchObject({ messages: 2 }); // its page still says "Garden", which the user changed to "Yard"
    expect(after.named('draft').filter((x) => x !== c2).map((x) => after.json(x, 'output').messages)).toEqual([0, 0]);
    for (const n of ['content-think', 'ask_user', 'save_facts', 'save_copy', 'message_designer']) for (const p of under(n)) expect(p, n).toBe('content-agent');
    // The words are judged when they are saved, and the saved page once more at the end.
    for (const p of under('judge-claims')) expect(['save_copy', 'check-claims']).toContain(p);
    expect(under('check-claims')).toEqual(['after-pick']);
    for (const s of spans) {
      expect(s.attributes['session.id'], s.name).toBe(t.projectId);
      expect(s.attributes['langfuse.observation.level'], s.name).not.toBe('ERROR');
      expect(s.status.code, s.name).not.toBe(2);
    }
    // What the agent thought is on its step, in the field Langfuse shows as thinking, and never the sealed part.
    expect(before.json(before.named('content-think')[0]!, 'output')).toMatchObject({ role: 'assistant', thinking: [{ type: 'thinking', content: 'The notes have no price.' }], tool_calls: [{ function: { name: 'ask_user' } }] });
    expect(JSON.stringify(spans.map((s) => s.attributes))).not.toContain('sealed:');
    // The agent's turns begin with what it received and end with what it sent.
    const [asked, answered, commented] = [...before.named('content-agent'), ...after.named('content-agent')];
    expect(before.json(asked!, 'output')).toMatchObject({ waitsForTheUser: [{ kind: 'question' }] });
    expect(after.attr(answered!, 'output')).toBe(LETTER);
    expect(after.attr(commented!, 'input')).toContain('"Say it calmer"');
    expect(after.json(after.named('user-approved-words')[0]!, 'input')).toMatchObject({ edits: [{ id: 'l2', text: 'Yard' }] });
    const paid = [...before.spans.map((s) => [before, s] as const), ...after.spans.map((s) => [after, s] as const)].reduce((a, [x, s]) => a + (x.attr(s, 'cost_details') ? x.json(s, 'cost_details').total : 0), 0);
    expect(paid).toBeCloseTo((await readRunMetrics(again.rt.store, t.projectId, runId))!.costUsd, 9);
  } finally { await again.cleanup(); }
});

test('two agents: a moodboard read is its own tool step with fields to filter on, and every picture the designer sees is labelled', async () => {
  const load = (name: string) => turn('load_skill', { name });
  const t = await teamEnv([saveFacts(), saveCopy(), write(), load('middle-types'), plan(), load('middle-types'), load('nope'), draw(), submit(), submit()], { designer: 'queue' });
  try {
    const out = await traced(async () => { expect((await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'batch', engine: 'team', sink: t.sink })).status).toBe('done'); });
    const reads = out.named('load_skill');
    expect(reads).toHaveLength(3);
    for (const r of reads) expect(out.parentOf(r)).toBe('design-agent');
    // Langfuse keeps each metadata field as an attribute of its own, its value as JSON.
    const metaOf = (x: (typeof out.spans)[number]) => Object.fromEntries(Object.entries(x.attributes).filter(([k]) => k.startsWith('langfuse.observation.metadata.')).map(([k, v]) => [k.slice('langfuse.observation.metadata.'.length), JSON.parse(String(v))]));
    const meta = reads.map(metaOf);
    expect(meta[0]).toMatchObject({ skill: 'middle-types', version: '1', found: true, firstRead: true, boardsSent: 2, boardsInView: ['middle-types'] });
    expect(meta[1]).toMatchObject({ skill: 'middle-types', found: true, firstRead: false, boardsSent: 0, boardsInView: ['middle-types'], concept: 'c1' });
    expect(meta[2]).toMatchObject({ skill: 'nope', found: false });
    for (const m of meta) expect(m.toolCallId).toEqual(expect.any(String));
    expect(out.json(reads[0]!, 'input')).toEqual({ name: 'middle-types' });
    expect(out.attr(reads[0]!, 'output')).toContain('Attached: middle-types moodboard 1 and middle-types moodboard 2.');
    // The step after the first read shows both boards, each after its label; the page after drawing is labelled too.
    const parts = (s: (typeof out.spans)[number]) => (out.json(s, 'input') as { content: unknown }[]).flatMap((m) => (Array.isArray(m.content) ? m.content : [])) as { type: string; text?: string }[];
    const thinks = out.named('design-think').map(parts);
    const seen = thinks.find((p) => p.some((x) => x.text === '[image: middle-types moodboard 2, high]'))!;
    const i = seen.findIndex((x) => x.text === '[image: middle-types moodboard 1, high]');
    expect(seen.slice(i, i + 4).map((x) => x.type)).toEqual(['text', 'image_url', 'text', 'image_url']);
    expect(thinks.some((p) => p.some((x) => x.text === '[image: version 1, high]'))).toBe(true);
    // The prompt version names the skills the designer could read.
    expect(metaOf(out.named('design-think')[0]!).promptVersion).toMatch(/\+middle-types@1\+title-types@1$/);
  } finally { await t.cleanup(); }
});
