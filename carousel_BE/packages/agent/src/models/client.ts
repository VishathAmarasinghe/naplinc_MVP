import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage, type AIMessage, type BaseMessage } from '@langchain/core/messages';
import { tool } from '@langchain/core/tools';
import { toJsonSchema } from '@langchain/core/utils/json_schema';
import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import type { z } from 'zod';
import { IMAGE_SIZES, LONG_STEP_TIMEOUT_RETRIES, LOST_CONNECTION_WAIT_MS, MODEL_RETRIES, MODEL_TIMEOUT_MS, type CostEntry, type ImageAspect, type ModelsConfig } from '@vb/schema';
import { observe, type Attributes } from '../trace/langfuse.ts';
import { callName } from '../trace/names.ts';
import type { TraceSink } from '../trace/trace.ts';
import { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget } from './budget.ts';
import { costUsd, type TierConfig, type Usage } from './cost.ts';
import { openAiImage, type ImageImpl } from './image.ts';
import { assistantMessage, chatMessages, dataUri, humanMessage, textOf, thoughtOf, toLangChain, traceText, userTraceText, type AgentMessage, type ImagePart, type Thought, type ToolCall } from './messages.ts';
import { jsonIn, openAiSearch, type FoundPage, type SearchImpl } from './search.ts';
import { OutOfCreditsError, stopIfAsked, untilStopped } from '../graph/stop.ts';
import { isLostConnection, isOutOfCredits, isRetryable, isTimeout, LOST_RETRY_MS, RETRY_DELAYS_MS, sleep } from './retry.ts';

export { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget } from './budget.ts';
export type { AgentMessage, ImagePart, Thought, ToolCall } from './messages.ts';

export type CallCtx = { runId: string; projectId: string; node: string; branch?: string; budget?: RunBudget; promptVersion: string };
export type ToolSpec = { name: string; description: string; schema: z.ZodType };
export type StepMessage = { text: string; toolCalls: ToolCall[]; thought?: Thought };

export interface ModelClient {
  /**
   * `schema` is sent to the model and must be plain (no refinements: strict outputs reject them); `check` adds validation
   * code runs on the parsed data, and its message goes through the same one repair call.
   */
  structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: ImagePart[]; check?: (data: T) => string | null }): Promise<{ data: T; cost: CostEntry }>;
  text(ctx: CallCtx, args: { system: string; user: string; onDelta?: (t: string) => void }): Promise<{ text: string; cost: CostEntry }>;
  /** `keepThought`: the answer brings the model's thinking along, readable for the trace and to send back with the next step. */
  step(ctx: CallCtx, args: { system: string; messages: AgentMessage[]; tools: ToolSpec[]; keepThought?: boolean }): Promise<{ message: StepMessage; cost: CostEntry }>;
  embed(ctx: CallCtx, texts: string[]): Promise<{ vectors: number[][]; cost: CostEntry }>;
  /** Whether search() can be used: models.json turns it on and there is a key. */
  readonly canSearch: boolean;
  /** One question answered from the web. `pages`: what the search itself returned; an address in `data` that is not among them was made up. */
  search<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string }): Promise<{ data: T; pages: FoundPage[]; cost: CostEntry }>;
  /** Whether image() can make pictures: models.json turns it on and there is a key (vb4 P3.3). */
  readonly canMakeImages: boolean;
  /** One generated picture as PNG. Refused up front when its estimated price would pass the run's cost cap. */
  image(ctx: CallCtx, args: { prompt: string; aspect: ImageAspect }): Promise<{ png: Buffer; cost: CostEntry }>;
}

/** A step's tier as the chat model gets it: the tier, the step's own effort, and its timeout (models.json, else MODEL_TIMEOUT_MS). */
export type StepTier = TierConfig & { timeoutMs: number; keepThought?: boolean };
export type ChatFactory = (tier: StepTier) => BaseChatModel;

export type ModelClientOptions = {
  config: ModelsConfig; trace: TraceSink; apiKey?: string; chatFactory?: ChatFactory;
  embedImpl?: (texts: string[]) => Promise<number[][]>;
  /** Tests make pictures without OpenAI; works whatever models.json `image.enabled` says. */
  imageImpl?: ImageImpl;
  /** Tests search without OpenAI; works whatever models.json `search.enabled` says. */
  searchImpl?: SearchImpl;
};

