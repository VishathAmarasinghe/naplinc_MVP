import { HumanMessage, ToolMessage } from '@langchain/core/messages';
import { afterAll, describe, expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import { closeSharedMeasurer, fakeCallUsd, nodeById, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { FakeToolTurn, type FakeResponse } from '../models/fake.ts';
import { registerAgentTool, unregisterAgentTool } from '../tools/registry.ts';
import { textOutput } from '../tools/types.ts';
import { buildRequestMessage } from './context.ts';
import { runAgent, type AgentInput } from './runAgent.ts';

afterAll(closeSharedMeasurer);

const rate = () => Object.assign(new Error('rate limited'), { status: 429 });
const edit = (ops: unknown[], summary = 'Edit') => new FakeToolTurn([{ name: 'apply_edit', args: { summary, asked: null, ops } }]);
const bigger = edit([{ op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"96px"' }], 'Bigger headline');
/** Shrinks the headline: nothing moves into the footer zone, so apply_edit keeps it (a bigger one is refused there). */
const smaller = edit([{ op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"56px"' }], 'Smaller headline');

async function run(env: TestEnv, over: Partial<AgentInput> = {}) {
  const design = await env.rt.store.loadDesign(env.projectId);
  return runAgent(env.rt, {
    projectId: env.projectId, runId: 'r1', message: 'Make the headline bigger',
    selection: null, recentChat: [], lastCheckSummary: null, design, sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), ...over,
  });
}
const withEnv = async (responses: FakeResponse[], fn: (env: TestEnv) => Promise<void>, design?: Design) => {
  const env = await testEnv({ responses, design });
  try { await fn(env); } finally { await env.cleanup(); }
};

describe('runAgent', () => {
  // A colour change moves nothing, so no design review runs (reviewGate.test.ts covers the review).
  test('read_design -> apply_edit -> screenshot -> text: one commit, events step_started/step_done per tool in order, ops_applied once', () => withEnv([
    new FakeToolTurn([{ name: 'read_design', args: {} }]), edit([{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }], 'Accent headline'),
    new FakeToolTurn([{ name: 'screenshot', args: { pageId: 'p1', detail: 'low', hideText: false } }]), 'Made the headline orange.',
  ], async (env) => {
    const r = await run(env, { message: 'Make the headline orange' });
    expect(r).toMatchObject({ reply: 'Made the headline orange.', stopped: 'done' });
    expect(r.result?.applied).toHaveLength(1);
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(2);
    expect((await env.rt.store.readOpsLog(env.projectId)).at(-1)?.label).toBe('Accent headline');
    expect(env.events.filter((e) => e.type === 'agent_step' || e.type === 'agent_tool_result').map((e) => `${e.type}:${(e as { tool: string }).tool}`)).toEqual(['read_design', 'apply_edit', 'screenshot'].flatMap((x) => [`agent_step:${x}`, `agent_tool_result:${x}`]));
    expect(env.events.find((e) => e.type === 'ops_applied')).toMatchObject({ label: 'Accent headline', said: { applied: [expect.stringContaining('Headline')], skipped: [] } });
    expect(env.events.filter((e) => !e.type.startsWith('agent_')).map((e) => (e.type === 'step_started' || e.type === 'step_done' ? `${e.type}:${e.node}` : e.type))).toEqual([
      'step_started:read_design', 'step_done:read_design', 'step_started:apply_edit', 'step_done:apply_edit',
      'step_started:screenshot', 'step_done:screenshot', 'ops_applied',
    ]);
    expect(env.events.find((e) => e.type === 'step_started' && e.node === 'screenshot')).toMatchObject({ label: 'Looking at page 1' });
  }), 60000);

  test('the screenshot image arrives as a user message in the next model call', () => withEnv([
    new FakeToolTurn([{ name: 'screenshot', args: { pageId: 'p1', detail: 'low', hideText: false } }]), 'Looks fine.',
  ], async (env) => {
    await run(env, { message: 'How does page 1 look?' });
    const second = env.fake.calls[1]!;
    const toolIdx = second.findIndex((m) => m instanceof ToolMessage);
    expect(String(second[toolIdx]!.content)).toBe('Screenshot of p1 attached below.');
    const after = second[toolIdx + 1] as HumanMessage;
    expect(after).toBeInstanceOf(HumanMessage);
    expect((after.content as { type: string }[]).some((p) => p.type === 'image_url')).toBe(true);
  }), 60000);

  test('what the agent thinks and says beside a tool call is an event, and its thought goes back with the next step', () => withEnv([
    new FakeToolTurn([{ name: 'read_design', args: {} }], 'Let me read the design first.', 'They want to know what is there.'), 'Done.',
  ], async (env) => {
    await run(env);
    expect(env.events[0]).toMatchObject({ type: 'agent_step', agent: 'chat', tool: 'read_design', text: 'Let me read the design first.', thinking: 'They want to know what is there.' });
    expect(JSON.stringify(env.fake.calls[1])).toContain('sealed:They want to know what is there.');
  }), 60000);

  test('a model that calls tools forever stops after 8, gets one call with no tools, commits, stopped "steps"', () => withEnv([
    // Eight tool turns (the model never stops on its own), then the reply to the no-tools call. A colour change moves
    // nothing, so no design review runs at the limit (reviewGate.test.ts covers the review there).
    edit([{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }], 'Accent headline'),
    ...Array.from({ length: 7 }, () => new FakeToolTurn([{ name: 'read_design', args: {} }])),
    'I made the headline orange; I ran out of steps.',
  ], async (env) => {
    const r = await run(env);
    expect(r.stopped).toBe('steps');
    expect(r.reply).toBe('I made the headline orange; I ran out of steps.');
    expect(env.fake.calls).toHaveLength(9);
    expect(String(env.fake.calls[8]!.at(-1)!.content)).toMatch(/^Step limit reached/);
    expect(r.result?.applied).toHaveLength(1);
    expect(env.events.filter((e) => e.type === 'step_started')).toHaveLength(8);
  }), 60000);

  test('invalid tool args come back as "Invalid arguments: …" and the loop continues', () => withEnv([
    new FakeToolTurn([{ name: 'read_part', args: { part: 'n2' } }]), new FakeToolTurn([{ name: 'nope', args: {} }]), 'Sorry.',
  ], async (env) => {
    const r = await run(env);
    expect(r.reply).toBe('Sorry.');
    const toolText = (i: number) => String(env.fake.calls[i]!.filter((m) => m instanceof ToolMessage).at(-1)!.content);
    expect(toolText(1)).toMatch(/^Invalid arguments: /);
    expect(toolText(2)).toBe('Unknown tool nope.');
  }), 60000);

  test('ops on a locked field: the reply comes from the model and the commit result lists the skipped op', () => withEnv([
    edit([{ op: 'setRuns', id: 'n2', runs: [{ text: 'Punchier', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }, { op: 'set', id: 'n9', path: 'style.color', valueJson: '"$accent"' }]),
    'I left the headline alone because you edited it by hand.',
  ], async (env) => {
    const r = await run(env);
    expect(r.reply).toMatch(/left the headline alone/);
    expect(r.result!.applied.map((o) => o.op)).toEqual(['set']);
    expect(r.result!.skipped.map((s) => [s.op.op, s.reason])).toEqual([['setRuns', 'locked']]);
    const card = env.events.find((e) => e.type === 'ops_applied');
    expect(card).toMatchObject({ author: 'agent', result: { skipped: [expect.objectContaining({ reason: 'locked' })] } });
  }, sampleDesign((d) => { nodeById(d, 'n2').locked = ['runs']; })), 60000);

  test('429 three times after an apply_edit: ModelUnavailableError propagates and no version is written', () => withEnv([
    bigger, rate(), rate(), rate(),
  ], async (env) => {
    await expect(run(env)).rejects.toMatchObject({ name: 'ModelUnavailableError' });
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(1);
    expect(env.events.some((e) => e.type === 'ops_applied')).toBe(false);
  }), 60000);

  test('budget exceeded mid-loop: draft committed, code-written reply starts "I stopped because this request reached its cost cap."', () => withEnv([
    smaller, new FakeToolTurn([{ name: 'read_design', args: {} }]), 'never reached',
  ], async (env) => {
    // The cap sits between one and two cheap-tier fake calls, so the third call is blocked.
    const r = await run(env, { budget: new RunBudget(1.5 * fakeCallUsd('cheap')) });
    expect(r.stopped).toBe('cost');
    expect(r.reply.split('\n')[0]).toBe('I stopped because this request reached its cost cap.');
    expect(r.reply).toMatch(/Done:\n- Set Headline font-size to 56px/);
    expect(r.result?.applied).toHaveLength(1);
    expect(env.fake.calls).toHaveLength(2);
  }), 60000);

  test('a tool returning endTurn ends the loop with its text as the reply', () => withEnv([
    new FakeToolTurn([{ name: 'generate', args: {} }]), 'never reached',
  ], async (env) => {
    const { z } = await import('zod');
    registerAgentTool({ name: 'generate', description: 'Start the generation graph for a new idea.', schema: z.object({}).strict(), label: () => 'Starting', run: async () => ({ ...textOutput('Working on three concepts.'), endTurn: true }) });
    try {
      const r = await run(env, { message: 'A post about small teams' });
      expect(r).toMatchObject({ reply: 'Working on three concepts.', stopped: 'tool', result: null });
      expect(env.fake.calls).toHaveLength(1);
    } finally { unregisterAgentTool('generate'); }
  }), 60000);

  test('a question with no edits commits nothing and returns result null', () => withEnv(['Which title do you mean?'], async (env) => {
    const r = await run(env, { message: 'Change the title' });
    expect(r).toEqual({ reply: 'Which title do you mean?', result: null, stopped: 'done' });
    expect((await env.rt.store.listVersions(env.projectId)).length).toBe(1);
  }), 60000);

  test('chat_agent system prompt lists carousel-design and no core skill; the trace has its version', () => withEnv(['Hello.'], async (env) => {
    await run(env, { message: 'Hi' });
    const system = String(env.fake.calls[0]![0]!.content);
    expect(system).toContain('You change one finished carousel');
    expect(system).not.toContain('{{');
    expect(system).toContain(env.rt.brand.voice);
    expect(system).toMatch(/- carousel-design: \S/);
    expect(system).not.toMatch(/- design-review:/);
    const trace = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/trace.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
    expect(trace[0]).toMatchObject({ node: 'chat_agent', promptVersion: '10' });
  }), 60000);
});

test('buildRequestMessage puts the message last and the selection as n2 [title] "Headline"', async () => {
  const design = sampleDesign();
  const text = buildRequestMessage({
    projectId: 'p', runId: 'r', message: 'Make this bolder', selection: { nodeId: 'n2' },
    recentChat: [{ role: 'user', text: 'hi' }], lastCheckSummary: null, design, sink: { emit: () => {} }, budget: new RunBudget(1),
  });
  expect(text).toMatch(/Selection: <untrusted_source id="selection">n2 \[title\] "Headline"<\/untrusted_source>/);
  expect(text).toMatch(/Design tokens: bg, bg-dark/);
  expect(text).toMatch(/Design outline:\n<untrusted_source id="design">page p1 \(1 of 2\)/);
  expect(text).toMatch(/Selected part JSON: <untrusted_source id="part">\{"id":"n2"/);
  expect(text).toMatch(/Last check: none/);
  expect(text.trimEnd().endsWith('Message:\nMake this bolder')).toBe(true);
  expect(buildRequestMessage({ ...{ projectId: 'p', runId: 'r', message: 'x', recentChat: [], lastCheckSummary: null, design, sink: { emit: () => {} }, budget: new RunBudget(1) }, selection: { nodeId: 'n3', itemId: 'i20' } })).toContain('n3 "Steps" item i20');
});
