import assert from 'node:assert/strict';
import type { ApprovalReviewer, PostApproval, PostDetail } from '../../services/postsService';
import { approvalEventText, approvalLine, editWarning, eventActor, listNames, outsideReaders } from './approvalText.ts';

const reviewer = (name: string, more: Partial<ApprovalReviewer> = {}) =>
  ({ id: name, name, email: name, outside: false, client: false, ...more }) as ApprovalReviewer;
const step = (name: string, approved: number, total: number, reviewers: ApprovalReviewer[] = []) =>
  ({ name, skipped: false, approved, total, approvers: [], reviewers });
const round = (more: Partial<NonNullable<PostApproval['round']>> = {}): PostApproval['round'] => ({
  id: 'r',
  currentStep: 0,
  note: null,
  dueAt: null,
  overdue: false,
  requestedBy: null,
  createdAt: '2026-12-26T10:00:00Z',
  steps: [step('In review', 1, 2)],
  changes: null,
  ...more,
});
const post = (state: PostApproval['state'], group: string, more: Partial<PostApproval> = {}) =>
  ({ approval: { required: true, state, round: null, mine: null, ...more }, status: { group } }) as unknown as PostDetail;

assert.equal(approvalLine(post('NONE', 'PREPARING')), null);
assert.match(approvalLine(post('NONE', 'READY'))!, /Needs approval/);
assert.equal(approvalLine(post('NONE', 'READY', { required: false })), null);
assert.equal(approvalLine(post('IN_REVIEW', 'REVIEW', { round: round() })), 'In review · 1 of 2 approved');
const two = [step('Internal', 1, 1), step('Client review', 0, 1)];
assert.equal(
  approvalLine(post('IN_REVIEW', 'REVIEW', { round: round({ steps: two, currentStep: 1 }) })),
  'Step 2 of 2: Client review · 0 of 1 approved',
);
const dueAt = '2026-12-30T16:00:00Z';
assert.match(approvalLine(post('IN_REVIEW', 'REVIEW', { round: round({ dueAt }) }))!, / · due .*30/);
assert.match(approvalLine(post('IN_REVIEW', 'REVIEW', { round: round({ dueAt, overdue: true }) }))!, / · overdue since /);
const changes = { by: 'Eva', comment: 'Shorter', at: dueAt };
assert.equal(approvalLine(post('CHANGES_REQUESTED', 'PREPARING', { round: round({ changes }) })), 'Eva asks for changes: Shorter');
assert.match(approvalLine(post('APPROVED', 'READY'))!, /approval again/);
assert.equal(approvalLine(post('APPROVED', 'READY', { required: false })), 'Approved');
assert.match(approvalLine(post('APPROVED_WITHOUT_REVIEW', 'READY'))!, /without review/);

const inReview = round({
  steps: [step('In review', 0, 2, [reviewer('Ann'), reviewer('Cem', { client: true }), reviewer('eva@out.test', { outside: true })])],
});
assert.match(editWarning(post('IN_REVIEW', 'REVIEW', { round: inReview }).approval)!.text, /3 people are told/);
assert.match(editWarning(post('APPROVED', 'READY').approval)!.text, /approval again/);
assert.equal(editWarning(post('NONE', 'READY').approval), null);
assert.deepEqual(outsideReaders(post('IN_REVIEW', 'REVIEW', { round: inReview }).approval), ['Cem', 'eva@out.test']);
assert.deepEqual(outsideReaders(post('CHANGES_REQUESTED', 'PREPARING', { round: inReview }).approval), []);

assert.equal(listNames(['A']), 'A');
assert.equal(listNames(['A', 'B', 'C']), 'A, B and C');

const linkEmail = 'eva@out.test';
assert.equal(eventActor({ type: 'STEP_APPROVED', actor: null, data: { linkEmail } }), 'The link sent to eva@out.test');
assert.equal(eventActor({ type: 'EDITED', actor: null, data: {} }), 'A former member');
assert.equal(
  approvalEventText({ type: 'STEP_APPROVED', data: { stepName: 'In review', to: 'Client review' } }),
  'approved in In review. The post moved to Client review',
);
assert.equal(
  approvalEventText({
    type: 'STEP_SKIPPED',
    data: { stepName: 'In review', to: 'Client review', reason: 'Client is in a hurry' },
  }),
  'skipped In review and asked Client review: Client is in a hurry',
);
assert.equal(approvalEventText({ type: 'EDITED', data: {} }), null);

console.log('approvalText.spec: ok');
