import { HumanMessage, ToolMessage, type AIMessage, type BaseMessage } from '@langchain/core/messages';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import { ModelsConfigSchema, type ModelsConfig } from '@vb/schema';
import { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget, createModelClient, type CallCtx } from './client.ts';
import { FakeChatModel, FakeToolTurn } from './fake.ts';
import type { TraceEntry, TraceSink } from '../trace/trace.ts';

const config: ModelsConfig = ModelsConfigSchema.parse(modelsJson);
const ctx = (over: Partial<CallCtx> = {}): CallCtx => ({ runId: 'r1', projectId: 'p1', node: 'chat_agent', promptVersion: '1', ...over });
const sink = () => { const entries: TraceEntry[] = []; const s: TraceSink = { write: async (_p, _r, e) => { entries.push(e); } }; return { entries, s }; };
const client = (fake: FakeChatModel, trace = sink().s) => createModelClient({ config, trace, chatFactory: () => fake });
const Ok = z.object({ ok: z.boolean() }).strict();
const rate = () => Object.assign(new Error('rate limited'), { status: 429 });

afterEach(() => { vi.useRealTimers(); });

describe('structured', () => {
  test('structured returns parsed data and a CostEntry with tokens from usage_metadata', async () => {
    const fake = new FakeChatModel([{ ok: true }], { usage: { input: 1200, cachedInput: 200, output: 300 } });
    const { data, cost } = await client(fake).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 'sys', user: 'hi' });
    expect(data).toEqual({ ok: true });
    expect(cost).toMatchObject({ node: 'chat_agent', model: config.tiers.cheap.model, inputTokens: 1200, outputTokens: 300 });
    const t = config.tiers.cheap;
    expect(cost.usd).toBeCloseTo((1000 * t.inputPerMTok + 200 * t.cachedInputPerMTok + 300 * t.outputPerMTok) / 1e6, 6);
  });

  test('invalid output triggers exactly one repair call carrying the validation error, then succeeds', async () => {
    const fake = new FakeChatModel([{ ok: 'yes' }, { ok: true }]);
    const { data } = await client(fake).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 'sys', user: 'hi' });
    expect(data).toEqual({ ok: true });
    expect(fake.calls).toHaveLength(2);
    const lastUser = fake.calls[1]!.at(-1)!;
    expect(String(lastUser.content)).toMatch(/ok/);
    expect(String(lastUser.content)).toMatch(/Expected boolean/);
  });

  test('two invalid outputs -> ModelOutputError', async () => {
    const fake = new FakeChatModel([{ ok: 'a' }, 'not json']);
    await expect(client(fake).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toBeInstanceOf(ModelOutputError);
  });

  test('429 twice then success: 3 attempts, waits 1000 and 3000 ms (fake timers)', async () => {
    vi.useFakeTimers();
    const fake = new FakeChatModel([rate(), rate(), { ok: true }]);
    const p = client(fake).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    await vi.advanceTimersByTimeAsync(999);
    expect(fake.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(2999);
    expect(fake.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toMatchObject({ data: { ok: true } });
    expect(fake.calls).toHaveLength(3);
  });

  test('three 429s -> ModelUnavailableError', async () => {
    vi.useFakeTimers();
    const fake = new FakeChatModel([rate(), rate(), rate()]);
    const p = client(fake).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const done = expect(p).rejects.toBeInstanceOf(ModelUnavailableError);
    await vi.advanceTimersByTimeAsync(5000);
    await done;
  });

  test('exceeded budget throws BudgetExceededError without calling the model', async () => {
    const fake = new FakeChatModel([{ ok: true }]);
    const budget = new RunBudget(0.01);
    budget.add({ node: 'x', model: 'm', inputTokens: 0, outputTokens: 0, usd: 0.02, ms: 1 });
    await expect(client(fake).structured(ctx({ budget }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toBeInstanceOf(BudgetExceededError);
    expect(fake.calls).toHaveLength(0);
  });

  test('unknown node name throws', async () => {
    const fake = new FakeChatModel([{ ok: true }]);
    await expect(client(fake).structured(ctx({ node: 'nope' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toThrow(/nope/);
  });
});

describe('step', () => {
  const tools = [{ name: 'read_part', description: 'Read one part', schema: z.object({ id: z.string() }).strict() }];

  test('step returns tool calls from a FakeToolTurn with ids and parsed args', async () => {
    const fake = new FakeChatModel([new FakeToolTurn([{ name: 'read_part', args: { id: 'n2' } }], 'Looking')]);
    const { message, cost } = await client(fake).step(ctx(), { system: 's', messages: [{ role: 'user', text: 'hi', images: [] }], tools });
    expect(message.text).toBe('Looking');
    expect(message.toolCalls).toEqual([{ id: 'call_1', name: 'read_part', args: { id: 'n2' } }]);
    expect(cost.inputTokens).toBeGreaterThan(0);
    expect(fake.boundTools?.map((t) => (t as { name: string }).name)).toEqual(['read_part']);
    expect(fake.boundKwargs).toMatchObject({ strict: true, parallel_tool_calls: false });
  });

  test('step with an image sends an image_url part with the detail, and the trace shows "[image: p1, low]" not bytes', async () => {
    const fake = new FakeChatModel(['done']);
    const { entries, s } = sink();
    const png = Buffer.from('fakepng');
    await client(fake, s).step(ctx(), { system: 's', messages: [{ role: 'user', text: 'look', images: [{ png, detail: 'low', caption: 'p1' }] }], tools });
    const human = fake.calls[0]!.find((m) => m instanceof HumanMessage)!;
    const parts = human.content as { type: string; image_url?: { url: string; detail: string } }[];
    expect(parts.find((p) => p.type === 'image_url')!.image_url).toEqual({ url: `data:image/png;base64,${png.toString('base64')}`, detail: 'low' });
    expect(entries[0]!.user).toContain('[image: p1, low]');
    expect(entries[0]!.user).not.toContain(png.toString('base64'));
  });

  test('step with an empty tools list makes a call without tools bound', async () => {
    const fake = new FakeChatModel(['final']);
    const { message } = await client(fake).step(ctx(), { system: 's', messages: [{ role: 'user', text: 'hi', images: [] }], tools: [] });
    expect(message).toEqual({ text: 'final', toolCalls: [] });
    expect(fake.boundTools).toBeNull();
  });

  test('step maps assistant tool calls and tool results back into the next call in order', async () => {
    const fake = new FakeChatModel(['ok']);
    await client(fake).step(ctx(), {
      system: 's',
      messages: [
        { role: 'user', text: 'hi', images: [] },
        { role: 'assistant', text: '', toolCalls: [{ id: 'call_9', name: 'read_part', args: { id: 'n2' } }] },
        { role: 'tool', toolCallId: 'call_9', text: 'n2 is the headline' },
      ],
      tools,
    });
    const sent: BaseMessage[] = fake.calls[0]!;
    expect(sent.map((m) => m.getType())).toEqual(['system', 'human', 'ai', 'tool']);
    expect((sent[2] as AIMessage).tool_calls).toEqual([expect.objectContaining({ id: 'call_9', name: 'read_part', args: { id: 'n2' } })]);
    expect((sent[3] as ToolMessage).tool_call_id).toBe('call_9');
  });
});

test('models.json parses with ModelsConfigSchema and maps chat_agent to the cheap tier at medium effort', () => {
  expect(config.nodes['chat_agent']).toEqual({ tier: 'cheap', effort: 'medium' });
  expect(config.nodes['router']).toBeUndefined();
  expect(config.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test('structured: a failing check() goes through the one repair call with its message; still failing throws', async () => {
  const fake = new FakeChatModel([{ ok: false }, { ok: true }, { ok: false }, { ok: false }]);
  const c = client(fake);
  const check = (d: { ok: boolean }) => (d.ok ? null : 'ok must be true');
  const r = await c.structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u', check });
  expect(r.data).toEqual({ ok: true });
  expect(String(fake.calls[1]!.at(-1)!.content)).toContain('Your previous output was invalid: ok must be true');
  await expect(c.structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u', check })).rejects.toThrow(/ok must be true/);
});

describe('timeouts per node (vb4 P1.3)', () => {
  const timedOut = () => Object.assign(new Error('Request timed out.'), { name: 'TimeoutError' });

  test('a node\'s timeoutMs reaches its chat model; one model per model, effort and timeout', async () => {
    const tiers: { model: string; reasoningEffort?: string; timeoutMs: number }[] = [];
    const fake = new FakeChatModel([{ ok: true }, { ok: true }, { ok: true }, { ok: true }]);
    const c = createModelClient({ config, trace: sink().s, chatFactory: (t) => { tiers.push(t); return fake; } });
    for (const node of ['design', 'design_page', 'chat_agent', 'visual_review']) await c.structured(ctx({ node }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    expect(tiers.map((t) => [t.reasoningEffort, t.timeoutMs])).toEqual([['medium', 150000], ['medium', 60000], ['low', 90000]]);
  });

  test('a timeout on a long node is retried once, not twice, and every attempt is traced as a timeout', async () => {
    vi.useFakeTimers();
    const { entries, s } = sink();
    const fake = new FakeChatModel([timedOut(), timedOut(), { ok: true }]);
    const p = client(fake, s).structured(ctx({ node: 'design' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const done = expect(p).rejects.toBeInstanceOf(ModelUnavailableError);
    await vi.advanceTimersByTimeAsync(5000);
    await done;
    expect(fake.calls).toHaveLength(2);
    expect(entries.map((e) => [e.attempt, e.timeout])).toEqual([[1, true], [2, true]]);
  });

  test('short nodes keep two retries on a timeout; long nodes keep two on 429 and 5xx', async () => {
    vi.useFakeTimers();
    const short = new FakeChatModel([timedOut(), timedOut(), { ok: true }]);
    const p1 = client(short).structured(ctx({ node: 'chat_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const long = new FakeChatModel([rate(), Object.assign(new Error('bad gateway'), { status: 502 }), { ok: true }]);
    const p2 = client(long).structured(ctx({ node: 'design' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    await vi.advanceTimersByTimeAsync(5000);
    await expect(p1).resolves.toMatchObject({ data: { ok: true } });
    await expect(p2).resolves.toMatchObject({ data: { ok: true } });
    expect([short.calls.length, long.calls.length]).toEqual([3, 3]);
  });

  test('an error that is not a timeout is not traced as one', async () => {
    const { entries, s } = sink();
    const fake = new FakeChatModel([Object.assign(new Error('bad request'), { status: 400 })]);
    await expect(client(fake, s).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toThrow('bad request');
    expect(entries[0]!.timeout).toBeUndefined();
  });
});
