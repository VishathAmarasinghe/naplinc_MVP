import { Hono } from 'hono';
import { z } from 'zod';
import { CHAT_ID, FILE_ID, handleChatMessage, Jobs, newRunId, openChat, type Runtime, uploadedSource } from '@vb/agent';
import { FILES_PER_RUN, fontProblem, LookChoicesSchema, MAX_PAGES, MESSAGE_MAX, MIN_SLIDES, paletteProblem, type LookChoices } from '@vb/schema';
import { assertProjectId } from '@vb/store';
import { streamJob } from './sse.ts';

const PICTURES_PER_MESSAGE = 6;
const Body = z.object({
  projectId: z.string(),
  /** Long enough for pasted notes. */
  message: z.string().min(1).max(MESSAGE_MAX),
  selection: z.object({ nodeId: z.string().min(1), itemId: z.string().min(1).optional() }).strict().nullable(),
  /** The conversation it belongs to. A new id starts a new one; left out, it is the last used one. */
  chat: z.string().regex(CHAT_ID).optional(),
  /** The open slide, and everything that is selected when that is more than one part. */
  page: z.string().min(1).max(80).optional(),
  parts: z.array(z.string().min(1).max(80)).max(50).optional(),
  /** Uploaded pictures (POST /api/projects/:id/assets) the message is about. */
  pictures: z.array(z.string().min(1).max(80)).max(PICTURES_PER_MESSAGE).optional(),
  /** This backend makes carousels only; the field may be left out. */
  format: z.literal('carousel').optional(),
  /** Check ids (@vb/schema checkId) of the problems the user clicked "Fix in chat" on. */
  problems: z.array(z.string().min(1).max(120)).max(20).optional(),
  /** For a new carousel: ids from POST /api/projects/:id/sources, the number of slides, and web search off. */
  files: z.array(z.string().regex(FILE_ID)).max(FILES_PER_RUN).optional(),
  slides: z.number().int().min(MIN_SLIDES).max(MAX_PAGES).optional(),
  research: z.enum(['auto', 'off']).optional(),
  /** What the user decided about the look of a new carousel; logo and photo are uploaded pictures (POST /api/projects/:id/assets). */
  look: LookChoicesSchema.omit({ logo: true, photo: true }).extend({ logo: z.string().min(1).max(80).optional(), photo: z.union([z.literal(false), z.string().min(1).max(80)]).optional() }).strict().optional(),
  /** Platform slug (workspace/platforms.json); an unknown one falls back to the default. */
  platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
}).strict();

/** The choices as a run takes them, or what is wrong with them: said now, before anything is paid. */
async function lookOf(rt: Runtime, projectId: string, { logo, photo, ...look }: NonNullable<z.infer<typeof Body>['look']>): Promise<{ look?: LookChoices; problem?: string }> {
  const colors = look.colors ? paletteProblem(look.colors) : null;
  if (colors) return { problem: colors };
  for (const f of [look.fonts?.heading, look.fonts?.body]) { const p = f ? fontProblem(f) : null; if (p) return { problem: p }; }
  if (look.template && look.templates === 'none') return { problem: `No templates, and the template "${look.template}": choose one of the two` };
  if (look.template && !(await rt.templates?.load(look.template).catch(() => null))) return { problem: `There is no template "${look.template}"` };
  const assets = logo || photo ? await rt.store.listAssets(projectId) : {};
  const missing = [logo, photo].find((id) => id && !assets[id]);
  if (missing) return { problem: `There is no uploaded picture "${missing}" in this project` };
  const picture = (id: string) => ({ asset: id, width: assets[id]!.width, height: assets[id]!.height });
  return { look: { ...look, ...(logo ? { logo: picture(logo) } : {}), ...(photo === false ? { photo } : photo ? { photo: picture(photo) } : {}) } };
}

/** POST /chat: one job per carousel at a time; events stream as SSE and the job finishes even if the client leaves. */
export function chatRoutes(rt: Runtime, jobs: Jobs = new Jobs()): Hono {
  return new Hono().post('/chat', async (c) => {
    const { format: _format, look: wanted, chat, page, ...input } = Body.parse(await c.req.json());
    assertProjectId(input.projectId);
    await rt.store.getProject(input.projectId);
    const missing = input.files?.length ? (await Promise.all(input.files.map(async (f) => ((await uploadedSource(rt.store, input.projectId, f)) ? [] : [f])))).flat() : [];
    if (missing.length) return c.json({ error: 'unknown_file', files: missing }, 400);
    const { look, problem } = wanted ? await lookOf(rt, input.projectId, wanted) : {};
    if (problem) return c.json({ error: 'bad_look', message: problem }, 400);
    const assets = input.pictures?.length ? await rt.store.listAssets(input.projectId) : {};
    const gone = (input.pictures ?? []).filter((p) => !assets[p]);
    if (gone.length) return c.json({ error: 'unknown_picture', message: 'A picture of this message is not in the carousel any more. Upload it again.', pictures: gone }, 400);
    const working = () => { const j = jobs.active(input.projectId); return j && c.json({ error: 'busy', runId: j.turnId, chatId: j.chatId }, 409); };
    const refused = working();
    if (refused) return refused;
    const runId = newRunId();
    const chatId = await openChat(rt.store, input.projectId, chat, input.message);
    const job = jobs.start(rt.store, { projectId: input.projectId, chatId, turnId: runId }, async (sink) => {
      sink.emit({ type: 'run_status', runId, status: 'running' });
      try { await handleChatMessage(rt, { ...input, chatId, ...(page ? { pageId: page } : {}), ...(look ? { look } : {}), runId }, sink); } finally { sink.emit({ type: 'run_status', runId, status: 'done' }); }
    });
    return job ? streamJob(c, jobs, job) : working()!;
  });
}
