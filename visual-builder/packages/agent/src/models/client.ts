import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage, type AIMessage, type BaseMessage } from '@langchain/core/messages';
import { tool } from '@langchain/core/tools';
import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import type { z } from 'zod';
import { MODEL_RETRIES, MODEL_TIMEOUT_MS, type CostEntry, type ModelsConfig } from '@vb/schema';
import type { TraceSink } from '../trace/trace.ts';
import { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget } from './budget.ts';
import { costUsd, type TierConfig, type Usage } from './cost.ts';
import { humanMessage, textOf, toLangChain, traceText, userTraceText, type AgentMessage, type ImagePart, type ToolCall } from './messages.ts';
import { isRetryable, RETRY_DELAYS_MS, sleep } from './retry.ts';

export { BudgetExceededError, ModelOutputError, ModelUnavailableError, RunBudget } from './budget.ts';
export type { AgentMessage, ImagePart, ToolCall } from './messages.ts';

export type CallCtx = { runId: string; projectId: string; node: string; branch?: string; budget?: RunBudget; promptVersion: string };
export type ToolSpec = { name: string; description: string; schema: z.ZodType };
export type StepMessage = { text: string; toolCalls: ToolCall[] };

export interface ModelClient {
  /**
   * `schema` is sent to the model and must be plain (no refinements: strict outputs reject them); `check` adds validation
   * code runs on the parsed data, and its message goes through the same one repair call.
   */
  structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: ImagePart[]; check?: (data: T) => string | null }): Promise<{ data: T; cost: CostEntry }>;
  text(ctx: CallCtx, args: { system: string; user: string; onDelta?: (t: string) => void }): Promise<{ text: string; cost: CostEntry }>;
  step(ctx: CallCtx, args: { system: string; messages: AgentMessage[]; tools: ToolSpec[] }): Promise<{ message: StepMessage; cost: CostEntry }>;
  embed(ctx: CallCtx, texts: string[]): Promise<{ vectors: number[][]; cost: CostEntry }>;
}

export type ChatFactory = (tier: TierConfig) => BaseChatModel;

export type ModelClientOptions = {
  config: ModelsConfig; trace: TraceSink; apiKey?: string; chatFactory?: ChatFactory;
  embedImpl?: (texts: string[]) => Promise<number[][]>;
};

type Attempt<R> = { output: R; raw: AIMessage | null; traceOutput: unknown };

const usageOf = (raw: AIMessage | null): Usage => {
  const u = raw?.usage_metadata;
  return { input: u?.input_tokens ?? 0, cachedInput: u?.input_token_details?.cache_read ?? 0, output: u?.output_tokens ?? 0 };
};
const addUsage = (a: Usage, b: Usage): Usage => ({ input: a.input + b.input, cachedInput: a.cachedInput + b.cachedInput, output: a.output + b.output });

function issueText(error: z.ZodError): string {
  return error.issues.slice(0, 5).map((i) => `${i.path.length ? i.path.join('.') + ': ' : ''}${i.message}`).join('; ');
}

function defaultChat(tier: TierConfig, apiKey?: string): BaseChatModel {
  return new ChatOpenAI({
    model: tier.model,
    apiKey,
    timeout: MODEL_TIMEOUT_MS,
    maxRetries: 0,
    // Responses API: current models accept function tools together with a reasoning effort only there.
    useResponsesApi: true,
    ...(tier.reasoningEffort ? { reasoning: { effort: tier.reasoningEffort } } : {}),
  });
}

