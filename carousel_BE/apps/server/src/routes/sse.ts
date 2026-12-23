import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { recordingSink, type EventSink, type Runtime } from '@vb/agent';
import type { RunEvent } from '@vb/schema';

/**
 * Runs `work` detached from the response and streams its events as SSE. A closed connection only stops the writes;
 * the run finishes and its events are still recorded in runs/<runId>/events.jsonl.
 */
export function streamRun(c: Context, rt: Runtime, projectId: string, runId: string, work: (sink: EventSink) => Promise<void>, onDone: () => void) {
  const queue: RunEvent[] = [];
  let wake: (() => void) | null = null;
  let finished = false;
  const sink = recordingSink(rt.store, projectId, runId, (e) => { queue.push(e); wake?.(); });
  void work(sink)
    .catch((err) => { console.error('[run]', err); })
    .finally(async () => {
      await sink.flush();
      onDone();
      finished = true;
      wake?.();
    });
  return streamSSE(c, async (stream) => {
    let open = true;
    stream.onAbort(() => { open = false; });
    while (open) {
      while (queue.length && open) {
        try { await stream.writeSSE({ data: JSON.stringify(queue.shift()) }); } catch { open = false; }
      }
      if (finished && !queue.length) break;
      await new Promise<void>((r) => { wake = r; });
      wake = null;
    }
  });
}
