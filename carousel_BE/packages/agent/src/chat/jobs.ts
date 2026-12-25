import type { RunEvent } from '@vb/schema';
import type { Storage } from '@vb/store';
import type { EventSink } from '../tools/types.ts';
import { stopRun } from '../graph/stop.ts';
import { addEntry, changeChat, changesIn, eventsFile, readChat } from './conversations.ts';

export const newRunId = () => 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6).padEnd(4, '0');

/**
 * What the agents do for one message or answer. A carousel has one job at a time, also with several conversations. It
 * goes on without anybody watching; its events are numbered by their place in the list, so a page that comes back asks
 * for the ones it has not seen.
 */
export type Job = {
  projectId: string; chatId: string; turnId: string;
  /** The making of a carousel this job works on, once it is known. */
  runId: string | null;
  events: RunEvent[];
};
type Live = Job & { done: boolean; wake: Set<() => void> };

export class Jobs {
  private readonly byProject = new Map<string, Live>();

  active(projectId: string): Job | null { return this.byProject.get(projectId) ?? null; }

  /** By its turn or by the carousel run it works on. */
  find(id: string): Job | null { return [...this.byProject.values()].find((j) => j.turnId === id || j.runId === id) ?? null; }

  /** Starts `work` on its own; null when the carousel has a job already. Every event is recorded before the job ends. */
  start(store: Storage, at: Pick<Job, 'projectId' | 'chatId' | 'turnId'> & { runId?: string }, work: (sink: EventSink) => Promise<void>): Job | null {
    if (this.byProject.has(at.projectId)) return null;
    const job: Live = { ...at, runId: at.runId ?? null, events: [], done: false, wake: new Set() };
    this.byProject.set(at.projectId, job);
    let recorded = Promise.resolve();
    const emit = (e: RunEvent) => {
      if (e.type === 'run_status' && e.runId !== job.turnId) job.runId = e.runId;
      job.events.push(e);
      recorded = recorded.then(() => store.appendProjectLine(job.projectId, eventsFile(job.turnId), e)).catch((err: unknown) => console.error('[events]', err));
      for (const w of job.wake) w();
    };
    void work({ emit })
      .catch((err: unknown) => { console.error('[run]', err); emit({ type: 'error', error: { node: 'chat', message: 'Something went wrong; the job ended', retryable: true } }); })
      .then(async () => {
        await recorded;
        const changes = changesIn(job.events).length;
        if (changes) await changeChat(store, job.projectId, job.chatId, { changes });
        const last = (await readChat(store, job.projectId, job.chatId)).filter((e) => e.role !== 'note').at(-1);
        // An answer on a card has no reply of its own: what the run said last is kept for the search and the agent.
        const said = job.events.flatMap((e) => (e.type === 'message_delta' ? [e.text] : [])).join('').trim();
        if (said && !(last?.role === 'assistant' && last.runId === job.turnId)) await addEntry(store, job.projectId, job.chatId, { role: 'assistant', text: said, runId: job.turnId, changes: changesIn(job.events) });
      })
      .catch((err: unknown) => console.error('[chat]', err))
      .finally(() => {
        if (this.byProject.get(job.projectId) === job) this.byProject.delete(job.projectId);
        job.done = true;
        for (const w of job.wake) w();
      });
    return job;
  }

  /** The job's events from number `from` on, live until it ends. */
  async *follow(job: Job, from = 0): AsyncGenerator<{ n: number; event: RunEvent } | null> {
    const live = job as Live;
    let ring: () => void = () => {};
    const wake = () => ring();
    live.wake.add(wake);
    try {
      for (let n = from; ;) {
        while (n < live.events.length) { yield { n, event: live.events[n]! }; n += 1; }
        if (live.done) return;
        const more = new Promise<void>((r) => { ring = r; });
        if (n < live.events.length || live.done) continue;
        // Now and then something is given back without news, so that a reader that has left is noticed.
        const idle = setTimeout(() => ring(), 15_000);
        await more;
        clearTimeout(idle);
        if (n >= live.events.length && !live.done) yield null;
      }
    } finally { live.wake.delete(wake); }
  }

  /** Ends the job before its next AI call. False when there is none by this id. */
  stop(id: string): boolean {
    const job = this.find(id);
    if (job) { stopRun(job.turnId); if (job.runId) stopRun(job.runId); }
    return !!job;
  }
}
