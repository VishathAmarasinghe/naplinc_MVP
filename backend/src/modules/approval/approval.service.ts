import type { PostStatus } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import {
  addEvent,
  addVersion,
  assertOpen,
  contentOf,
  ensureStatuses,
  firstStatus,
  loadForChange,
  lockPost,
  readStatuses,
  StaleRevision,
  topRank,
  type PostViewer,
  type Tx,
} from '../posts/postRecords';
import { readyProblem } from '../posts/postRules';
import { postsService, type PostDetail } from '../posts/posts.service';
import { can } from '../workspaces/permissions';
import { ROLE_LABEL } from '../workspaces/roleLabels';
import {
  activeMembers,
  approversOf,
  endOpenRound,
  readApprovalRules,
  reviewersOf,
  ROUND_INCLUDE,
  toApprover,
  toApproverRow,
  type Actor,
  type ApprovalEffect,
} from './approvalRecords';
import {
  DAY_MS,
  isEligible,
  resolveApprovers,
  stepProgress,
  type ApproverInput,
  type AskedPerson,
} from './approvalRules';
import type { AnswerInput, OverrideInput, RequestInput, SkipInput } from './approval.validation';

/** Who answers: a signed-in member, or whoever holds the link of this reviewer. */
export type ReviewActor = { kind: 'APP'; viewer: PostViewer } | { kind: 'LINK'; reviewerId: string };

type Author = { id: string; email: string } | null;
const asAuthor = (author: Author) => author && { userId: author.id, email: author.email };

const reviewSteps = (statuses: PostStatus[]) => statuses.filter((status) => status.group === 'REVIEW');

/** The default approvers, by review status. */
async function defaultApprovers(tx: Tx, statuses: PostStatus[]): Promise<Map<string, ApproverInput[]>> {
  const rows = await tx.statusApprover.findMany({
    where: { statusId: { in: statuses.map((status) => status.id) } },
    orderBy: { sequence: 'asc' },
  });
  return new Map(
    statuses.map(({ id }) => [id, rows.filter((row) => row.statusId === id).map(toApprover)] as const)
  );
}

/** Approvers that nobody fits, in words for the writer. */
async function missingInWords(tx: Tx, missing: ApproverInput[]): Promise<string[]> {
  const users = await tx.user.findMany({
    where: { id: { in: missing.flatMap((approver) => (approver.kind === 'MEMBER' ? [approver.userId] : [])) } },
    select: { id: true, name: true, email: true },
  });
  return missing.map((approver) => {
    if (approver.kind === 'ROLE') return `Nobody has the role ${ROLE_LABEL[approver.role]}.`;
    const user = approver.kind === 'MEMBER' ? users.find(({ id }) => id === approver.userId) : undefined;
    return `${user?.name?.trim() || user?.email || 'A chosen person'} is no longer in the workspace.`;
  });
}

async function addReviewers(tx: Tx, roundId: string, step: number, people: AskedPerson[]): Promise<ApprovalEffect> {
  await tx.roundReviewer.createMany({ data: people.map((person) => ({ roundId, step, ...person })) });
  const rows = await tx.roundReviewer.findMany({ where: { roundId, step }, select: { id: true } });
  return { type: 'ASKED', reviewerIds: rows.map(({ id }) => id) };
}

async function setStatus(tx: Tx, postId: string, statusId: string, approvedVersionId: string | null) {
  const before = await tx.post.findUniqueOrThrow({ where: { id: postId }, select: { statusId: true } });
  await tx.post.update({
    where: { id: postId },
    data: {
      statusId,
      approvedVersionId,
      revision: { increment: 1 },
      ...(before.statusId === statusId ? {} : { boardRank: await topRank(tx, statusId) }),
    },
  });
}

/** Loads the post for one of the approval buttons: it may be edited by this person and nobody was faster. */
async function loadPost(tx: Tx, viewer: PostViewer, workspaceId: string, postId: string, revision: number) {
  const post = await loadForChange(tx, viewer, workspaceId, postId);
  assertOpen(post);
  if (post.revision !== revision) throw new StaleRevision();
  return post;
}

