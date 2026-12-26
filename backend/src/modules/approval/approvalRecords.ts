import type { ApproverKind, Prisma, WorkspaceMemberRole } from '@prisma/client';
import { addEvent, nameOf, type Tx } from '../posts/postRecords';
import type { ApproverInput, Member } from './approvalRules';

/** Rows of the approval tables, for posts and approvals alike. */

type ApproverRow = {
  kind: ApproverKind;
  userId: string | null;
  role: WorkspaceMemberRole | null;
  email: string | null;
};

export const toApprover = ({ kind, userId, role, email }: ApproverRow) =>
  (kind === 'MEMBER' ? { kind, userId } : kind === 'ROLE' ? { kind, role } : { kind, email }) as ApproverInput;

export const toApproverRow = (approver: ApproverInput) => ({
  kind: approver.kind,
  userId: approver.kind === 'MEMBER' ? approver.userId : null,
  role: approver.kind === 'ROLE' ? approver.role : null,
  email: approver.kind === 'EMAIL' ? approver.email : null,
});

export async function readApprovalRules(tx: Tx, workspaceId: string) {
  const row = await tx.approvalSettings.findUnique({ where: { workspaceId } });
  return {
    required: row?.required ?? false,
    writerMayChange: row?.writerMayChange ?? true,
    defaultDeadlineDays: row?.defaultDeadlineDays ?? null,
  };
}

export async function activeMembers(tx: Tx, workspaceId: string): Promise<Member[]> {
  const rows = await tx.workspaceMember.findMany({
    where: { workspaceId, state: 'ACTIVE' },
    orderBy: { joinedAt: 'asc' },
    select: { userId: true, role: true, user: { select: { name: true, email: true } } },
  });
  return rows.map(({ userId, role, user }) => ({ userId, role, email: user.email, name: nameOf(user) }));
}

export const ROUND_INCLUDE = {
  approvers: { orderBy: [{ step: 'asc' }, { sequence: 'asc' }], include: { user: { select: { name: true, email: true } } } },
  reviewers: { orderBy: [{ step: 'asc' }, { createdAt: 'asc' }, { email: 'asc' }] },
} satisfies Prisma.ApprovalRoundInclude;
export type RoundRow = Prisma.ApprovalRoundGetPayload<{ include: typeof ROUND_INCLUDE }>;

export const approversOf = (round: RoundRow, step = round.currentStep) =>
  round.approvers.filter((row) => row.step === step).map(toApprover);
export const reviewersOf = (round: RoundRow, step = round.currentStep) =>
  round.reviewers.filter((row) => row.step === step);

/** Who did something: a member in the app, or whoever has the review link sent to this address. */
export type Actor = { userId: string | null; linkEmail?: string };

/** What has to be told after the transaction. `runEffects` does it. */
export type ApprovalEffect =
  | { type: 'ASKED'; reviewerIds: string[] }
  | { type: 'CANCELLED'; reviewerIds: string[]; actorId: string | null }
  /** The last step ended, or an owner or admin approved without review. */
  | { type: 'APPROVED'; postId: string; actor: Actor; withoutReview: boolean }
  | { type: 'CHANGES_REQUESTED'; postId: string; actor: Actor; comment: string }
  /** Nobody is left to ask in the next step. */
  | { type: 'STOPPED'; postId: string; stepName: string };

/** Ends the open round of a post, if there is one. The post's row must be locked. */
export async function endOpenRound(
  tx: Tx,
  postId: string,
  actorId: string | null,
  reason: 'EDIT' | 'ARCHIVED' | 'OVERRIDE' | 'NOBODY_LEFT',
  stepName?: string
): Promise<ApprovalEffect[]> {
  const round = await tx.approvalRound.findFirst({ where: { postId, state: 'OPEN' }, include: ROUND_INCLUDE });
  if (!round) return [];
  await tx.approvalRound.update({ where: { id: round.id }, data: { state: 'CANCELLED', endedAt: new Date() } });
  // An override has its own entry, which says more
  if (reason !== 'OVERRIDE') await addEvent(tx, postId, actorId, 'APPROVAL_CANCELLED', { reason, stepName });
  if (reason === 'NOBODY_LEFT') return [];
  return [{ type: 'CANCELLED', reviewerIds: reviewersOf(round).map(({ id }) => id), actorId }];
}
