import { expect, test } from 'vitest';
import { inTurn } from './queue.ts';

test('at most so many at once, in order; a failure or a stop hands its place on; runs do not wait for each other', async () => {
  let busy = 0, most = 0;
  const order: number[] = [];
  const work = (i: number) => async () => { order.push(i); most = Math.max(most, ++busy); await new Promise((r) => setTimeout(r, 5)); busy--; if (i === 1) throw new Error('one'); return i; };
  const done = await Promise.allSettled(Array.from({ length: 7 }, (_, i) => inTurn('r1', 3, undefined, work(i))));
  expect(most).toBe(3);
  expect(order).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(done.map((d) => d.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);

  const stop = new AbortController();
  let free = () => {};
  const first = inTurn('r2', 1, undefined, () => new Promise<void>((r) => { free = r; }));
  const waiting = inTurn('r2', 1, stop.signal, async () => 'ran');
  const next = inTurn('r2', 1, undefined, async () => 'next');
  expect(await inTurn('r3', 1, undefined, async () => 'other run')).toBe('other run');
  stop.abort();
  free();
  await first;
  await expect(waiting).rejects.toThrow();
  expect(await next).toBe('next');
});