/** `usd`: the cost when the answer carries no token usage. */
type Attempt<R> = { output: R; raw: AIMessage | null; traceOutput: unknown; usd?: number; /** For Langfuse, when it should show more than trace.jsonl. */ shown?: unknown };
/** What Langfuse gets for a call, besides what `call` knows. */
type Shown = { input: () => unknown; name?: string; type?: 'generation' | 'embedding'; metadata?: Record<string, unknown>; parameters?: Record<string, string | number> };

const usageOf = (raw: AIMessage | null): Usage => {
  const u = raw?.usage_metadata;
  return { input: u?.input_tokens ?? 0, cachedInput: u?.input_token_details?.cache_read ?? 0, output: u?.output_tokens ?? 0 };
};
/** A call and its repair as one entry, for the caller; the budget holds them one by one. */
const addCost = (a: CostEntry, b: CostEntry): CostEntry => ({
  ...a, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, usd: Math.round((a.usd + b.usd) * 1e6) / 1e6, ms: a.ms + b.ms,
});

/** Tokens and cost for Langfuse, where every token is counted in exactly one bucket (OpenAI's input includes the cached ones). */
function usageAttributes(tier: Pick<TierConfig, 'inputPerMTok' | 'cachedInputPerMTok' | 'outputPerMTok'>, raw: AIMessage | null, usage: Usage, usd: number): Attributes {
  const cached = Math.min(usage.cachedInput, usage.input);
  const reasoning = Math.min(raw?.usage_metadata?.output_token_details?.reasoning ?? 0, usage.output);
  const tokens = { input: usage.input - cached, input_cached_tokens: cached, output: usage.output - reasoning, output_reasoning_tokens: reasoning };
  if (!usage.input && !usage.output) return { costDetails: { total: usd } };
  return {
    usageDetails: { ...tokens, total: usage.input + usage.output },
    costDetails: {
      input: (tokens.input * tier.inputPerMTok) / 1e6, input_cached_tokens: (cached * tier.cachedInputPerMTok) / 1e6,
      output: (tokens.output * tier.outputPerMTok) / 1e6, output_reasoning_tokens: (reasoning * tier.outputPerMTok) / 1e6, total: usd,
    },
  };
}

function issueText(error: z.ZodError): string {
  return error.issues.slice(0, 5).map((i) => `${i.path.length ? i.path.join('.') + ': ' : ''}${i.message}`).join('; ');
}

function defaultChat(tier: StepTier, apiKey?: string): BaseChatModel {
  return new ChatOpenAI({
    model: tier.model,
    apiKey,
    timeout: tier.timeoutMs,
    maxRetries: 0,
    // Responses API: current models accept function tools together with a reasoning effort only there.
    useResponsesApi: true,
    ...(tier.reasoningEffort ? { reasoning: { effort: tier.reasoningEffort, ...(tier.keepThought ? { summary: 'auto' as const } : {}) } } : {}),
    // The conversation is ours to keep, also over a pause of weeks: OpenAI stores nothing and hands the thinking out encrypted.
    ...(tier.keepThought ? { zdrEnabled: true } : {}),
  });
}

/** The JSON schema of an answer, without the dialect line the API has no use for. */
function plainSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _dialect, ...rest } = toJsonSchema(schema) as Record<string, unknown>;
  return rest;
}

