import assert from 'node:assert/strict';
import type { PostStatusGroup } from '@prisma/client';
import { addProblem, deleteProblem, inBoardOrder, orderProblem, renameProblem, STATUSES_MAX } from './statusRules';

const status = (id: string, group: PostStatusGroup, name: string, sequence: number) => ({ id, group, name, sequence });
const statuses = [
  status('draft', 'PREPARING', 'Draft', 0),
  status('review', 'REVIEW', 'In review', 1),
  status('client', 'REVIEW', 'Client review', 2),
  status('ready', 'READY', 'Approved', 3),
  status('published', 'PUBLISHED', 'Published', 4),
];

// Board order: by group, then by number, whatever the numbers of other groups are
const mixed = [status('d', 'PUBLISHED', 'D', 0), status('c', 'READY', 'C', 1), status('b', 'PREPARING', 'B', 9), status('a', 'PREPARING', 'A', 2), status('r', 'REVIEW', 'R', 3)];
assert.deepEqual(inBoardOrder(mixed).map(({ id }) => id), ['a', 'b', 'r', 'c', 'd']);
assert.equal(mixed[0].id, 'd', 'the list itself is not changed');

// Adding
assert.equal(addProblem(statuses, 'PREPARING', 'Ideas'), null);
assert.equal(addProblem(statuses, 'PREPARING', 'x'.repeat(40)), null);
assert.match(addProblem(statuses, 'PREPARING', 'x'.repeat(41))!, /40/);
assert.match(addProblem(statuses, 'PREPARING', '   ')!, /name/i);
assert.match(addProblem(statuses, 'PREPARING', 'Two\nlines')!, /one line/);
assert.match(addProblem(statuses, 'REVIEW', ' draft ')!, /already/);
assert.match(addProblem(statuses, 'PUBLISHED', 'Archive')!, /only one/);
const full = [...statuses, ...Array.from({ length: STATUSES_MAX - statuses.length }, (_, i) => status(`x${i}`, 'READY', `X${i}`, 9 + i))];
assert.equal(full.length, 12);
assert.equal(addProblem(full.slice(1), 'READY', 'One more'), null);
assert.match(addProblem(full, 'READY', 'One more')!, /12/);

// Renaming
assert.equal(renameProblem(statuses, 'draft', 'DRAFT'), null, 'its own name in capitals');
assert.equal(renameProblem(statuses, 'published', 'Live'), null);
assert.match(renameProblem(statuses, 'draft', 'approved')!, /already/);
assert.match(renameProblem(statuses, 'draft', '')!, /name/i);

// Order
assert.equal(orderProblem(statuses, 'REVIEW', ['client', 'review'], 0), null);
for (const ids of [['client'], ['client', 'client'], ['client', 'review', 'draft'], ['client', 'gone']]) {
  assert.match(orderProblem(statuses, 'REVIEW', ids, 0)!, /have changed/);
}
assert.match(orderProblem(statuses, 'REVIEW', ['client', 'review'], 2)!, /^2 posts are in review\./);
assert.match(orderProblem(statuses, 'REVIEW', ['client', 'review'], 1)!, /^1 post is in review\./);
assert.equal(orderProblem(statuses, 'PREPARING', ['draft'], 2), null);

// Deleting, in the order of the reasons
const remove = (id: string, more: { posts?: number; inOpenReview?: number; moveTo?: string } = {}) =>
  deleteProblem(statuses, id, { posts: 0, inOpenReview: 0, ...more });
assert.match(remove('draft', { posts: 1 })!, /at least one/);
assert.match(remove('published')!, /at least one/);
const twoPublished = [...statuses, status('p2', 'PUBLISHED', 'P2', 5)];
assert.match(deleteProblem(twoPublished, 'p2', { posts: 0, inOpenReview: 0 })!, /cannot be deleted/);
assert.match(remove('client', { inOpenReview: 2, posts: 2 })!, /^2 posts are in review\./);
assert.match(remove('client', { posts: 3 })!, /3 posts/);
assert.match(remove('client', { posts: 1 })!, /1 post /);
for (const moveTo of ['draft', 'client', 'gone']) assert.match(remove('client', { posts: 3, moveTo })!, /same group/);
assert.equal(remove('client', { posts: 3, moveTo: 'review' }), null);
assert.equal(remove('client'), null);

console.log('statusRules.spec: ok');
