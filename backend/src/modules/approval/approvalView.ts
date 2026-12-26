import type { ApprovalRoundState } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { canEditPost } from '../posts/postRules';
import { PERSON, toPerson, type PostViewer } from '../posts/postRecords';
import { can } from '../workspaces/permissions';
import { ROLE_LABEL } from '../workspaces/roleLabels';
import {
  activeMembers,
  approversOf,
  readApprovalRules,
  reviewersOf,
  ROUND_INCLUDE,
  toApprover,
  type RoundRow,
} from './approvalRecords';
import { isEligible, isNeeded, stepProgress, type Member } from './approvalRules';

/** An email that is still "on its way" after this time did not arrive at the mail server. */
export const MAIL_PENDING_MS = 2 * 60_000;

type PostRow = {
  id: string;
  workspaceId: string;
  authorId: string | null;
  approvedVersionId: string | null;
  archivedAt: Date | null;
  status: { group: 'PREPARING' | 'REVIEW' | 'READY' | 'PUBLISHED' };
};

export type ApprovalState = 'NONE' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'APPROVED_WITHOUT_REVIEW';

function stateOf(
  viewer: PostViewer,
  post: PostRow,
  round: { state: ApprovalRoundState; versionId: string } | null
): ApprovalState {
  if (round?.state === 'OPEN') return 'IN_REVIEW';
  if (post.approvedVersionId) {
    // How it was approved is not a client's business when they were not asked
    return !can(viewer.role, 'posts.readAll') || (round?.state === 'APPROVED' && round.versionId === post.approvedVersionId)
      ? 'APPROVED'
      : 'APPROVED_WITHOUT_REVIEW';
  }
  return round?.state === 'CHANGES_REQUESTED' && post.status.group === 'PREPARING' ? 'CHANGES_REQUESTED' : 'NONE';
}

const isOverdue = (round: RoundRow, now: Date) => round.state === 'OPEN' && round.dueAt !== null && round.dueAt < now;

/** The rounds in which this person was asked; for the team, all of them. */
const roundsFor = (viewer: PostViewer) =>
  can(viewer.role, 'posts.readAll') ? {} : { reviewers: { some: { userId: viewer.userId } } };

export async function readApproval(viewer: PostViewer, post: PostRow) {
  const [rules, members, round] = await Promise.all([
    readApprovalRules(prisma, post.workspaceId),
    activeMembers(prisma, post.workspaceId),
    prisma.approvalRound.findFirst({
      where: { postId: post.id, ...roundsFor(viewer) },
      orderBy: { createdAt: 'desc' },
      include: { ...ROUND_INCLUDE, requestedBy: PERSON },
    }),
  ]);
  const now = new Date();
  const seesAll = can(viewer.role, 'posts.readAll');
  const memberOf = new Map(members.map((member) => [member.userId, member]));
  const state = stateOf(viewer, post, round);

  /** A client sees the step they were asked in, without the names of others. */
  const ownStep = round?.reviewers.filter((r) => r.userId === viewer.userId).at(-1)?.step ?? null;
  const steps = round ? [...new Set(round.approvers.map((row) => row.step))].sort((a, b) => a - b) : [];
  const shownSteps = seesAll ? steps : steps.filter((step) => step === ownStep);

  const toStep = (step: number) => {
    const rows = round!.approvers.filter((row) => row.step === step);
    const approvers = rows.map(toApprover);
    const reviewers = reviewersOf(round!, step);
    const { approved, total, done } = stepProgress(approvers, reviewers);
    return {
      name: rows[0].stepName,
      /** An owner or admin went on without the answers of this step. */
      skipped: step < round!.currentStep && !done,
      approved,
      total,
      approvers: seesAll
        ? rows.map(({ role, email, user }) =>
            role ? `One person with the role ${ROLE_LABEL[role]}` : (user?.name?.trim() || user?.email || email || 'A deleted account')
          )
        : [],
      reviewers: reviewers
        .filter((reviewer) => seesAll || reviewer.userId === viewer.userId)
        .map((reviewer) => ({
          id: reviewer.id,
          name: reviewer.name,
          email: reviewer.email,
          outside: approvers.some((a) => a.kind === 'EMAIL' && a.email === reviewer.email),
          decision: reviewer.decision,
          decidedAt: reviewer.decidedAt,
          mail:
            reviewer.mailState === 'PENDING' &&
            now.getTime() - (reviewer.mailedAt ?? reviewer.createdAt).getTime() > MAIL_PENDING_MS
              ? ('FAILED' as const)
              : reviewer.mailState,
          needed: isNeeded(reviewer, approvers, reviewers),
          gone: !isEligible(reviewer, approvers, reviewer.userId ? memberOf.get(reviewer.userId) : undefined),
          client: Boolean(reviewer.userId && memberOf.get(reviewer.userId)?.role === 'CLIENT'),
        })),
    };
  };

  const changedBy = round?.reviewers.find((r) => r.decision === 'CHANGES_REQUESTED') ?? null;
  const changes =
    state === 'CHANGES_REQUESTED' && changedBy && (seesAll || changedBy.step === ownStep)
      ? {
          by: seesAll || changedBy.userId === viewer.userId ? changedBy.name : 'Another reviewer',
          comment: await commentText(changedBy.commentId),
          at: changedBy.decidedAt!,
        }
      : null;

  const me = round?.state === 'OPEN' ? reviewersOf(round).find((r) => r.userId === viewer.userId) : undefined;
  const approvers = round ? approversOf(round) : [];
  const mayAnswer = me && isEligible(me, approvers, memberOf.get(viewer.userId));

  const { group } = post.status;
  const mayEdit = canEditPost(viewer.role, post.authorId === viewer.userId) && !post.archivedAt;
  const unapproved = group === 'PREPARING' || (group === 'READY' && !post.approvedVersionId);
  return {
    required: rules.required,
    state,
    round:
      round && ['IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED'].includes(state) && shownSteps.length
        ? {
            id: round.id,
            currentStep: Math.max(shownSteps.indexOf(round.currentStep), 0),
            note: round.note,
            dueAt: round.dueAt,
            overdue: isOverdue(round, now),
            requestedBy: toPerson(round.requestedBy),
            createdAt: round.createdAt,
            steps: shownSteps.map(toStep),
            changes,
          }
        : null,
    mine:
      round && me && mayAnswer && !post.archivedAt
        ? {
            roundId: round.id,
            step: me.step,
            decision: me.decision,
            needed: isNeeded(me, approvers, reviewersOf(round)),
          }
        : null,
    actions: {
      request: mayEdit && unapproved,
      edit: mayEdit && (group === 'REVIEW' || (group === 'READY' && rules.required)),
      override:
        mayEdit && can(viewer.role, 'approval.override') && (group === 'REVIEW' || (unapproved && rules.required)),
      remind: mayEdit && round?.state === 'OPEN',
    },
  };
}
export type PostApproval = Awaited<ReturnType<typeof readApproval>>;