export function createModelClient(opts: ModelClientOptions): ModelClient {
  const { config, trace } = opts;
  const chats = new Map<string, BaseChatModel>();

  const tierFor = (node: string): TierConfig => {
    const step = config.nodes[node];
    if (!step) throw new Error(`Unknown model node "${node}": add it to workspace/models.json`);
    return typeof step === 'string' ? config.tiers[step] : { ...config.tiers[step.tier], reasoningEffort: step.effort };
  };
  const chatFor = (tier: TierConfig): BaseChatModel => {
    let c = chats.get(tier.model + '|' + (tier.reasoningEffort ?? ''));
    if (!c) {
      c = opts.chatFactory ? opts.chatFactory(tier) : defaultChat(tier, opts.apiKey);
      chats.set(tier.model + '|' + (tier.reasoningEffort ?? ''), c);
    }
    return c;
  };
  const guard = (ctx: CallCtx) => {
    if (ctx.budget?.exceeded) throw new BudgetExceededError(`Cost cap of $${ctx.budget.capUsd} reached`);
  };

  /** One model call with retries; every attempt is traced. */
  async function call<R>(ctx: CallCtx, tier: TierConfig, system: string, user: string, fn: () => Promise<Attempt<R>>): Promise<{ output: R; usage: Usage; ms: number }> {
    for (let attempt = 0; ; attempt++) {
      const started = Date.now();
      try {
        const r = await fn();
        const usage = usageOf(r.raw);
        const ms = Date.now() - started;
        await trace.write(ctx.projectId, ctx.runId, {
          at: new Date().toISOString(), node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), promptVersion: ctx.promptVersion,
          model: tier.model, system, user, output: r.traceOutput, inputTokens: usage.input, cachedInputTokens: usage.cachedInput,
          outputTokens: usage.output, usd: costUsd(tier, usage), ms, attempt: attempt + 1,
        });
        return { output: r.output, usage, ms };
      } catch (err) {
        const ms = Date.now() - started;
        await trace.write(ctx.projectId, ctx.runId, {
          at: new Date().toISOString(), node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), promptVersion: ctx.promptVersion,
          model: tier.model, system, user, output: null, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: 0, ms,
          error: (err as Error).message, attempt: attempt + 1,
        });
        if (!isRetryable(err)) throw err;
        if (attempt >= MODEL_RETRIES) throw new ModelUnavailableError(`The model did not respond after ${attempt + 1} attempts: ${(err as Error).message}`);
        await sleep(RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]!);
      }
    }
  }

  const costEntry = (ctx: CallCtx, tier: TierConfig, usage: Usage, ms: number): CostEntry => ({
    node: ctx.node, ...(ctx.branch ? { branch: ctx.branch } : {}), model: tier.model,
    inputTokens: usage.input, outputTokens: usage.output, usd: costUsd(tier, usage), ms,
  });
  const settle = (ctx: CallCtx, cost: CostEntry) => { ctx.budget?.add(cost); return cost; };

  return {
    async structured<T>(ctx: CallCtx, args: { schema: z.ZodType<T>; schemaName: string; system: string; user: string; images?: ImagePart[]; check?: (data: T) => string | null }) {
      const tier = tierFor(ctx.node);
      guard(ctx);
      const runnable = chatFor(tier).withStructuredOutput(args.schema as z.ZodType<Record<string, unknown>>, {
        name: args.schemaName, method: 'jsonSchema', strict: true, includeRaw: true,
      });
      const ask = async (user: string) => call(ctx, tier, args.system, userTraceText(user, args.images), async () => {
        const res = (await runnable.invoke([new SystemMessage(args.system), humanMessage(user, args.images)])) as { raw: AIMessage; parsed: unknown };
        return { output: res.parsed, raw: res.raw, traceOutput: res.parsed ?? textOf(res.raw.content) };
      });
      const check = (parsed: unknown) => {
        if (parsed === null || parsed === undefined) return { ok: false as const, error: 'The output was not valid JSON.' };
        const r = args.schema.safeParse(parsed);
        if (!r.success) return { ok: false as const, error: issueText(r.error) };
        const problem = args.check?.(r.data);
        return problem ? { ok: false as const, error: problem } : { ok: true as const, data: r.data };
      };

      const first = await ask(args.user);
      let usage = first.usage;
      let ms = first.ms;
      let verdict = check(first.output);
      if (!verdict.ok) {
        guard(ctx);
        const repair = await ask(`${args.user}\n\nYour previous output was invalid: ${verdict.error}\nReturn output that matches the schema exactly.`);
        usage = addUsage(usage, repair.usage);
        ms += repair.ms;
        verdict = check(repair.output);
      }
      const cost = settle(ctx, costEntry(ctx, tier, usage, ms));
      if (!verdict.ok) throw new ModelOutputError(`${ctx.node}: output did not match ${args.schemaName} after one repair: ${verdict.error}`);
      return { data: verdict.data, cost };
    },

    async text(ctx, args) {
      const tier = tierFor(ctx.node);
      guard(ctx);
      const chat = chatFor(tier);
      const messages: BaseMessage[] = [new SystemMessage(args.system), new HumanMessage(args.user)];
      const r = await call(ctx, tier, args.system, args.user, async () => {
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
      const tier = tierFor(ctx.node);
      guard(ctx);
      const chat = chatFor(tier);
      const runnable = args.tools.length
        ? chat.bindTools!(
          args.tools.map((t) => tool(async () => '', { name: t.name, description: t.description, schema: t.schema as z.ZodObject<z.ZodRawShape> })),
          { strict: true, parallel_tool_calls: false } as Record<string, unknown>,
        )
        : chat;
      const r = await call(ctx, tier, args.system, traceText(args.messages), async () => {
        const raw = (await runnable.invoke(toLangChain(args.system, args.messages))) as AIMessage;
        const calls: ToolCall[] = (raw.tool_calls ?? []).map((c, i) => ({ id: c.id ?? `call_${i + 1}`, name: c.name, args: c.args }));
        for (const bad of raw.invalid_tool_calls ?? []) {
          let parsed: unknown = bad.args;
          try { parsed = JSON.parse(bad.args ?? ''); } catch { /* keep the raw string; the loop reports it as invalid */ }
          calls.push({ id: bad.id ?? `call_${calls.length + 1}`, name: bad.name ?? '', args: parsed });
        }
        const message: StepMessage = { text: textOf(raw.content), toolCalls: calls };
        return { output: message, raw, traceOutput: message };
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
      const r = await call(ctx, pseudoTier, '', `${texts.length} texts`, async () => {
        const vectors = await impl(texts);
        const raw = { usage_metadata: { input_tokens: tokens, output_tokens: 0, total_tokens: tokens } } as unknown as AIMessage;
        return { output: vectors, raw, traceOutput: { count: vectors.length } };
      });
      return { vectors: r.output, cost: settle(ctx, costEntry(ctx, pseudoTier, r.usage, r.ms)) };
    },
  };
}