export const approvalService = {
  /** What the request dialog starts with. */
  async proposal(viewer: PostViewer, workspaceId: string, postId: string) {
    const post = await loadForChange(prisma, viewer, workspaceId, postId);
    const statuses = reviewSteps(await ensureStatuses(workspaceId));
    const [rules, members, defaults] = await Promise.all([
      readApprovalRules(prisma, workspaceId),
      activeMembers(prisma, workspaceId),
      defaultApprovers(prisma, statuses),
    ]);
    const mayChange = rules.writerMayChange || can(viewer.role, 'workspace.manage');
    const others = members.filter((member) => member.userId !== post.authorId);
    const roles = [...new Set(others.map((member) => member.role))];
    return {
      steps: await Promise.all(
        statuses.map(async ({ id, name, color }) => {
          const { approvers, missing } = resolveApprovers(defaults.get(id)!, members, asAuthor(post.author));
          return {
            statusId: id,
            name,
            color,
            approvers,
            missing: await missingInWords(prisma, missing),
            // Where nobody is left, the writer must choose, whatever the setting says
            mayChange: mayChange || !approvers.length,
          };
        })
      ),
      members: others.map(({ userId, name, email, role }) => ({ userId, name, email, role })),
      roles: roles.map((role) => ({ role, people: others.filter((member) => member.role === role).length })),
      dueAt: rules.defaultDeadlineDays ? new Date(Date.now() + rules.defaultDeadlineDays * DAY_MS) : null,
    };
  },

  async request(viewer: PostViewer, workspaceId: string, postId: string, input: RequestInput): Promise<PostDetail> {
    return postsService.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadPost(tx, viewer, workspaceId, postId, input.revision);
      const statuses = reviewSteps(await readStatuses(tx, workspaceId));
      if (post.status.group === 'REVIEW') throw new HttpError(400, 'This post is in review already.');
      if (post.approvedVersionId) throw new HttpError(400, 'This post is approved already.');
      const content = contentOf(post);
      const problem = readyProblem(content);
      if (problem) throw new HttpError(400, problem);

      const sent = new Map(input.steps.map((step) => [step.statusId, step.approvers]));
      if (sent.size !== input.steps.length || sent.size !== statuses.length || !statuses.every(({ id }) => sent.has(id))) {
        throw new HttpError(400, 'The review steps have changed. Close this window and try again.');
      }
      const [rules, members, defaults] = await Promise.all([
        readApprovalRules(tx, workspaceId),
        activeMembers(tx, workspaceId),
        defaultApprovers(tx, statuses),
      ]);
      const mayChange = rules.writerMayChange || can(viewer.role, 'workspace.manage');

      const steps = [];
      for (const status of statuses) {
        const fromDefaults = mayChange
          ? null
          : resolveApprovers(defaults.get(status.id)!, members, asAuthor(post.author));
        const chosen = fromDefaults?.approvers.length
          ? { ...fromDefaults, missing: [] }
          : resolveApprovers(sent.get(status.id)!, members, asAuthor(post.author));
        if (chosen.missing.length) {
          throw new HttpError(400, `${status.name}: ${(await missingInWords(tx, chosen.missing)).join(' ')}`);
        }
        if (!chosen.approvers.length) {
          throw new HttpError(400, `Choose an approver for ${status.name}. The author does not count.`);
        }
        steps.push({ status, ...chosen });
      }

      const version = await addVersion(tx, postId, viewer.userId, 'APPROVAL', content);
      const round = await tx.approvalRound.create({
        data: {
          postId,
          versionId: version.id,
          requestedById: viewer.userId,
          note: input.note,
          dueAt: input.dueAt,
          approvers: {
            create: steps.flatMap(({ status, approvers }, step) =>
              approvers.map((approver, sequence) => ({
                step,
                sequence,
                statusId: status.id,
                stepName: status.name,
                ...toApproverRow(approver),
              }))
            ),
          },
        },
      });
      await setStatus(tx, postId, steps[0].status.id, null);
      await addEvent(tx, postId, viewer.userId, 'APPROVAL_REQUESTED', { stepName: steps[0].status.name });
      return [await addReviewers(tx, round.id, 0, steps[0].people)];
    });
  },

  /** An answer in the app or by link. `runEffects` is left to the caller. */
  async decideInTransaction(
    tx: Tx,
    postId: string,
    actor: ReviewActor,
    at: { roundId: string; step: number },
    input: AnswerInput
  ): Promise<ApprovalEffect[]> {
    await lockPost(tx, postId);
    const round = await tx.approvalRound.findFirst({ where: { id: at.roundId, postId }, include: ROUND_INCLUDE });
    if (!round || round.state !== 'OPEN' || round.currentStep !== at.step) throw new StaleRevision();
    const post = await tx.post.findUniqueOrThrow({
      where: { id: postId },
      include: { author: { select: { id: true, email: true } } },
    });

    const reviewers = reviewersOf(round);
    const approvers = approversOf(round);
    const me = reviewers.find((r) =>
      actor.kind === 'APP' ? r.userId === actor.viewer.userId : r.id === actor.reviewerId
    );
    const members = await activeMembers(tx, post.workspaceId);
    if (!me || !isEligible(me, approvers, members.find((member) => member.userId === me.userId))) {
      throw new HttpError(403, 'You are not asked to review this post.');
    }
    if (me.decision === input.decision) return [];
    if (me.decision) {
      throw new HttpError(400, 'You have answered already. Write a comment if something should change.');
    }

    const by: Actor =
      actor.kind === 'APP' ? { userId: actor.viewer.userId } : { userId: null, linkEmail: me.email };
    const comment = input.comment
      ? await tx.postComment.create({
          data: {
            postId,
            authorId: by.userId,
            linkEmail: by.linkEmail,
            text: input.comment,
            roundId: round.id,
            step: round.currentStep,
          },
        })
      : null;
    await tx.roundReviewer.update({
      where: { id: me.id },
      data: { decision: input.decision, channel: actor.kind, decidedAt: new Date(), commentId: comment?.id },
    });
    const stepName = round.approvers.find((row) => row.step === round.currentStep)!.stepName;
    const event = { stepName, linkEmail: by.linkEmail };
    const endRound = (state: 'APPROVED' | 'CHANGES_REQUESTED') =>
      tx.approvalRound.update({ where: { id: round.id }, data: { state, endedAt: new Date() } });
    const backToPreparing = async () =>
      setStatus(tx, postId, (await firstStatus(tx, post.workspaceId, 'PREPARING')).id, null);

    if (input.decision === 'CHANGES_REQUESTED') {
      await endRound('CHANGES_REQUESTED');
      await backToPreparing();
      await addEvent(tx, postId, by.userId, 'CHANGES_REQUESTED', event);
      return [{ type: 'CHANGES_REQUESTED', postId, actor: by, comment: input.comment! }];
    }

    const answered = reviewers.map((r) => (r.id === me.id ? { ...r, decision: input.decision } : r));
    const { done } = stepProgress(approvers, answered);
    if (!done) {
      await addEvent(tx, postId, by.userId, 'STEP_APPROVED', { ...event, done });
      return [];
    }

    const nextStep = round.currentStep + 1;
    const next = round.approvers.filter((row) => row.step === nextStep);
    if (!next.length) {
      await endRound('APPROVED');
      const ready = await firstStatus(tx, post.workspaceId, 'READY');
      await setStatus(tx, postId, ready.id, round.versionId);
      await addEvent(tx, postId, by.userId, 'STEP_APPROVED', { ...event, done, to: ready.name });
      return [{ type: 'APPROVED', postId, actor: by, withoutReview: false }];
    }

    const { people } = resolveApprovers(next.map(toApprover), members, asAuthor(post.author));
    await addEvent(tx, postId, by.userId, 'STEP_APPROVED', { ...event, done, to: people.length ? next[0].stepName : undefined });
    if (!people.length) {
      // Going on would mean that nobody approves this step
      await endOpenRound(tx, postId, null, 'NOBODY_LEFT', next[0].stepName);
      await backToPreparing();
      return [{ type: 'STOPPED', postId, stepName: next[0].stepName }];
    }
    await tx.approvalRound.update({ where: { id: round.id }, data: { currentStep: nextStep } });
    const status = next[0].statusId ?? (await firstStatus(tx, post.workspaceId, 'REVIEW')).id;
    await setStatus(tx, postId, status, null);
    return [await addReviewers(tx, round.id, nextStep, people)];
  },

  async decide(
    viewer: PostViewer,
    workspaceId: string,
    postId: string,
    input: AnswerInput & { roundId: string; step: number }
  ): Promise<PostDetail> {
    // Whether this person sees the post at all
    await postsService.get(viewer, workspaceId, postId);
    return postsService.change(viewer, workspaceId, postId, (tx) =>
      this.decideInTransaction(tx, postId, { kind: 'APP', viewer }, input, input)
    );
  },

  /** Opens a locked post for changes. Ends its round or its approval. */
  async edit(
    viewer: PostViewer,
    workspaceId: string,
    postId: string,
    input: { revision: number; statusId?: string }
  ): Promise<PostDetail> {
    return postsService.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadPost(tx, viewer, workspaceId, postId, input.revision);
      if (post.status.group === 'PREPARING') throw new HttpError(400, 'This post can be changed already.');
      const target = input.statusId
        ? await tx.postStatus.findFirst({ where: { id: input.statusId, workspaceId, group: 'PREPARING' } })
        : await firstStatus(tx, workspaceId, 'PREPARING');
      if (!target) throw new HttpError(400, 'Choose a status in which posts are written.');
      const effects = await endOpenRound(tx, postId, viewer.userId, 'EDIT');
      await setStatus(tx, postId, target.id, null);
      await addEvent(tx, postId, viewer.userId, 'STATUS_CHANGED', { from: post.status.name, to: target.name });
      return effects;
    });
  },

  /** Goes on to a later step of the review without the answers of the present one. */
  async skip(viewer: PostViewer, workspaceId: string, postId: string, input: SkipInput): Promise<PostDetail> {
    if (!can(viewer.role, 'approval.override')) throw new HttpError(403, 'Forbidden');
    return postsService.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadPost(tx, viewer, workspaceId, postId, input.revision);
      const round = await tx.approvalRound.findFirst({ where: { postId, state: 'OPEN' }, include: ROUND_INCLUDE });
      if (!round) throw new HttpError(400, 'This post is not in review.');
      const target = round.approvers.find((row) => row.statusId === input.statusId);
      if (!target) throw new HttpError(400, 'This status is not a step of this review.');
      if (target.step <= round.currentStep) {
        throw new HttpError(400, 'A review only goes forward. Choose Edit to start it again.');
      }
      const { people } = resolveApprovers(approversOf(round, target.step), await activeMembers(tx, workspaceId), asAuthor(post.author));
      if (!people.length) {
        throw new HttpError(400, `Nobody can be asked in ${target.stepName}. Choose Edit and ask someone else.`);
      }

      const skipped = round.approvers.filter((row) => row.step >= round.currentStep && row.step < target.step);
      const stepName = [...new Map(skipped.map((row) => [row.step, row.stepName])).values()].join(', ');
      await tx.approvalRound.update({ where: { id: round.id }, data: { currentStep: target.step } });
      await setStatus(tx, postId, input.statusId, null);
      await addEvent(tx, postId, viewer.userId, 'STEP_SKIPPED', { stepName, to: target.stepName, reason: input.reason });

      // Whoever is asked again in the new step must not read at the same time that nothing is needed
      const released = reviewersOf(round).filter(
        (reviewer) => !reviewer.decision && !people.some((person) => person.email === reviewer.email)
      );
      return [
        { type: 'CANCELLED', reviewerIds: released.map(({ id }) => id), actorId: viewer.userId },
        await addReviewers(tx, round.id, target.step, people),
      ];
    });
  },

  /** Approves without asking the reviewers. */
  async override(
    viewer: PostViewer,
    workspaceId: string,
    postId: string,
    input: OverrideInput
  ): Promise<PostDetail> {
    if (!can(viewer.role, 'approval.override')) throw new HttpError(403, 'Forbidden');
    return postsService.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadPost(tx, viewer, workspaceId, postId, input.revision);
      if (post.approvedVersionId) throw new HttpError(400, 'This post is approved already.');
      const content = contentOf(post);
      const problem = readyProblem(content);
      if (problem) throw new HttpError(400, problem);
      const chosen =
        input.statusId &&
        (await tx.postStatus.findFirst({ where: { id: input.statusId, workspaceId, group: 'READY' } }));
      if (input.statusId && !chosen) throw new HttpError(400, 'Choose a status for approved posts.');
      const effects = await endOpenRound(tx, postId, viewer.userId, 'OVERRIDE');
      const version = await addVersion(tx, postId, viewer.userId, 'APPROVAL', content);
      const status =
        chosen || (post.status.group === 'READY' ? post.status : await firstStatus(tx, workspaceId, 'READY'));
      await setStatus(tx, postId, status.id, version.id);
      await addEvent(tx, postId, viewer.userId, 'APPROVED_WITHOUT_REVIEW', { reason: input.reason });
      return [...effects, { type: 'APPROVED', postId, actor: { userId: viewer.userId }, withoutReview: true }];
    });
  },
};
export type ApprovalProposal = Awaited<ReturnType<typeof approvalService.proposal>>;
