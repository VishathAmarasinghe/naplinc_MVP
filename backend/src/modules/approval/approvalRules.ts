import type { WorkspaceMemberRole } from '@prisma/client';

export type ApproverInput =
  | { kind: 'MEMBER'; userId: string }
  | { kind: 'ROLE'; role: WorkspaceMemberRole }
  | { kind: 'EMAIL'; email: string };
/** Active members only. */
export type Member = { userId: string; email: string; name: string; role: WorkspaceMemberRole };
export type AskedPerson = {
  /** Empty for an outside address. */
  userId: string | null;
  email: string;
  name: string;
  role: WorkspaceMemberRole | null;
};
export type Reviewer = AskedPerson & { decision: 'APPROVED' | 'CHANGES_REQUESTED' | null };

export const APPROVERS_MAX = 10;
export const LINK_DAYS = 14;
export const DEADLINE_MAX_DAYS = 90;
export const DAY_MS = 24 * 60 * 60_000;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const keyOf = (approver: ApproverInput) =>
  `${approver.kind}:${approver.kind === 'MEMBER' ? approver.userId : approver.kind === 'ROLE' ? approver.role : approver.email}`;

/** The address of a member means that member, so that they can also answer in the app. */
function normalize(input: ApproverInput, members: Member[]): ApproverInput {
  if (input.kind !== 'EMAIL') return input;
  const email = normalizeEmail(input.email);
  const member = members.find((m) => normalizeEmail(m.email) === email);
  return member ? { kind: 'MEMBER', userId: member.userId } : { kind: 'EMAIL', email };
}

/** Each approver once, with member addresses turned into members. */
export function normalizeApprovers(inputs: ApproverInput[], members: Member[]): ApproverInput[] {
  const unique = new Map(inputs.map((input) => normalize(input, members)).map((input) => [keyOf(input), input]));
  return [...unique.values()];
}

/** Who is asked. The author is left out; `missing` are approvers that no active person fits. */
export function resolveApprovers(
  inputs: ApproverInput[],
  members: Member[],
  author: Pick<Member, 'userId' | 'email'> | null
): { approvers: ApproverInput[]; people: AskedPerson[]; missing: ApproverInput[] } {
  const approvers: ApproverInput[] = [];
  const missing: ApproverInput[] = [];
  const people = new Map<string, AskedPerson>();
  const isAuthor = (person: { userId: string | null; email: string }) =>
    author !== null && (person.userId === author.userId || person.email === normalizeEmail(author.email));

  for (const approver of normalizeApprovers(inputs, members)) {
    const fitting: AskedPerson[] =
      approver.kind === 'EMAIL'
        ? [{ userId: null, email: approver.email, name: approver.email, role: null }]
        : members
            .filter((m) => (approver.kind === 'MEMBER' ? m.userId === approver.userId : m.role === approver.role))
            .map(({ userId, email, name, role }) => ({ userId, email: normalizeEmail(email), name, role }));
    const asked = fitting.filter((person) => !isAuthor(person));
    if (!fitting.length) missing.push(approver);
    if (!asked.length) continue;
    approvers.push(approver);
    for (const person of asked) if (!people.has(person.email)) people.set(person.email, person);
  }
  return { approvers, people: [...people.values()], missing };
}

/** Whether an answer of this person counts for this approver. */
export function satisfies(approver: ApproverInput, reviewer: AskedPerson): boolean {
  if (approver.kind === 'EMAIL') return reviewer.userId === null && reviewer.email === approver.email;
  if (reviewer.userId === null) return false;
  return approver.kind === 'MEMBER' ? reviewer.userId === approver.userId : reviewer.role === approver.role;
}

const isApproved = (approver: ApproverInput, reviewers: Reviewer[]) =>
  reviewers.some((reviewer) => reviewer.decision === 'APPROVED' && satisfies(approver, reviewer));

export function stepProgress(
  approvers: ApproverInput[],
  reviewers: Reviewer[]
): { approved: number; total: number; done: boolean } {
  const approved = approvers.filter((approver) => isApproved(approver, reviewers)).length;
  return { approved, total: approvers.length, done: approvers.length > 0 && approved === approvers.length };
}

/** Whether this person's answer still matters: a role is finished as soon as one person approved for it. */
export function isNeeded(reviewer: Reviewer, approvers: ApproverInput[], reviewers: Reviewer[]): boolean {
  return (
    reviewer.decision === null &&
    approvers.some((approver) => satisfies(approver, reviewer) && !isApproved(approver, reviewers))
  );
}

/** Whether this person may answer now. `member` is their active membership today, if there is one. */
export function isEligible(reviewer: AskedPerson, approvers: ApproverInput[], member: Member | undefined): boolean {
  const today = reviewer.userId === null ? reviewer : member && { ...reviewer, role: member.role };
  return Boolean(today) && approvers.some((approver) => satisfies(approver, today!));
}

export function dueReminder(
  round: { createdAt: Date; dueAt: Date | null; dayBeforeSentAt: Date | null; dueSentAt: Date | null },
  now: Date
): 'DAY_BEFORE' | 'DUE' | null {
  if (!round.dueAt || round.dueSentAt) return null;
  if (now >= round.dueAt) return 'DUE';
  const dayBefore = new Date(round.dueAt.getTime() - DAY_MS);
  return now >= dayBefore && round.createdAt <= dayBefore && !round.dayBeforeSentAt ? 'DAY_BEFORE' : null;
}
