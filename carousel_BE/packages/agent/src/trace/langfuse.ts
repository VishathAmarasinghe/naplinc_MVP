import { LangfuseSpanProcessor } from '@langfuse/otel';
import { propagateAttributes, startActiveObservation, startObservation, type LangfuseGenerationAttributes, type LangfuseObservationType } from '@langfuse/tracing';
import { isGraphInterrupt } from '@langchain/langgraph';
import { context, propagation, trace } from '@opentelemetry/api';
import type { SpanExporter } from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';

/**
 * Langfuse tracing (optional). Off until startLangfuse() finds keys, and then every helper here is a plain call. The
 * run's own trace.jsonl is written either way. A tracing problem never fails a run.
 */

export const LANGFUSE_DEFAULT_URL = 'https://cloud.langfuse.com';
const STOP_TIMEOUT_MS = 5000;

let provider: NodeTracerProvider | null = null;

export type LangfuseStatus = { on: true; baseUrl: string } | { on: false; reason: string };

/** Turns tracing on when both keys are set. `exporter` replaces the network in tests. */
export function startLangfuse(env: Record<string, string | undefined> = process.env, opts: { exporter?: SpanExporter } = {}): LangfuseStatus {
  const { LANGFUSE_PUBLIC_KEY: publicKey, LANGFUSE_SECRET_KEY: secretKey } = env;
  const baseUrl = env.LANGFUSE_BASE_URL || LANGFUSE_DEFAULT_URL;
  if (env.LANGFUSE_TRACING_ENABLED === 'false') return { on: false, reason: 'LANGFUSE_TRACING_ENABLED is false' };
  if (!publicKey && !secretKey) return { on: false, reason: 'no LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY' };
  if (!publicKey || !secretKey) return { on: false, reason: `${publicKey ? 'LANGFUSE_SECRET_KEY' : 'LANGFUSE_PUBLIC_KEY'} is missing` };
  if (provider) return { on: true, baseUrl };
  provider = new NodeTracerProvider({
    spanProcessors: [new LangfuseSpanProcessor({
      publicKey, secretKey, baseUrl, environment: env.LANGFUSE_TRACING_ENVIRONMENT || 'development',
      ...(opts.exporter ? { exporter: opts.exporter, mediaUploadEnabled: false } : {}),
    })],
  });
  provider.register();
  return { on: true, baseUrl };
}

/** Asks Langfuse whether the keys work, because the exporter itself fails quietly. Null when they do. */
export async function checkLangfuse(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const baseUrl = (env.LANGFUSE_BASE_URL || LANGFUSE_DEFAULT_URL).replace(/\/+$/, '');
  try {
    const res = await fetchImpl(`${baseUrl}/api/public/projects`, {
      headers: { authorization: `Basic ${Buffer.from(`${env.LANGFUSE_PUBLIC_KEY}:${env.LANGFUSE_SECRET_KEY}`).toString('base64')}` },
      signal: AbortSignal.timeout(STOP_TIMEOUT_MS),
    });
    if (res.ok) return null;
    return res.status === 401 || res.status === 403
      ? `${baseUrl} refused the keys (${res.status}): check them, and that LANGFUSE_BASE_URL is the region of your project`
      : `${baseUrl} answered ${res.status}`;
  } catch (err) {
    return `could not reach ${baseUrl}: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/** Sends what is still buffered and turns tracing off. Call before the process ends. Never throws and never hangs. */
export async function stopLangfuse(): Promise<void> {
  const p = provider;
  provider = null;
  if (!p) return;
  // The global registration goes too, or a later startLangfuse() would keep writing to this closed provider.
  trace.disable();
  context.disable();
  propagation.disable();
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    p.shutdown().catch((e: unknown) => console.warn('[langfuse]', e instanceof Error ? e.message : e)),
    new Promise<void>((done) => { timer = setTimeout(done, STOP_TIMEOUT_MS); }),
  ]);
  clearTimeout(timer);
}

export type Attributes = LangfuseGenerationAttributes;
/** Attributes are given as functions so that nothing is built while tracing is off. */
export type Observation = { update(attrs: () => Attributes): void };
const OFF: Observation = { update() {} };

/** Where an observation is, so that a later part of the same run, also in another process, can go under it. */
export type TraceRef = { traceId: string; spanId: string };
const parentOf = (ref: TraceRef) => ({ traceId: ref.traceId, spanId: ref.spanId, traceFlags: 1, isRemote: true });

/** The active observation; null while tracing is off. */
export function activeTrace(): TraceRef | null {
  const c = provider ? trace.getActiveSpan()?.spanContext() : undefined;
  return c ? { traceId: c.traceId, spanId: c.spanId } : null;
}

/**
 * Runs `fn` as one observation, nested under the one that is active, or under `parent`. An error is recorded and thrown
 * on; a graph that pauses for the user is no error.
 */
export async function observe<T>(name: string, type: LangfuseObservationType, attrs: () => Attributes, fn: (o: Observation) => Promise<T>, parent?: TraceRef): Promise<T> {
  if (!provider) return fn(OFF);
  let paused: unknown;
  const out = await startActiveObservation(name, async (span) => {
    const o: Observation = {
      update(next) {
        try { span.update(next() as never); } catch (e) { console.warn('[langfuse]', e instanceof Error ? e.message : e); }
      },
    };
    o.update(attrs);
    try {
      return await fn(o);
    } catch (err) {
      if (isGraphInterrupt(err)) {
        // Thrown on outside: an error that leaves the observation marks it as failed.
        o.update(() => ({ output: { waitsForTheUser: err.interrupts.map((i) => i.value) } }));
        paused = err;
        return undefined as T;
      }
      o.update(() => ({ level: 'ERROR', statusMessage: err instanceof Error ? err.message : String(err) }));
      throw err;
    }
  }, { asType: type as 'span', ...(parent ? { parentSpanContext: parentOf(parent) } : {}) }) as T;
  if (paused) throw paused;
  return out;
}

/** What groups traces: the project is the session, so a post's generation, edits and exports read as one story. */
export type TraceScope = { projectId: string; runId?: string; tags?: string[] };

const traceAttributes = (scope: TraceScope) => ({
  sessionId: scope.projectId, ...(scope.tags?.length ? { tags: scope.tags } : {}), ...(scope.runId ? { metadata: { runId: scope.runId } } : {}),
});

/** An observation that starts a trace (or nests, when called inside one), with its session, tags and run id. */
export async function observeRun<T>(name: string, type: LangfuseObservationType, scope: TraceScope, attrs: () => Attributes, fn: (o: Observation) => Promise<T>, parent?: TraceRef): Promise<T> {
  if (!provider) return fn(OFF);
  return propagateAttributes(
    traceAttributes(scope),
    () => observe(name, type, attrs, fn, parent),
  );
}

/** Something that happened at one moment, such as an answer of the user, under `parent`. */
export function traceEvent(name: string, scope: TraceScope, attrs: () => Attributes, parent: TraceRef): void {
  if (!provider) return;
  try {
    propagateAttributes(traceAttributes(scope), () => { startObservation(name, attrs() as never, { asType: 'event', parentSpanContext: parentOf(parent) }); });
  } catch (e) { console.warn('[langfuse]', e instanceof Error ? e.message : e); }
}

/** A state value for a step's output: raw bytes become their size, so a picture is never dumped as numbers. */
export function readable(value: unknown): unknown {
  if (Buffer.isBuffer(value)) return `[${value.length} bytes]`;
  if (Array.isArray(value)) return value.map(readable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, readable(v)]));
  return value;
}
