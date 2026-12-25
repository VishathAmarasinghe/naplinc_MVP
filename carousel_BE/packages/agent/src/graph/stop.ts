/**
 * The stop switch of each run that is streaming in this process (cancelRun flips it).
 *
 * The switch is also passed to the graph as its abort signal, but LangGraph does not carry that signal into a graph that
 * a subgraph node runs (a draft, sent with Send, runs the agent loop): there the signal never fires, and a stopped run
 * would go on paying for AI calls. So the agent loop asks here before every AI call (stopIfAsked).
 */
const switches = new Map<string, AbortController>();

/** Thrown inside a node when its run was stopped: the step fails, nothing of it is saved, and a continue runs it again. */
export class RunStoppedError extends Error {
  constructor(readonly runId: string, message = `run ${runId} was stopped`) {
    super(message);
    this.name = 'RunStoppedError';
  }
}

/**
 * The OpenAI account has no money left. It ends the run like a stop, so nothing is drawn plainly or skipped for it, and a
 * continue goes on from the last saved step once there are credits (paid run C2, 2026-12-24: it went on and said "done").
 */
export class OutOfCreditsError extends RunStoppedError {
  constructor(runId: string) {
    super(runId, 'The OpenAI account has no credits left. Add credits, then continue: everything finished so far is saved.');
    this.name = 'OutOfCreditsError';
  }
}

/** How long a flipped switch stays after its stream has ended: steps already running in the background end at their next AI call. */
const STOPPED_KEPT_MS = 10 * 60_000;

/** Opens the switch of a run that starts streaming; close() when the stream has ended. */
export function openSwitch(runId: string): { signal: AbortSignal; close: () => void } {
  const abort = new AbortController();
  switches.set(runId, abort);
  const drop = () => { if (switches.get(runId) === abort) switches.delete(runId); };
  return {
    signal: abort.signal,
    // A stopped stream returns at once, but parallel steps (drafts) may still be running: they must still find the switch.
    close: () => { if (abort.signal.aborted) setTimeout(drop, STOPPED_KEPT_MS).unref(); else drop(); },
  };
}

/** Flips the switch of a run streaming in this process; false when it is not streaming here. */
export function stopRun(runId: string): boolean {
  const abort = switches.get(runId);
  abort?.abort();
  return Boolean(abort);
}

/** Whether the run streams in this process now (a stopped one that is ending does not count). */
export const isStreaming = (runId: string): boolean => switches.get(runId)?.signal.aborted === false;

/** `work`, or RunStoppedError as soon as the run is stopped: nobody waits a minute for an answer that is not wanted. */
export async function untilStopped<T>(runId: string, work: (signal?: AbortSignal) => Promise<T>): Promise<T> {
  const signal = switches.get(runId)?.signal;
  if (!signal) return work();
  if (signal.aborted) throw new RunStoppedError(runId);
  let stop: () => void = () => {};
  const stopped = new Promise<never>((_, no) => { stop = () => no(new RunStoppedError(runId)); signal.addEventListener('abort', stop, { once: true }); });
  try { return await Promise.race([work(signal), stopped]); } finally { signal.removeEventListener('abort', stop); }
}

/** Throws RunStoppedError when the run was stopped. */
export function stopIfAsked(runId: string): void {
  if (switches.get(runId)?.signal.aborted) throw new RunStoppedError(runId);
}

/**
 * "Stop and keep this" during the polish (plan phase 5): the designer ends its turn before its next AI call, and the run
 * goes on to save the best version it has. Only a run streaming in this process can be asked; the ask ends with the stream.
 */
const wrapUps = new Set<string>();

/** Asks the polishing designer of a streaming run to stop; false when the run is not streaming here. */
export function askWrapUp(runId: string): boolean {
  if (!isStreaming(runId)) return false;
  wrapUps.add(runId);
  return true;
}

export const wrapUpAsked = (runId: string): boolean => wrapUps.has(runId);
export const clearWrapUp = (runId: string): void => { wrapUps.delete(runId); };
