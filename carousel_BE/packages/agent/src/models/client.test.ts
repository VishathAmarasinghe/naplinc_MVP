import { convertMessagesToResponsesInput } from '@langchain/openai';
import { HumanMessage, ToolMessage, type AIMessage, type BaseMessage } from '@langchain/core/messages';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import { ModelsConfigSchema, type ModelsConfig } from '@vb/schema';
import { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget, createModelClient, type CallCtx } from './client.ts';
import { FakeChatModel, FakeToolTurn } from './fake.ts';
import { IMAGES_URL, openAiImage } from './image.ts';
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

  test('an answer that stays invalid, or whose repair call fails, is still paid for: the budget holds every traced call', async () => {
    for (const second of ['not json', new Error('bad request')]) {
      const { entries, s } = sink();
      const budget = new RunBudget(1);
      const step = budget.scope();
      await expect(client(new FakeChatModel([{ ok: 'a' }, second]), s).structured(ctx({ budget: step }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toThrow();
      const paid = entries.filter((e) => e.usd > 0);
      expect(paid).toHaveLength(second instanceof Error ? 1 : 2);
      expect(step.entries.map((e) => e.usd)).toEqual(paid.map((e) => e.usd));
      expect(budget.totalUsd).toBeCloseTo(paid.reduce((t, e) => t + e.usd, 0), 9);
    }
  });

  test('a repaired answer is one cost for the caller and two entries on the budget', async () => {
    const budget = new RunBudget(1);
    const { cost } = await client(new FakeChatModel([{ ok: 'a' }, { ok: true }])).structured(ctx({ budget }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    expect(budget.entries).toHaveLength(2);
    expect(cost).toMatchObject({ inputTokens: 200, outputTokens: 40, usd: budget.totalUsd });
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

describe('keepThought (the two agents)', () => {
  const tools = [{ name: 'read_part', description: 'Read one part', schema: z.object({ id: z.string() }).strict() }];
  const hi = { role: 'user' as const, text: 'hi', images: [] };

  test('the thinking comes with the answer, is readable in the trace without its sealed part, and goes back with the next step', async () => {
    const fake = new FakeChatModel([new FakeToolTurn([{ name: 'read_part', args: { id: 'n2' } }], '', 'First I look at n2.'), 'done']);
    const { entries, s } = sink();
    const c = client(fake, s);
    const { message } = await c.step(ctx(), { system: 's', messages: [hi], tools, keepThought: true });
    expect(message.thought!.summary).toBe('First I look at n2.');
    expect(fake.boundKwargs).toMatchObject({ include: ['reasoning.encrypted_content'], parallel_tool_calls: false });
    expect(entries[0]!.output).toMatchObject({ thinking: 'First I look at n2.', toolCalls: [{ name: 'read_part' }] });
    expect(JSON.stringify(entries)).not.toContain('sealed:');
    await c.step(ctx(), { system: 's', messages: [hi, { role: 'assistant', ...message }, { role: 'tool', toolCallId: 'call_1', text: 'n2 is the headline' }], tools, keepThought: true });
    const items = convertMessagesToResponsesInput({ messages: fake.calls[1]!, zdrEnabled: true, model: 'gpt-6-luna' }) as { type?: string; encrypted_content?: string; call_id?: string }[];
    expect(items.map((i) => i.type)).toEqual(['message', 'message', 'reasoning', 'function_call', 'function_call_output']);
    expect(items[2]!.encrypted_content).toBe('sealed:First I look at n2.');
    expect(items[3]!.call_id).toBe('call_1');
  });

  test('the request: Responses API, thinking summarised and sealed, nothing stored; other steps are asked as before', async () => {
    const bodies: Record<string, unknown>[] = [];
    const urls: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      urls.push(String(url)); bodies.push(JSON.parse(String(init!.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ id: 'r', object: 'response', created_at: 1, model: 'm', status: 'completed', output: [], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } }), { headers: { 'content-type': 'application/json' } });
    };
    try {
      const c = createModelClient({ config, trace: { write: async () => {} }, apiKey: 'test' });
      await c.step(ctx({ node: 'content_agent' }), { system: 's', messages: [hi], tools, keepThought: true });
      await c.step(ctx(), { system: 's', messages: [hi], tools });
    } finally { globalThis.fetch = real; }
    expect(urls.every((u) => u.endsWith('/v1/responses'))).toBe(true);
    expect(bodies[0]).toMatchObject({ store: false, include: ['reasoning.encrypted_content'], reasoning: { effort: 'medium', summary: 'auto' } });
    expect(bodies[1]).not.toHaveProperty('store');
    expect(bodies[1]).not.toHaveProperty('include');
    expect(bodies[1]!.reasoning).not.toHaveProperty('summary');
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
  const offline = () => new Error('Connection error.', { cause: Object.assign(new Error('x'), { code: 'ECONNRESET' }) });
  /** Each request takes its whole time before it fails: a timeout after no time at all is a connection that never opened. */
  const slowly = (answers: (Error | object)[]) => new FakeChatModel(answers, { delay: () => 60_000 });

  test('a node\'s timeoutMs reaches its chat model; one model per model, effort and timeout', async () => {
    const tiers: { model: string; reasoningEffort?: string; timeoutMs: number }[] = [];
    const fake = new FakeChatModel([{ ok: true }, { ok: true }, { ok: true }, { ok: true }]);
    const c = createModelClient({ config, trace: sink().s, chatFactory: (t) => { tiers.push(t); return fake; } });
    for (const node of ['content_agent', 'design_agent', 'design_review']) await c.structured(ctx({ node }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    expect(tiers.map((t) => [t.reasoningEffort, t.timeoutMs])).toEqual([['medium', 120000], ['medium', 150000], ['medium', 90000]]);
  });

  test('a timeout on a long node is retried once, not twice, and every attempt is traced as a timeout', async () => {
    vi.useFakeTimers();
    const { entries, s } = sink();
    const fake = new FakeChatModel([timedOut(), timedOut(), { ok: true }], { delay: () => 150_000 });
    const p = client(fake, s).structured(ctx({ node: 'design_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const done = expect(p).rejects.toBeInstanceOf(ModelUnavailableError);
    await vi.advanceTimersByTimeAsync(400_000);
    await done;
    expect(fake.calls).toHaveLength(2);
    expect(entries.map((e) => [e.attempt, e.timeout])).toEqual([[1, true], [2, true]]);
  });

  test('short nodes keep two retries on a timeout; long nodes keep two on 429 and 5xx', async () => {
    vi.useFakeTimers();
    const short = slowly([timedOut(), timedOut(), { ok: true }]);
    const p1 = client(short).structured(ctx({ node: 'chat_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const long = new FakeChatModel([rate(), Object.assign(new Error('bad gateway'), { status: 502 }), { ok: true }]);
    const p2 = client(long).structured(ctx({ node: 'design_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    await vi.advanceTimersByTimeAsync(200_000);
    await expect(p1).resolves.toMatchObject({ data: { ok: true } });
    await expect(p2).resolves.toMatchObject({ data: { ok: true } });
    expect([short.calls.length, long.calls.length]).toEqual([3, 3]);
  });

  test('a server error before it does not use up the retry of a slow answer (paid run C2, 2026-12-24)', async () => {
    vi.useFakeTimers();
    const fake = new FakeChatModel([Object.assign(new Error('520'), { status: 520 }), timedOut(), { ok: true }], { delay: () => 150_000 });
    const p = client(fake).structured(ctx({ node: 'design_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    await vi.advanceTimersByTimeAsync(600_000);
    await expect(p).resolves.toMatchObject({ data: { ok: true } });
  });

  test('a lost connection is waited out for three minutes and counts as no try, also when it is reported as a quick timeout (paid run C2, 2026-12-24)', async () => {
    vi.useFakeTimers();
    const ask = (fake: FakeChatModel) => client(fake).structured(ctx({ node: 'design_agent' }), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' });
    const back = new FakeChatModel([offline(), ...Array.from({ length: 8 }, timedOut), rate(), rate(), { ok: true }], { delay: () => 10_000 });
    const p = ask(back);
    await vi.advanceTimersByTimeAsync(300_000);
    await expect(p).resolves.toMatchObject({ data: { ok: true } });
    const never = new FakeChatModel(Array.from({ length: 60 }, offline));
    const t0 = Date.now();
    let took = 0;
    const gone = expect(ask(never).catch((e: unknown) => { took = Date.now() - t0; throw e; })).rejects.toBeInstanceOf(ModelUnavailableError);
    await vi.advanceTimersByTimeAsync(300_000);
    await gone;
    expect(took).toBe(180_000);
  });

  test('an error that is not a timeout is not traced as one', async () => {
    const { entries, s } = sink();
    const fake = new FakeChatModel([Object.assign(new Error('bad request'), { status: 400 })]);
    await expect(client(fake, s).structured(ctx(), { schema: Ok, schemaName: 'ok', system: 's', user: 'u' })).rejects.toThrow('bad request');
    expect(entries[0]!.timeout).toBeUndefined();
  });
});

describe('image (vb4 P3.3)', () => {
  const img = config.image!;
  const on: ModelsConfig = { ...config, image: { ...img, enabled: true } };
  const call = ctx({ node: 'make_image' });
  const ask = { prompt: 'a key', aspect: 'square' as const };

  test('off unless models.json turns it on and there is a key; a fake chat model never reaches OpenAI', () => {
    const make = (over: Partial<Parameters<typeof createModelClient>[0]>) => createModelClient({ config: on, trace: sink().s, ...over }).canMakeImages;
    expect(make({ apiKey: 'k' })).toBe(true);
    expect(make({ apiKey: 'k', config: { ...config, image: { ...img, enabled: false } } })).toBe(false);
    expect(make({})).toBe(false);
    expect(make({ apiKey: 'k', chatFactory: () => new FakeChatModel([]) })).toBe(false);
  });

  test('without token usage a picture costs usdPerImage, in the cost entry, the budget and the trace', async () => {
    const { entries, s } = sink();
    const budget = new RunBudget(1);
    const c = createModelClient({ config, trace: s, imageImpl: async () => ({ png: Buffer.from('x') }) });
    const { cost } = await c.image({ ...call, budget }, ask);
    expect([cost.usd, budget.totalUsd, entries[0]!.usd]).toEqual([img.usdPerImage, img.usdPerImage, img.usdPerImage]);
  });

  test('two pictures at once cannot both pass on money for one', async () => {
    const budget = new RunBudget(img.usdPerImage * 1.5);
    const c = createModelClient({ config, trace: sink().s, imageImpl: async () => ({ png: Buffer.from('x') }) });
    const r = await Promise.allSettled([c.image({ ...call, budget }, ask), c.image({ ...call, budget }, ask)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect((r[1] as PromiseRejectedResult).reason).toBeInstanceOf(BudgetExceededError);
  });

  test('two branches, each on its own scope of the run budget, cannot both pass either', async () => {
    const budget = new RunBudget(img.usdPerImage * 1.5);
    const c = createModelClient({ config, trace: sink().s, imageImpl: async () => ({ png: Buffer.from('x') }) });
    const r = await Promise.allSettled([c.image({ ...call, budget: budget.scope() }, ask), c.image({ ...call, budget: budget.scope() }, ask)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
  });

  test('a picture that timed out is not asked for again', async () => {
    let n = 0;
    const c = createModelClient({ config, trace: sink().s, imageImpl: async () => { n++; throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); } });
    await expect(c.image(call, ask)).rejects.toBeInstanceOf(ModelUnavailableError);
    expect(n).toBe(1);
  });

  test('openAiImage posts the request and reads the picture and its usage; an HTTP error keeps its status', async () => {
    const sent: { url: string; init: RequestInit }[] = [];
    const answer = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { sent.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
    const req = { model: 'm', prompt: 'a key', size: '1024x1024' as const, quality: 'medium' as const, timeoutMs: 1000 };
    const r = await openAiImage('key', answer(200, { data: [{ b64_json: Buffer.from('png').toString('base64') }], usage: { input_tokens: 5, output_tokens: 9 } }))(req);
    expect(r).toEqual({ png: Buffer.from('png'), usage: { input: 5, output: 9 } });
    expect(sent[0]!.url).toBe(IMAGES_URL);
    expect(JSON.parse(String(sent[0]!.init.body))).toEqual({ model: 'm', prompt: 'a key', size: '1024x1024', quality: 'medium', n: 1, output_format: 'png' });
    await expect(openAiImage('key', answer(429, { error: { message: 'slow down' } }))(req)).rejects.toMatchObject({ status: 429, message: 'slow down' });
    await expect(openAiImage('key', answer(200, { data: [] }))(req)).rejects.toThrow('held no picture');
  });
});
