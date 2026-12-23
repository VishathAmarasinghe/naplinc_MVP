import { Hono } from 'hono';
import { z } from 'zod';
import { createRunRegistry, ENGINES, handleChatMessage, newRunId, type RunRegistry, type Runtime } from '@vb/agent';
import { assertProjectId } from '@vb/store';
import { streamRun } from './sse.ts';

const Body = z.object({
  projectId: z.string(),
  message: z.string().min(1).max(4000),
  selection: z.object({ nodeId: z.string().min(1), itemId: z.string().min(1).optional() }).strict().nullable(),
  format: z.enum(['single', 'carousel']),
  /** Check ids (@vb/schema checkId) of the problems the user clicked "Fix in chat" on. */
  problems: z.array(z.string().min(1).max(120)).max(20).optional(),
  /** Platform slug (workspace/platforms.json); an unknown one falls back to the default. */
  platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
  /** Which system makes a new design; default: the two agents for a single post. A carousel always uses the classic steps. */
  engine: z.enum(ENGINES).optional(),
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

    return streamRun(c, rt, body.projectId, runId, async (sink) => {
      sink.emit({ type: 'run_status', runId, status: 'running' });
      try { await handleChatMessage(rt, { ...body, runId }, sink); } finally { sink.emit({ type: 'run_status', runId, status: 'done' }); }
    }, () => registry.end(body.projectId, runId));
  });
}
