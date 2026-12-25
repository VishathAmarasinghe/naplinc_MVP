import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { changeChat, chatPage, readEvents, searchChats, type Jobs } from '@vb/agent';
import { assertProjectId, type Storage } from '@vb/store';
import { assertRunId } from './runs.ts';
import { streamEvents, streamJob } from './sse.ts';

const Rename = z.object({ name: z.string().trim().min(1).max(80) }).strict();
const whole = (max: number) => z.coerce.number().int().min(0).max(max);
const PAGE = 20;

/** The conversations of a carousel, and what its agents are doing now (docs/carousel-frontend-plan.md 5.9). */
export function conversationRoutes(store: Storage, jobs: Jobs): Hono {
  const idOf = async (c: Context) => { const id = c.req.param('id')!; assertProjectId(id); await store.getProject(id); return id; };
  return new Hono()
    .get('/:id/chats', async (c) => {
      const id = await idOf(c);
      const job = jobs.active(id);
      return c.json({ chats: await searchChats(store, id, c.req.query('q') ?? ''), live: job && { turnId: job.turnId, chatId: job.chatId, runId: job.runId } });
    })
    .get('/:id/chats/:chat', async (c) => {
      const id = await idOf(c);
      const { before, limit } = z.object({ before: whole(1e6).optional(), limit: whole(100).default(PAGE) }).parse(c.req.query());
      return c.json(await chatPage(store, id, c.req.param('chat'), { ...(before === undefined ? {} : { before }), limit }));
    })
    .patch('/:id/chats/:chat', async (c) => c.json(await changeChat(store, await idOf(c), c.req.param('chat'), Rename.parse(await c.req.json()))))
    .delete('/:id/chats/:chat', async (c) => {
      const id = await idOf(c);
      const chat = c.req.param('chat');
      if (jobs.active(id)?.chatId === chat) return c.json({ error: 'busy', message: 'The agents are working in this conversation. Stop them first.' }, 409);
      return c.json(await changeChat(store, id, chat, { inBin: true }));
    })
    .post('/:id/chats/:chat/unbin', async (c) => c.json(await changeChat(store, await idOf(c), c.req.param('chat'), { inBin: false })))
    // One turn's events from a number on: live while it runs, from the record afterwards.
    .get('/:id/turns/:turn/events', async (c) => {
      const id = await idOf(c);
      const turn = c.req.param('turn');
      assertRunId(turn);
      const from = whole(1e6).parse(c.req.query('from') ?? 0);
      const job = jobs.active(id);
      return job?.turnId === turn ? streamJob(c, jobs, job, from) : streamEvents(c, await readEvents(store, id, turn), from);
    });
}
