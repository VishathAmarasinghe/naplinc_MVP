import assert from 'node:assert/strict';
import type { PostStatusGroup } from '@prisma/client';
import { dropCode, rankAtTop, rankBetween, type DropCode } from './boardRules';

const target = (group: PostStatusGroup, id = `${group}-2`) => ({ id, group });
const TARGETS = [target('PREPARING'), target('REVIEW'), target('READY'), target('PUBLISHED')];

type Case = [
  name: string,
  card: { group: PostStatusGroup; approved?: boolean },
  approvalRequired: boolean,
  owner: DropCode[],
  writer: DropCode[],
];
const PUBLISHED = Array<DropCode>(4).fill('PUBLISHED');
const cases: Case[] = [
  ['preparing, on', { group: 'PREPARING' }, true, ['MOVE', 'REQUEST', 'OVERRIDE', 'ONLY_BY_POSTING'], ['MOVE', 'REQUEST', 'NEEDS_APPROVAL', 'ONLY_BY_POSTING']],
  ['preparing, off', { group: 'PREPARING' }, false, ['MOVE', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING'], ['MOVE', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING']],
  ['review, on', { group: 'REVIEW' }, true, ['EDIT', 'SKIP', 'OVERRIDE', 'ONLY_BY_POSTING'], ['EDIT', 'NO_SKIP', 'NEEDS_APPROVAL', 'ONLY_BY_POSTING']],
  ['review, off', { group: 'REVIEW' }, false, ['EDIT', 'SKIP', 'OVERRIDE', 'ONLY_BY_POSTING'], ['EDIT', 'NO_SKIP', 'NEEDS_APPROVAL', 'ONLY_BY_POSTING']],
  ['ready, on', { group: 'READY' }, true, ['EDIT', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING'], ['EDIT', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING']],
  ['ready, off', { group: 'READY' }, false, ['MOVE', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING'], ['MOVE', 'REQUEST', 'MOVE', 'ONLY_BY_POSTING']],
  ['approved, on', { group: 'READY', approved: true }, true, ['EDIT', 'IS_APPROVED', 'MOVE', 'ONLY_BY_POSTING'], ['EDIT', 'IS_APPROVED', 'MOVE', 'ONLY_BY_POSTING']],
  ['approved, off', { group: 'READY', approved: true }, false, ['EDIT', 'IS_APPROVED', 'MOVE', 'ONLY_BY_POSTING'], ['EDIT', 'IS_APPROVED', 'MOVE', 'ONLY_BY_POSTING']],
  ['published, on', { group: 'PUBLISHED' }, true, PUBLISHED, PUBLISHED],
  ['published, off', { group: 'PUBLISHED' }, false, PUBLISHED, PUBLISHED],
];

const round = { currentStep: 0, stepOf: { 'REVIEW-1': 0, 'REVIEW-2': 1 } };
for (const [name, { group, approved = false }, approvalRequired, owner, writer] of cases) {
  const card = { group, statusId: `${group}-1`, canEdit: true, approved, round: group === 'REVIEW' ? round : null };
  for (const [mayOverride, expected] of [[true, owner], [false, writer]] as const) {
    const codes = TARGETS.map((to) => dropCode(card, to, { approvalRequired, mayOverride }));
    assert.deepEqual(codes, expected, `${name}, ${mayOverride ? 'owner' : 'writer'}`);
  }
  // Someone else's card
  const foreign = TARGETS.map((to) => dropCode({ ...card, canEdit: false }, to, { approvalRequired, mayOverride: false }));
  assert.deepEqual(
    foreign,
    group === 'PUBLISHED' ? PUBLISHED : ['NOT_YOURS', 'NOT_YOURS', 'NOT_YOURS', 'ONLY_BY_POSTING'],
    `${name}, not theirs`
  );
}

// Steps of a review
const inReview = (currentStep: number) => ({
  group: 'REVIEW' as const,
  statusId: `s${currentStep}`,
  canEdit: true,
  approved: false,
  round: { currentStep, stepOf: { s0: 0, s1: 1, s2: 2 } },
});
const rules = { approvalRequired: true, mayOverride: true };
assert.equal(dropCode(inReview(1), target('REVIEW', 's0'), rules), 'STEP_BACK');
assert.equal(dropCode(inReview(1), target('REVIEW', 's0'), { ...rules, mayOverride: false }), 'STEP_BACK');
assert.equal(dropCode(inReview(0), target('REVIEW', 's2'), rules), 'SKIP');
assert.equal(dropCode(inReview(0), target('REVIEW', 'added later'), rules), 'NOT_A_STEP');
assert.equal(dropCode({ ...inReview(0), round: null }, target('REVIEW', 's1'), rules), 'NOT_A_STEP');

// Places
assert.equal(rankAtTop(null, 5000), 5000);
assert.equal(rankAtTop(4000, 5000), 5000);
assert.equal(rankAtTop(5000, 5000), 5001);
assert.equal(rankAtTop(9000, 5000), 9001);
assert.equal(rankBetween(3000, 1000), 2000);
assert.equal(rankBetween(3000, null), 2000);
assert.equal(rankBetween(3000, 3000), null);
assert.equal(rankBetween(3000, 2999.995), null);

// Again and again into the same gap: always between the two, until nothing fits
const above = 1_766_700_000_000;
let below = above - 1000;
let fitted = 0;
for (let i = 0; i < 100; i += 1) {
  const rank = rankBetween(above, below);
  if (rank === null) break;
  assert.ok(rank < above && rank > below);
  below = rank;
  fitted += 1;
}
assert.ok(fitted > 10 && fitted < 100, `${fitted} cards fitted`);

console.log('boardRules.spec: ok');
