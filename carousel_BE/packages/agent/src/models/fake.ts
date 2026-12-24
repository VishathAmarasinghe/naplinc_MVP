import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, type BaseMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import { RunnableLambda } from '@langchain/core/runnables';

/** A queued model turn that calls tools. */
export class FakeToolTurn {
  constructor(readonly calls: { name: string; args: unknown }[], readonly text = '', readonly thinking = '') {}
}

export type FakeResponse = string | object | Error | FakeToolTurn;
/** Answers a request by its content (parallel branches); undefined falls through to the queue. */
export type FakeRoute = (messages: BaseMessage[]) => FakeResponse | undefined;

/**
 * A chat model for tests: returns the queued responses in order and records every prompt in `calls`.
 * Strings are text replies, objects are JSON replies, Errors are thrown, FakeToolTurns become tool calls.
 */
export class FakeChatModel extends BaseChatModel {
  readonly calls: BaseMessage[][] = [];
  boundTools: unknown[] | null = null;
  boundKwargs: Record<string, unknown> | null = null;
  private queue: FakeResponse[];
  private nextCallId = 1;
  private usage: { input: number; cachedInput: number; output: number };
  private route: FakeRoute | undefined;
  private delay: ((messages: BaseMessage[]) => number) | undefined;

  /** `delay`: milliseconds to wait before answering a request (e2e: a polish slow enough to stop by hand). */
  constructor(responses: FakeResponse[], opts: { usage?: { input: number; cachedInput: number; output: number }; route?: FakeRoute; delay?: (messages: BaseMessage[]) => number } = {}) {
    super({});
    this.queue = [...responses];
    this.delay = opts.delay;
    this.route = opts.route;
    this.usage = opts.usage ?? { input: 100, cachedInput: 0, output: 20 };
  }

  _llmType(): string { return 'fake'; }

  get remaining(): number { return this.queue.length; }

  private nextMessage(messages: BaseMessage[]): AIMessage {
    this.calls.push(messages);
    const routed = this.route?.(messages);
    if (routed === undefined && !this.queue.length) throw new Error('FakeChatModel: no more queued responses');
    const r = routed ?? this.queue.shift()!;
    if (r instanceof Error) throw r;
    const usage_metadata = {
      input_tokens: this.usage.input, output_tokens: this.usage.output, total_tokens: this.usage.input + this.usage.output,
      input_token_details: { cache_read: this.usage.cachedInput },
    };
    if (r instanceof FakeToolTurn) {
      const tool_calls = r.calls.map((c) => ({ id: `call_${this.nextCallId++}`, name: c.name, args: c.args as Record<string, unknown>, type: 'tool_call' as const }));
      return new AIMessage({
        content: r.text, tool_calls, usage_metadata,
        ...(r.thinking ? { response_metadata: { output: [
          { type: 'reasoning', id: `rs_${tool_calls[0]?.id}`, summary: [{ type: 'summary_text', text: r.thinking }], encrypted_content: `sealed:${r.thinking}` },
          ...tool_calls.map((c) => ({ type: 'function_call', call_id: c.id, name: c.name, arguments: JSON.stringify(c.args) })),
        ] } } : {}),
      });
    }
    return new AIMessage({ content: typeof r === 'string' ? r : JSON.stringify(r), usage_metadata });
  }

  private async wait(messages: BaseMessage[]): Promise<void> {
    const ms = this.delay?.(messages) ?? 0;
    if (ms > 0) await new Promise((r) => setTimeout(r, ms));
  }

  async _generate(messages: BaseMessage[]): Promise<ChatResult> {
    await this.wait(messages);
    const message = this.nextMessage(messages);
    return { generations: [{ text: typeof message.content === 'string' ? message.content : '', message }] };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override bindTools(tools: unknown[], kwargs?: Record<string, unknown>): any {
    this.boundTools = tools;
    this.boundKwargs = kwargs ?? {};
    return this;
  }

  /** Mirrors includeRaw: { raw, parsed } with parsed null when the reply is not JSON; validation is the caller's job. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override withStructuredOutput(): any {
    return RunnableLambda.from(async (input: BaseMessage[]) => {
      await this.wait(input);
      const raw = this.nextMessage(input);
      let parsed: unknown = null;
      try { parsed = JSON.parse(String(raw.content)); } catch { parsed = null; }
      return { raw, parsed };
    });
  }
}