export function createModelClient(opts: ModelClientOptions): ModelClient {
  const { config, trace } = opts;
  const chats = new Map<string, BaseChatModel>();

  const tierFor = (node: string): StepTier => {
    const step = config.nodes[node];
    if (!step) throw new Error(`Unknown model node "${node}": add it to workspace/models.json`);
    if (typeof step === 'string') return { ...config.tiers[step], timeoutMs: MODEL_TIMEOUT_MS };
    const tier = config.tiers[step.tier];
    return { ...tier, reasoningEffort: step.effort ?? tier.reasoningEffort, timeoutMs: step.timeoutMs ?? MODEL_TIMEOUT_MS };
  };
  /** One chat model per model, effort and timeout: steps that share all three share the client (and its connections). */
  const chatFor = (tier: StepTier): BaseChatModel => {
    const key = `${tier.model}|${tier.reasoningEffort ?? ''}|${tier.timeoutMs}|${tier.keepThought ?? ''}`;
    let c = chats.get(key);
    if (!c) {
      c = opts.chatFactory ? opts.chatFactory(tier) : defaultChat(tier, opts.apiKey);
      chats.set(key, c);
    }
    return c;
  };
  const guard = (ctx: CallCtx) => {
    if (ctx.budget?.exceeded) throw new BudgetExceededError(`Cost cap of $${ctx.budget.capUsd} reached`);
  };

  /**
   * One model call with retries; every attempt is traced. 429, 5xx and timeouts are retried MODEL_RETRIES times, except
   * that a step with a longer timeout than the default retries a timeout only LONG_STEP_TIMEOUT_RETRIES times, or
   * `timeoutRetries` times when given. A lost connection does not count as a try: it is waited out for LOST_CONNECTION_WAIT_MS.
   */
  async function call<R>(ctx: CallCtx, tier: TierConfig & { timeoutMs?: number; timeoutRetries?: number }, system: string, user: string, shown: Shown, fn: (signal?: AbortSignal) => Promise<Attempt<R>>): Promise<{ output: R; usage: Usage; usd: number; ms: number }> {
    // Counted apart: a server error must not use up the one retry of a slow answer (paid run C2, 2026-12-24).
    const tries = { slow: 0, failed: 0 };
    let lostSince: number | null = null;
    for (let attempt = 0; ; attempt++) {
      stopIfAsked(ctx.runId);
      const started = Date.now();
      try {
        const r = await observe(shown.name ?? callName(ctx.node), shown.type ?? 'generation', () => ({
          model: tier.model, input: shown.input(),
          modelParameters: { ...(tier.reasoningEffort ? { reasoningEffort: tier.reasoningEffort } : {}), ...shown.parameters },
          metadata: { node: ctx.node, promptVersion: ctx.promptVersion, attempt: attempt + 1, ...(ctx.branch ? { concept: ctx.branch } : {}), ...shown.metadata },
        }), async (o) => {
          const out = await untilStopped(ctx.runId, fn);
          o.update(() => {
            const u = usageOf(out.raw);
            return { output: out.shown ?? out.traceOutput, ...usageAttributes(tier, out.raw, u, out.usd ?? costUsd(tier, u)) };
          });
          return out;
        });
        const usage = usageOf(r.raw);
        const ms = Date.now() - started;
        const usd = r.usd ?? costUsd(tier, usage);
        await trace.write(ctx.projectId, ctx.runId, {
          at: new Date().toISOString(), node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), promptVersion: ctx.promptVersion,
          model: tier.model, system, user, output: r.traceOutput, inputTokens: usage.input, cachedInputTokens: usage.cachedInput,
          outputTokens: usage.output, usd, ms, attempt: attempt + 1,
        });
        return { output: r.output, usage, usd, ms };
      } catch (err) {
        const ms = Date.now() - started;
        await trace.write(ctx.projectId, ctx.runId, {
          at: new Date().toISOString(), node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), promptVersion: ctx.promptVersion,
          model: tier.model, system, user, output: null, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: 0, ms,
          error: (err as Error).message, attempt: attempt + 1, ...(isTimeout(err) ? { timeout: true as const } : {}),
        });
        stopIfAsked(ctx.runId);
        if (isOutOfCredits(err)) throw new OutOfCreditsError(ctx.runId);
        if (!isRetryable(err)) throw err;
        // Not for a picture (`timeoutRetries`): it may be paid already.
        if (tier.timeoutRetries === undefined && isLostConnection(err, ms, tier.timeoutMs ?? MODEL_TIMEOUT_MS)) {
          lostSince ??= Date.now();
          if (Date.now() - lostSince >= LOST_CONNECTION_WAIT_MS) throw new ModelUnavailableError(`No connection to the model for ${Math.round((Date.now() - lostSince) / 1000)} s: ${(err as Error).message}`);
          await sleep(LOST_RETRY_MS);
          continue;
        }
        lostSince = null;
        const retries = isTimeout(err) && tier.timeoutRetries !== undefined ? tier.timeoutRetries : isTimeout(err) && (tier.timeoutMs ?? MODEL_TIMEOUT_MS) > MODEL_TIMEOUT_MS ? LONG_STEP_TIMEOUT_RETRIES : MODEL_RETRIES;
        const kind = isTimeout(err) ? 'slow' : 'failed';
        if (tries[kind] >= retries) throw new ModelUnavailableError(`The model did not respond after ${attempt + 1} attempts: ${(err as Error).message}`);
        await sleep(RETRY_DELAYS_MS[Math.min(tries[kind]++, RETRY_DELAYS_MS.length - 1)]!);
      }
    }
  }

  const costEntry = (ctx: CallCtx, tier: TierConfig, usage: Usage, ms: number): CostEntry => ({
    node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), model: tier.model,
    inputTokens: usage.input, outputTokens: usage.output, usd: costUsd(tier, usage), ms,
  });
  /** Charges a paid call as soon as it returned, so what happens to its answer cannot lose the cost. */
  const settle = (ctx: CallCtx, cost: CostEntry) => { ctx.budget?.add(cost); return cost; };

  const img = config.image;
  const makeImage = opts.imageImpl ?? (img?.enabled && !opts.chatFactory && opts.apiKey ? openAiImage(opts.apiKey) : undefined);
  /** Pictures being made, per budget, at their estimated price: two at once cannot both pass on the same remaining money. */
  const reserved = new WeakMap<RunBudget, number>();

  const web = config.search;
  const searchWeb = opts.searchImpl ?? (web?.enabled && !opts.chatFactory && opts.apiKey ? openAiSearch(opts.apiKey) : undefined);

  return {
    canSearch: !!web && !!searchWeb,

    async search<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string }) {
      if (!web || !searchWeb) throw new Error('Web search is off (models.json "search")');
      const tier = tierFor(ctx.node);
      guard(ctx);
      const r = await call(ctx, tier, args.system, args.user, {
        input: () => chatMessages(args.system, [{ role: 'user', text: args.user, images: [] }]), metadata: { schema: args.schemaName }, parameters: { contextSize: web.contextSize, maxCalls: web.maxCalls },
      }, async () => {
        const a = await searchWeb({
          model: tier.model, ...(tier.reasoningEffort ? { effort: tier.reasoningEffort } : {}), system: args.system, user: args.user, schemaName: args.schemaName,
          schema: plainSchema(args.schema), contextSize: web.contextSize, maxCalls: web.maxCalls, timeoutMs: tier.timeoutMs,
        });
        const raw = { usage_metadata: { input_tokens: a.usage?.input ?? 0, output_tokens: a.usage?.output ?? 0, total_tokens: (a.usage?.input ?? 0) + (a.usage?.output ?? 0), input_token_details: { cache_read: a.usage?.cachedInput ?? 0 } } } as unknown as AIMessage;
        const data = jsonIn(a.text);
        return { output: { data, pages: a.pages }, raw, usd: Math.round((costUsd(tier, usageOf(raw)) + a.calls * web.usdPerCall) * 1e6) / 1e6, traceOutput: { answer: data ?? a.text, pages: a.pages, searches: a.calls } };
      });
      // Charged before the answer is looked at: a search is paid for whatever it brought.
      const cost = settle(ctx, { ...costEntry(ctx, tier, r.usage, r.ms), usd: r.usd });
      const parsed = args.schema.safeParse(r.output.data);
      if (!parsed.success) throw new ModelOutputError(`${ctx.node}: the answer did not match ${args.schemaName}: ${issueText(parsed.error)}`);
      return { data: parsed.data, pages: r.output.pages, cost };
    },

    canMakeImages: !!img && !!makeImage,

    async image(ctx, { prompt, aspect }) {
      if (!img || !makeImage) throw new Error('Image generation is off (models.json "image")');
      guard(ctx);
      // The run's own budget: branches hold money on different scopes of it.
      const budget = ctx.budget?.run;
      const held = budget ? reserved.get(budget) ?? 0 : 0;
      if (budget && budget.totalUsd + held + img.usdPerImage > budget.capUsd) throw new BudgetExceededError(`A picture (about $${img.usdPerImage}) would pass the cost cap of $${budget.capUsd}`);
      if (budget) reserved.set(budget, held + img.usdPerImage);
      try {
        // Slow and paid even when we stop waiting: a picture that timed out is not asked for again.
        const tier = { provider: img.provider, model: img.model, inputPerMTok: img.inputPerMTok, cachedInputPerMTok: img.inputPerMTok, outputPerMTok: img.outputPerMTok, timeoutMs: img.timeoutMs, timeoutRetries: 0 };
        const size = IMAGE_SIZES[aspect];
        const r = await call(ctx, tier, '', prompt, { input: () => prompt, parameters: { size, quality: img.quality } }, async () => {
          const { png, usage } = await makeImage({ model: img.model, prompt, size, quality: img.quality, timeoutMs: img.timeoutMs });
          const raw = usage ? ({ usage_metadata: { input_tokens: usage.input, output_tokens: usage.output, total_tokens: usage.input + usage.output } } as unknown as AIMessage) : null;
          return { output: png, raw, traceOutput: { size, quality: img.quality, bytes: png.length }, shown: dataUri(png), ...(usage ? {} : { usd: img.usdPerImage }) };
        });
        return { png: r.output, cost: settle(ctx, { ...costEntry(ctx, tier, r.usage, r.ms), usd: r.usd }) };
      } finally {
        if (budget) reserved.set(budget, reserved.get(budget)! - img.usdPerImage);
      }
    },

    async structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: ImagePart[]; check?: (data: T) => string | null }) {
      const tier = tierFor(ctx.node);
      guard(ctx);
      const runnable = chatFor(tier).withStructuredOutput(args.schema as z.ZodType<Record<string, unknown>>, {
        name: args.schemaName, method: 'jsonSchema', strict: true, includeRaw: true,
      });
      const ask = async (user: string, repairOf?: string) => {
        const r = await call(ctx, tier, args.system, userTraceText(user, args.images), {
          input: () => chatMessages(args.system, [{ role: 'user', text: user, images: args.images ?? [] }]),
          metadata: { schema: args.schemaName, ...(repairOf ? { repairOf } : {}) },
        }, async () => {
          const res = (await runnable.invoke([new SystemMessage(args.system), humanMessage(user, args.images)])) as { raw: AIMessage; parsed: unknown };
          return { output: res.parsed, raw: res.raw, traceOutput: res.parsed ?? textOf(res.raw.content) };
        });
        return { output: r.output, cost: settle(ctx, costEntry(ctx, tier, r.usage, r.ms)) };
      };
      const check = (parsed: unknown) => {
        if (parsed === null || parsed === undefined) return { ok: false as const, error: 'The output was not valid JSON.' };
        const r = args.schema.safeParse(parsed);
        if (!r.success) return { ok: false as const, error: issueText(r.error) };
        const problem = args.check?.(r.data);
        return problem ? { ok: false as const, error: problem } : { ok: true as const, data: r.data };
      };

      const first = await ask(args.user);
      let { cost } = first;
      let verdict = check(first.output);
      if (!verdict.ok) {
        guard(ctx);
        const repair = await ask(`${args.user}\n\nYour previous output was invalid: ${verdict.error}\nReturn output that matches the schema exactly.`, verdict.error);
        cost = addCost(cost, repair.cost);
        verdict = check(repair.output);
      }
      if (!verdict.ok) throw new ModelOutputError(`${ctx.node}: output did not match ${args.schemaName} after one repair: ${verdict.error}`);
      return { data: verdict.data, cost };
    },

    async text(ctx, args) {
      const tier = tierFor(ctx.node);
      guard(ctx);
      const chat = chatFor(tier);
      const messages: BaseMessage[] = [new SystemMessage(args.system), new HumanMessage(args.user)];
      const r = await call(ctx, tier, args.system, args.user, { input: () => chatMessages(args.system, [{ role: 'user', text: args.user, images: [] }]) }, async () => {
        if (!args.onDelta) {
          const raw = (await chat.invoke(messages)) as AIMessage;
          return { output: textOf(raw.content), raw, traceOutput: textOf(raw.content) };
        }
        let text = '';
        let last: AIMessage | null = null;
        for await (const chunk of await chat.stream(messages)) {
          const t = textOf(chunk.content);
          if (t) { text += t; args.onDelta(t); }
          if (chunk.usage_metadata) last = chunk as unknown as AIMessage;
        }
        return { output: text, raw: last, traceOutput: text };
      });
      return { text: r.output, cost: settle(ctx, costEntry(ctx, tier, r.usage, r.ms)) };
    },

    async step(ctx, args) {
      const tier: StepTier = { ...tierFor(ctx.node), ...(args.keepThought ? { keepThought: true } : {}) };
      guard(ctx);
      const chat = chatFor(tier);
      const runnable = args.tools.length
        ? chat.bindTools!(
          args.tools.map((t) => tool(async () => '', { name: t.name, description: t.description, schema: t.schema as z.ZodObject<z.ZodRawShape> })),
          { strict: true, parallel_tool_calls: false, ...(args.keepThought ? { include: ['reasoning.encrypted_content'] } : {}) } as Record<string, unknown>,
        )
        : chat;
      const r = await call(ctx, tier, args.system, traceText(args.messages), {
        input: () => chatMessages(args.system, args.messages),
        metadata: { tools: args.tools.map((t) => ({ name: t.name, description: t.description, parameters: toJsonSchema(t.schema) })) },
      }, async (signal) => {
        const raw = (await runnable.invoke(toLangChain(args.system, args.messages), signal ? { signal } : undefined)) as AIMessage;
        const calls: ToolCall[] = (raw.tool_calls ?? []).map((c, i) => ({ id: c.id ?? `call_${i + 1}`, name: c.name, args: c.args }));
        for (const bad of raw.invalid_tool_calls ?? []) {
          let parsed: unknown = bad.args;
          try { parsed = JSON.parse(bad.args ?? ''); } catch { /* keep the raw string; the loop reports it as invalid */ }
          calls.push({ id: bad.id ?? `call_${calls.length + 1}`, name: bad.name ?? '', args: parsed });
        }
        const message: StepMessage = { text: textOf(raw.content), toolCalls: calls };
        const thought = args.keepThought ? thoughtOf(raw) : undefined;
        const full: StepMessage = thought ? { ...message, thought } : message;
        return { output: full, raw, traceOutput: thought?.summary ? { ...message, thinking: thought.summary } : message, shown: assistantMessage(full) };
      });
      return { message: r.output, cost: settle(ctx, costEntry(ctx, tier, r.usage, r.ms)) };
    },

    async embed(ctx, texts) {
      guard(ctx);
      const emb = config.embedding;
      const impl = opts.embedImpl ?? ((t: string[]) => new OpenAIEmbeddings({ model: emb.model, apiKey: opts.apiKey, timeout: MODEL_TIMEOUT_MS, maxRetries: 0 }).embedDocuments(t));
      const pseudoTier: TierConfig = { provider: 'openai', model: emb.model, inputPerMTok: emb.inputPerMTok, cachedInputPerMTok: emb.inputPerMTok, outputPerMTok: 0 };
      // Embedding responses carry no usage here; estimate tokens at 4 characters each.
      const tokens = texts.reduce((n, t) => n + Math.ceil(t.length / 4), 0);
      const r = await call(ctx, pseudoTier, '', `${texts.length} texts`, { type: 'embedding', name: `embed-${ctx.node.replace(/_/g, '-')}`, input: () => texts }, async () => {
        const vectors = await impl(texts);
        const raw = { usage_metadata: { input_tokens: tokens, output_tokens: 0, total_tokens: tokens } } as unknown as AIMessage;
        return { output: vectors, raw, traceOutput: { count: vectors.length } };
      });
      return { vectors: r.output, cost: settle(ctx, costEntry(ctx, pseudoTier, r.usage, r.ms)) };
    },
  };
}

