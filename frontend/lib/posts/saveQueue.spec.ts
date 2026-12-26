import assert from 'node:assert/strict';
import type { PostChange, ServerPost } from '../../services/postsService';
import { createSaveQueue, type SaveState } from './saveQueue.ts';

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

class Conflict extends Error {
  server: ServerPost;
  constructor(server: Partial<ServerPost>) {
    super('Conflict');
    this.server = server as ServerPost;
  }
}
class Refused extends Error {}

/** A queue whose saves are answered by hand. */
function setup(delayMs = 1, onlyMoved?: (server: ServerPost) => boolean) {
  const calls: {
    revision: number;
    change: PostChange;
    ok: (revision: number) => void;
    fail: (e: Error) => void;
  }[] = [];
  const states: SaveState[] = [];
  const refused: PostChange[] = [];
  const moved: number[] = [];
  const queue = createSaveQueue({
    revision: 0,
    delayMs,
    save: (revision, change) =>
      new Promise((resolve, reject) => {
        calls.push({ revision, change, ok: (next) => resolve({ revision: next }), fail: reject });
      }),
    isConflict: (e) => (e instanceof Conflict ? e.server : null),
    isRefused: (e) => e instanceof Refused,
    matches: (server, change) => change.text === undefined || server.text === change.text,
    onlyMoved,
    onMoved: (server) => moved.push(server.revision),
    onState: (state) => states.push(state),
    onRefused: (_message, change) => refused.push(change),
  });
  return { queue, calls, states, refused, moved, state: () => states[states.length - 1] };
}

// Changes made during a save are joined into exactly one more; revisions go on
{
  const { queue, calls, state } = setup();
  queue.push({ text: 'a' });
  assert.equal(state().kind, 'waiting');
  assert.equal(calls.length, 0, 'typing waits');
  await tick();
  assert.deepEqual([calls.length, calls[0].revision, calls[0].change], [1, 0, { text: 'a' }]);
  queue.push({ text: 'ab' });
  queue.push({ profileId: 'p' });
  await tick();
  assert.equal(calls.length, 1, 'one save at a time');
  calls[0].ok(1);
  await tick();
  assert.deepEqual([calls.length, calls[1].revision, calls[1].change], [2, 1, { text: 'ab', profileId: 'p' }]);
  calls[1].ok(2);
  await tick();
  assert.equal(state().kind, 'saved');
  queue.push({ text: 'abc' });
  await tick();
  assert.equal(calls[2].revision, 2);
  calls[2].ok(3);
  await tick();
  assert.equal(calls.length, 3);
}

// A failed save keeps the change
{
  const { queue, calls, state } = setup();
  queue.push({ text: 'a' });
  await tick();
  calls[0].fail(new Error('Network error'));
  await tick();
  assert.deepEqual(state(), { kind: 'error', message: 'Network error' });
  void queue.retry();
  await tick();
  assert.deepEqual([calls[1].revision, calls[1].change], [0, { text: 'a' }]);
  calls[1].ok(1);
  await tick();
  assert.equal(state().kind, 'saved');
}

// The server saved, the answer got lost: no conflict with oneself, also not after more typing
{
  const { queue, calls, state } = setup();
  queue.push({ text: 'a' });
  await tick();
  calls[0].fail(new Error('Network error'));
  await tick();
  void queue.retry();
  await tick();
  calls[1].fail(new Conflict({ revision: 1, text: 'a' }));
  await tick();
  assert.equal(state().kind, 'saved');
  queue.push({ text: 'ab' });
  await tick();
  assert.equal(calls[2].revision, 1);

  calls[2].fail(new Error('Network error'));
  await tick();
  queue.push({ text: 'abc' });
  await tick();
  calls[3].fail(new Conflict({ revision: 2, text: 'ab' }));
  await tick();
  assert.deepEqual([calls[4].revision, calls[4].change], [2, { text: 'abc' }]);
  calls[4].ok(3);
  await tick();
  assert.equal(state().kind, 'saved');
}

// Someone else saved after my lost answer: that is a real conflict
{
  const { queue, calls, state } = setup();
  queue.push({ text: 'a' });
  await tick();
  calls[0].fail(new Error('Network error'));
  await tick();
  queue.push({ text: 'ab', profileId: 'mine' });
  await tick();
  calls[1].fail(new Conflict({ revision: 2, text: 'a' }));
  await tick();
  assert.equal(state().kind, 'conflict');
}

