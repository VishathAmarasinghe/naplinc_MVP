import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { Job, Jobs } from '@vb/agent';
import type { RunEvent } from '@vb/schema';

/**
 * The events of a job as SSE, from number `from` on, each with its number as id. The job runs on its own: a closed
 * connection only ends the watching (`x-turn` names what to come back to), and a page that comes back goes on after the last number it saw.
 */
export const streamJob = (c: Context, jobs: Jobs, job: Job, from = 0) => (c.header('x-turn', job.turnId), streamSSE(c, async (stream) => {
  let open = true;
  stream.onAbort(() => { open = false; });
  for await (const at of jobs.follow(job, from)) {
    if (!open) break;
    try {
      if (at) await stream.writeSSE({ id: String(at.n), data: JSON.stringify(at.event) }); else await stream.write(': still working\n\n');
    } catch { break; }
  }
}));

/** The events of a job that has ended. */
export const streamEvents = (c: Context, events: RunEvent[], from = 0) => streamSSE(c, async (stream) => {
  for (let n = from; n < events.length; n++) await stream.writeSSE({ id: String(n), data: JSON.stringify(events[n]) });
});
