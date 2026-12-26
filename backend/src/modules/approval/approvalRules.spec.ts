import assert from 'node:assert/strict';
import {
  dueReminder,
  isEligible,
  isNeeded,
  resolveApprovers,
  satisfies,
  stepProgress,
  type ApproverInput,
  type Member,
  type Reviewer,
} from './approvalRules';

const member = (userId: string, role: Member['role']): Member => ({ userId, role, email: `${userId}@x.test`, name: userId });
const [ann, bob, cem, dia] = [member('ann', 'TEAM_MEMBER'), member('bob', 'CONTENT_MANAGER'), member('cem', 'CLIENT'), member('dia', 'CLIENT')];
const members = [ann, bob, cem, dia];
const role = (r: Member['role']): ApproverInput => ({ kind: 'ROLE', role: r });
const named = (userId: string): ApproverInput => ({ kind: 'MEMBER', userId });
const mail = (email: string): ApproverInput => ({ kind: 'EMAIL', email });
const asked = (inputs: ApproverInput[], author: Member | null = ann) => resolveApprovers(inputs, members, author);
const ids = (r: ReturnType<typeof asked>) => r.people.map((p) => p.userId ?? p.email);

// Who is asked
assert.deepEqual(ids(asked([role('CLIENT')])), ['cem', 'dia']);
assert.deepEqual(ids(asked([role('CLIENT'), named('cem')])), ['cem', 'dia']);
assert.deepEqual(ids(asked([mail(' Eva@Out.test '), mail('eva@out.test')])), ['eva@out.test']);
assert.deepEqual(asked([mail('BOB@x.test')]).approvers, [named('bob')]);
// The author never counts, whichever way they are chosen
for (const input of [named('ann'), role('TEAM_MEMBER'), mail('ANN@x.test')]) {
  assert.deepEqual(asked([input]), { approvers: [], people: [], missing: [] });
}
assert.deepEqual(asked([named('gone'), role('ADMIN')]).missing, [named('gone'), role('ADMIN')]);

// When a step is done
const answer = (m: Member, decision: Reviewer['decision']): Reviewer => ({ ...m, decision });
const both = [role('CLIENT'), named('bob')];
assert.deepEqual(stepProgress(both, [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, null)]), { approved: 1, total: 2, done: false });
assert.equal(stepProgress(both, [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, 'APPROVED')]).done, true);
assert.equal(stepProgress([role('CLIENT'), named('cem')], [answer(cem, null), answer(dia, 'APPROVED')]).done, false);
assert.equal(stepProgress([], []).done, false);
// An outside address is not satisfied by a member, and the other way round
const eva: Reviewer = { userId: null, email: 'eva@out.test', name: 'eva', role: null, decision: 'APPROVED' };
assert.equal(satisfies(mail('eva@out.test'), eva), true);
assert.equal(satisfies(role('CLIENT'), eva), false);

// Who is still needed
const waiting = [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, null)];
assert.equal(isNeeded(waiting[0], both, waiting), false);
assert.equal(isNeeded(waiting[1], both, waiting), false);
assert.equal(isNeeded(waiting[2], both, waiting), true);

// Reminders
const at = (iso: string) => new Date(iso);
const round = { createdAt: at('2027-01-01T09:00:00Z'), dueAt: at('2027-01-05T09:00:00Z'), dayBeforeSentAt: null, dueSentAt: null };
assert.equal(dueReminder(round, at('2027-01-04T08:59:00Z')), null);
assert.equal(dueReminder(round, at('2027-01-04T09:00:00Z')), 'DAY_BEFORE');
assert.equal(dueReminder({ ...round, dayBeforeSentAt: at('2027-01-04T09:00:00Z') }, at('2027-01-05T08:00:00Z')), null);
assert.equal(dueReminder(round, at('2027-01-05T09:00:00Z')), 'DUE');
assert.equal(dueReminder({ ...round, dueSentAt: at('2027-01-05T09:00:00Z') }, at('2027-01-06T09:00:00Z')), null);
assert.equal(dueReminder({ ...round, createdAt: at('2027-01-04T12:00:00Z') }, at('2027-01-04T13:00:00Z')), null);
assert.equal(dueReminder({ ...round, dueAt: null }, at('2027-01-05T09:00:00Z')), null);

// Whether someone may still answer: an account that left, or lost the role it was asked for, may not
assert.equal(isEligible(cem, [role('CLIENT')], cem), true);
assert.equal(isEligible(cem, [role('CLIENT')], undefined), false);
assert.equal(isEligible(cem, [role('CLIENT')], { ...cem, role: 'TEAM_MEMBER' }), false);
assert.equal(isEligible(cem, [named('cem')], { ...cem, role: 'TEAM_MEMBER' }), true);
assert.equal(isEligible(eva, [mail('eva@out.test')], undefined), true);
// A deleted account leaves empty ids behind; two empty ids are not the same person
const deleted: Reviewer = { ...answer(bob, 'APPROVED'), userId: null };
const nobody = { kind: 'MEMBER', userId: null } as unknown as ApproverInput;
assert.equal(satisfies(nobody, deleted), false);
assert.equal(isEligible(deleted, [nobody], undefined), false);

console.log('approvalRules.spec: ok');
