import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { createRunRegistry, handleChatMessage, newRunId, recordingSink, type RunRegistry, type Runtime } from '@vb/agent';
import type { RunEvent } from '@vb/schema';
import { assertProjectId } from '@vb/store';

const Body = z.object({
  projectId: z.string(),
  message: z.string().min(1).max(4000),
  selection: z.object({ nodeId: z.string().min(1), itemId: z.string().min(1).optional() }).strict().nullable(),
  format: z.enum(['single', 'carousel']),
}).strict();

/** POST /chat: one run per project at a time; events stream as SSE and the run finishes even if the client leaves. */
export function chatRoutes(rt: Runtime, registry: RunRegistry = createRunRegistry()): Hono {
  return new Hono().post('/chat', async (c) => {
    const body = Body.parse(await c.req.json());
    assertProjectId(body.projectId);
    await rt.store.getProject(body.projectId);
    const active = registry.active(body.projectId);
    if (active) return c.json({ error: 'busy', runId: active }, 409);
    const runId = newRunId();
    registry.begin(body.projectId, runId, 'chat');

    const queue: RunEvent[] = [];
    let wake: (() => void) | null = null;
    let finished = false;
    const sink = recordingSink(rt.store, body.projectId, runId, (e) => { queue.push(e); wake?.(); });
    sink.emit({ type: 'run_status', runId, status: 'running' });
    // The run is not tied to the response: a closed connection only stops the writes.
    void handleChatMessage(rt, { ...body, runId }, sink)
      .finally(async () => {
        sink.emit({ type: 'run_status', runId, status: 'done' });
        await sink.flush();
        registry.end(body.projectId, runId);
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
  });
}
