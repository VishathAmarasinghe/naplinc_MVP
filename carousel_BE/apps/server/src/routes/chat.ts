import { Hono } from 'hono';
import { z } from 'zod';
import { createRunRegistry, FILE_ID, handleChatMessage, newRunId, type RunRegistry, type Runtime, uploadedSource } from '@vb/agent';
import { FILES_PER_RUN, MAX_PAGES, MIN_SLIDES } from '@vb/schema';
import { assertProjectId } from '@vb/store';
import { streamRun } from './sse.ts';

const Body = z.object({
  projectId: z.string(),
  message: z.string().min(1).max(4000),
  selection: z.object({ nodeId: z.string().min(1), itemId: z.string().min(1).optional() }).strict().nullable(),
  /** This backend makes carousels only; the field may be left out. */
  format: z.literal('carousel').optional(),
  /** Check ids (@vb/schema checkId) of the problems the user clicked "Fix in chat" on. */
  problems: z.array(z.string().min(1).max(120)).max(20).optional(),
  /** For a new carousel: ids from POST /api/projects/:id/sources, the number of slides, and web search off. */
  files: z.array(z.string().regex(FILE_ID)).max(FILES_PER_RUN).optional(),
  slides: z.number().int().min(MIN_SLIDES).max(MAX_PAGES).optional(),
  research: z.enum(['auto', 'off']).optional(),
  /** Platform slug (workspace/platforms.json); an unknown one falls back to the default. */
  platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
}).strict();

/** POST /chat: one run per project at a time; events stream as SSE and the run finishes even if the client leaves. */
export function chatRoutes(rt: Runtime, registry: RunRegistry = createRunRegistry()): Hono {
  return new Hono().post('/chat', async (c) => {
    const { format: _format, ...input } = Body.parse(await c.req.json());
    assertProjectId(input.projectId);
    await rt.store.getProject(input.projectId);
    const missing = input.files?.length ? (await Promise.all(input.files.map(async (f) => ((await uploadedSource(rt.store, input.projectId, f)) ? [] : [f])))).flat() : [];
    if (missing.length) return c.json({ error: 'unknown_file', files: missing }, 400);
    const active = registry.active(input.projectId);
    if (active) return c.json({ error: 'busy', runId: active }, 409);
    const runId = newRunId();
    registry.begin(input.projectId, runId, 'chat');

    return streamRun(c, rt, input.projectId, runId, async (sink) => {
      sink.emit({ type: 'run_status', runId, status: 'running' });
      try { await handleChatMessage(rt, { ...input, runId }, sink); } finally { sink.emit({ type: 'run_status', runId, status: 'done' }); }
    }, () => registry.end(input.projectId, runId));
  });
}
