/**
 * Work of one run that may not all go on at once (docs/carousel-plan.md 3.2: up to 3 slides). The rest waits in order. Kept in
 * memory only: after a restart the graph starts what is not finished again, and it queues again.
 */
const queues = new Map<string, { busy: number; waiting: (() => void)[] }>();

export async function inTurn<T>(key: string, atOnce: number, signal: AbortSignal | undefined, work: () => Promise<T>): Promise<T> {
  let q = queues.get(key);
  if (!q) queues.set(key, q = { busy: 0, waiting: [] });
  const mine = q;
  if (mine.busy < atOnce) mine.busy++;
  // The one that finishes hands its place on, so nobody can slip in between.
  else await new Promise<void>((go) => { mine.waiting.push(go); });
  try {
    signal?.throwIfAborted();
    return await work();
  } finally {
    const next = mine.waiting.shift();
    if (next) next();
    else if (--mine.busy === 0) queues.delete(key);
  }
}