// A real conflict stops everything until it is resolved
{
  const { queue, calls, state } = setup();
  const theirs = { revision: 5, text: 'theirs' } as ServerPost;
  queue.push({ text: 'mine' });
  await tick();
  calls[0].fail(new Conflict(theirs));
  await tick();
  assert.deepEqual(state(), { kind: 'conflict', server: theirs });
  queue.push({ text: 'mine too' });
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(state().kind, 'conflict');
  await assert.rejects(queue.flush());
  queue.resolve(5);
  await tick();
  assert.deepEqual([calls[1].revision, calls[1].change], [5, { text: 'mine too' }]);
  calls[1].fail(new Conflict({ ...theirs, revision: 6 }));
  await tick();
  queue.resolve(6, { discard: true });
  await tick();
  assert.equal(calls.length, 2, 'theirs was taken: nothing to send');
  assert.equal(state().kind, 'saved');
}

// flush saves at once and waits until nothing is left
{
  const { queue, calls } = setup(60_000);
  await queue.flush();
  queue.push({ text: 'a' });
  let done = false;
  const flushed = queue.flush().then(() => (done = true));
  assert.equal(calls.length, 1);
  queue.push({ text: 'ab' });
  calls[0].ok(1);
  await tick();
  assert.equal(done, false);
  assert.equal(calls.length, 2, 'a flush also takes what came in meanwhile');
  calls[1].ok(2);
  await flushed;
  assert.equal(done, true);
}

// A refused status must not block the text that was sent with it
{
  const { queue, calls, refused, state } = setup();
  queue.push({ text: 'a', statusId: 's' });
  await tick();
  calls[0].fail(new Refused('Too long'));
  await tick();
  assert.deepEqual(refused, [{ statusId: 's' }]);
  assert.deepEqual(calls[1].change, { text: 'a' });
  calls[1].fail(new Refused('No'));
  await tick();
  assert.deepEqual(state(), { kind: 'error', message: 'No' });
}

// Someone moved the card while this person writes: no question, no lost text
{
  const known = 'old';
  const moving = () => {
    const setUp = setup(1, (server) => server.text === known && !server.locked);
    const move = (call: number, revision: number, more: Partial<ServerPost> = {}) =>
      setUp.calls[call].fail(new Conflict({ revision, text: known, locked: null, ...more }));
    return { ...setUp, move, kinds: () => setUp.states.map((state) => state.kind) };
  };

  const once = moving();
  once.queue.push({ text: 'mine' });
  await tick();
  once.move(0, 1);
  await tick();
  assert.deepEqual([once.calls[1].revision, once.calls[1].change], [1, { text: 'mine' }]);
  assert.deepEqual(once.moved, [1]);
  once.calls[1].ok(2);
  await tick();
  assert.equal(once.state().kind, 'saved');
  assert.ok(!once.kinds().includes('conflict'));

  // Moved twice, and typed on in between
  const twice = moving();
  twice.queue.push({ text: 'mine' });
  await tick();
  twice.queue.push({ text: 'mine too' });
  twice.move(0, 1);
  await tick();
  twice.move(1, 2);
  await tick();
  assert.deepEqual([twice.calls[2].revision, twice.calls[2].change], [2, { text: 'mine too' }]);
  twice.calls[2].ok(3);
  await tick();
  assert.equal(twice.state().kind, 'saved');
  assert.ok(!twice.kinds().includes('conflict'));

  // Everything else is a conflict as before
  const conflicts: [PostChange, Partial<ServerPost>][] = [
    [{ text: 'mine' }, { text: 'theirs' }],
    [{ text: 'mine' }, { locked: 'REVIEW' }],
    [{ text: 'mine', statusId: 's' }, {}],
  ];
  for (const [change, server] of conflicts) {
    const { queue, move, state, calls } = moving();
    queue.push(change);
    await tick();
    move(0, 1, server);
    await tick();
    assert.equal(state().kind, 'conflict');
    assert.equal(calls.length, 1);
    assert.deepEqual(queue.unsaved(), change);
  }

  // A status that was chosen while the save was on its way counts too
  const late = moving();
  late.queue.push({ text: 'mine' });
  await tick();
  late.queue.push({ statusId: 's' });
  late.move(0, 1);
  await tick();
  assert.equal(late.state().kind, 'conflict');
}

console.log('saveQueue.spec: ok');