async function commentText(commentId: string | null): Promise<string> {
  if (!commentId) return '';
  return (await prisma.postComment.findUnique({ where: { id: commentId }, select: { text: true } }))?.text ?? '';
}

/** The short form for lists, by post id. Posts about which there is nothing to say are left out. */
export async function approvalOfList(viewer: PostViewer, workspaceId: string, posts: PostRow[]) {
  const [rules, rounds] = await Promise.all([
    readApprovalRules(prisma, workspaceId),
    prisma.approvalRound.findMany({
      where: { postId: { in: posts.map((post) => post.id) }, ...roundsFor(viewer) },
      orderBy: { createdAt: 'desc' },
      distinct: ['postId'],
      include: ROUND_INCLUDE,
    }),
  ]);
  const now = new Date();
  const seesAll = can(viewer.role, 'posts.readAll');
  const byPost = new Map(rounds.map((round) => [round.postId, round]));
  return new Map(
    posts.flatMap((post) => {
      const round = byPost.get(post.id) ?? null;
      const state = stateOf(viewer, post, round);
      const needsApproval = seesAll && rules.required && post.status.group === 'READY' && !post.approvedVersionId;
      if (state === 'NONE' && !needsApproval) return [];
      const open = state === 'IN_REVIEW' ? round : null;
      // A client is told nothing about steps in which they were not asked
      const shown = open && (seesAll || reviewersOf(open).some((r) => r.userId === viewer.userId)) ? open : null;
      const { approved, total } = shown ? stepProgress(approversOf(shown), reviewersOf(shown)) : { approved: 0, total: 0 };
      const summary = {
        state,
        needsApproval,
        approved,
        total,
        stepName: shown?.approvers.find((row) => row.step === shown.currentStep)?.stepName ?? null,
        dueAt: shown?.dueAt ?? null,
        overdue: Boolean(shown && isOverdue(shown, now)),
      };
      return [[post.id, summary] as const];
    })
  );
}

/** The posts that wait for this person: nearest deadline first, then the oldest request. */
export async function postsWaitingFor(viewer: PostViewer, workspaceId: string): Promise<string[]> {
  const [rounds, members] = await Promise.all([
    prisma.approvalRound.findMany({
      where: {
        state: 'OPEN',
        post: { workspaceId, archivedAt: null },
        reviewers: { some: { userId: viewer.userId, decision: null } },
      },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      include: ROUND_INCLUDE,
    }),
    activeMembers(prisma, workspaceId),
  ]);
  const member: Member | undefined = members.find((m) => m.userId === viewer.userId);
  return rounds
    .filter((round) => {
      const approvers = approversOf(round);
      const reviewers = reviewersOf(round);
      const me = reviewers.find((r) => r.userId === viewer.userId);
      return me && isEligible(me, approvers, member) && isNeeded(me, approvers, reviewers);
    })
    .map((round) => round.postId);
}
