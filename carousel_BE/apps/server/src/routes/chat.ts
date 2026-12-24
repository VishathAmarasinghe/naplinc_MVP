import { Hono } from 'hono';
import { z } from 'zod';
import { createRunRegistry, FILE_ID, handleChatMessage, newRunId, type RunRegistry, type Runtime, uploadedSource } from '@vb/agent';
import { FILES_PER_RUN, fontProblem, LookChoicesSchema, MAX_PAGES, MIN_SLIDES, paletteProblem, type LookChoices } from '@vb/schema';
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
  /** What the user decided about the look of a new carousel; the logo is an uploaded picture (POST /api/projects/:id/assets). */
  look: LookChoicesSchema.omit({ logo: true }).extend({ logo: z.string().min(1).max(80).optional() }).strict().optional(),
  /** Platform slug (workspace/platforms.json); an unknown one falls back to the default. */
  platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
}).strict();

/** The choices as a run takes them, or what is wrong with them: said now, before anything is paid. */
async function lookOf(rt: Runtime, projectId: string, { logo, ...look }: NonNullable<z.infer<typeof Body>['look']>): Promise<{ look?: LookChoices; problem?: string }> {
  const colors = look.colors ? paletteProblem(look.colors) : null;
  if (colors) return { problem: colors };
  for (const f of [look.fonts?.heading, look.fonts?.body]) { const p = f ? fontProblem(f) : null; if (p) return { problem: p }; }
  if (look.template && look.templates === 'none') return { problem: `No templates, and the template "${look.template}": choose one of the two` };
  if (look.template && !(await rt.templates?.load(look.template).catch(() => null))) return { problem: `There is no template "${look.template}"` };
  if (!logo) return { look };
  const asset = (await rt.store.listAssets(projectId))[logo];
  return asset ? { look: { ...look, logo: { asset: asset.id, width: asset.width, height: asset.height } } } : { problem: `There is no uploaded picture "${logo}" in this project` };
}

/** POST /chat: one run per project at a time; events stream as SSE and the run finishes even if the client leaves. */
export function chatRoutes(rt: Runtime, registry: RunRegistry = createRunRegistry()): Hono {
  return new Hono().post('/chat', async (c) => {
    const { format: _format, look: wanted, ...input } = Body.parse(await c.req.json());
    assertProjectId(input.projectId);
    await rt.store.getProject(input.projectId);
    const missing = input.files?.length ? (await Promise.all(input.files.map(async (f) => ((await uploadedSource(rt.store, input.projectId, f)) ? [] : [f])))).flat() : [];
    if (missing.length) return c.json({ error: 'unknown_file', files: missing }, 400);
    const { look, problem } = wanted ? await lookOf(rt, input.projectId, wanted) : {};
    if (problem) return c.json({ error: 'bad_look', message: problem }, 400);
    const active = registry.active(input.projectId);
    if (active) return c.json({ error: 'busy', runId: active }, 409);
    const runId = newRunId();
    registry.begin(input.projectId, runId, 'chat');

    return streamRun(c, rt, input.projectId, runId, async (sink) => {
      sink.emit({ type: 'run_status', runId, status: 'running' });
      try { await handleChatMessage(rt, { ...input, ...(look ? { look } : {}), runId }, sink); } finally { sink.emit({ type: 'run_status', runId, status: 'done' }); }
    }, () => registry.end(input.projectId, runId));
  });
}
