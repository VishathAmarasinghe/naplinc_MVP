import type { NotificationType, Prisma } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { sendMail } from '../../shared/mail';
import type { Mail } from '../../shared/mail/mailTemplate';
import { notificationsService } from '../notifications/notifications.service';
import { excerptOf, loadForChange, nameOf, type PostViewer } from '../posts/postRecords';
import type { PostContent } from '../posts/postRules';
import {
  approvedMail,
  cancelledMail,
  changesMail,
  reminderMail,
  requestMail,
  stoppedMail,
  type PostInMail,
} from './approvalMail';
import {
  activeMembers,
  approversOf,
  reviewersOf,
  ROUND_INCLUDE,
  type Actor,
  type ApprovalEffect,
} from './approvalRecords';
import { isEligible, isNeeded } from './approvalRules';
import { createReviewLink } from './reviewLinks';

const RESEND_AFTER_MS = 60_000;
const EXCERPT_LENGTH = 200;
const NAME = { select: { name: true, email: true } } as const;

type ReviewMailKind = 'REQUEST' | 'AGAIN' | 'DAY_BEFORE' | 'DUE';

const logFailure = (what: string) => (error: unknown) =>
  console.error(`[approval] ${what} failed:`, error instanceof Error ? error.message : error);

async function postInMail(
  content: PostContent,
  authorName: string
): Promise<PostInMail> {
  const [profile, assets] = await Promise.all([
    content.profileId ? prisma.linkedInConnection.findUnique({ where: { id: content.profileId } }) : null,
    prisma.workspaceUploadAsset.findMany({
      where: { id: { in: content.media.map((m) => m.assetId) } },
      select: { mimeType: true },
    }),
  ]);
  const hasPdf = assets.some((asset) => asset.mimeType === 'application/pdf');
  return {
    authorName: profile?.displayName || authorName,
    text: content.text,
    images: hasPdf ? 0 : assets.length,
    pdfTitle: hasPdf ? (content.mediaTitle ?? '') : null,
  };
}

const REVIEWER_INCLUDE = {
  round: { include: { version: true, requestedBy: NAME, post: { include: { author: NAME } } } },
} satisfies Prisma.RoundReviewerInclude;
type ReviewerRow = Prisma.RoundReviewerGetPayload<{ include: typeof REVIEWER_INCLUDE }>;

const readReviewers = (ids: string[]) =>
  prisma.roundReviewer.findMany({ where: { id: { in: ids } }, include: REVIEWER_INCLUDE });

const requesterOf = ({ round }: ReviewerRow) => {
  const person = round.requestedBy ?? round.post.author;
  return person ? nameOf(person) : 'The team';
};
const reviewedPost = ({ round }: ReviewerRow) =>
  postInMail(round.version.content as unknown as PostContent, round.post.author ? nameOf(round.post.author) : 'The author');

/** Sends one review email with a link of its own, and remembers whether the mail server took it. */
async function sendReviewMail(reviewer: ReviewerRow, kind: ReviewMailKind): Promise<boolean> {
  const setState = (data: Prisma.RoundReviewerUpdateManyMutationInput) =>
    prisma.roundReviewer.updateMany({ where: { id: reviewer.id }, data });
  try {
    await setState({ mailState: 'PENDING', mailedAt: new Date() });
    const input = {
      requestedBy: requesterOf(reviewer),
      note: reviewer.round.note,
      dueAt: reviewer.round.dueAt,
      post: await reviewedPost(reviewer),
      url: await createReviewLink(reviewer.id),
    };
    await sendMail(reviewer.email, kind === 'REQUEST' ? requestMail(input) : reminderMail(input, kind));
    await setState({ mailState: 'SENT' });
    return true;
  } catch (error) {
    // Only the id: the log must hold neither the link nor its token
    logFailure(`email to reviewer ${reviewer.id}`)(error);
    await setState({ mailState: 'FAILED' }).catch(logFailure('mail state'));
    return false;
  }
}

/** The entry in the app, for reviewers who are members. Their email is a separate one. */
async function tellReviewer(reviewer: ReviewerRow, type: NotificationType, actorName: string) {
  if (!reviewer.userId) return;
  const { text } = reviewer.round.version.content as unknown as PostContent;
  await notificationsService.notify({
    userId: reviewer.userId,
    workspaceId: reviewer.round.post.workspaceId,
    postId: reviewer.round.postId,
    type,
    data: { actorName, excerpt: excerptOf(reviewer.round.note ?? text, EXCERPT_LENGTH) },
    mail: null,
  });
}

async function actorName({ userId, linkEmail }: Actor): Promise<string> {
  if (linkEmail) return linkEmail;
  const user = userId ? await prisma.user.findUnique({ where: { id: userId }, ...NAME }) : null;
  return user ? nameOf(user) : 'Someone';
}

/** Tells the author, in the app and by email, unless they did it themselves. */
async function tellAuthor(effect: Exclude<ApprovalEffect, { type: 'ASKED' | 'CANCELLED' }>) {
  const post = await prisma.post.findUnique({
    where: { id: effect.postId },
    include: { author: NAME, media: { orderBy: { sequence: 'asc' } } },
  });
  if (!post?.authorId || !post.author) return;
  if ('actor' in effect && effect.actor.userId === post.authorId) return;

  const { text, media, mediaTitle, profileId } = post;
  const shown = await postInMail({ text, media, mediaTitle, profileId }, nameOf(post.author));
  const by = 'actor' in effect ? await actorName(effect.actor) : 'Naplinc';
  const [type, data, mail]: [NotificationType, { excerpt: string; stepName?: string }, (url: string) => Mail] =
    effect.type === 'APPROVED'
      ? [
          'POST_APPROVED',
          { excerpt: text },
          (url) => approvedMail({ actorName: by, withoutReview: effect.withoutReview, post: shown, url }),
        ]
      : effect.type === 'CHANGES_REQUESTED'
        ? [
            'CHANGES_REQUESTED',
            { excerpt: effect.comment },
            (url) => changesMail({ actorName: by, comment: effect.comment, post: shown, url }),
          ]
        : [
            'APPROVAL_CANCELLED',
            { excerpt: `Nobody is left to ask in ${effect.stepName}.`, stepName: effect.stepName },
            (url) => stoppedMail({ stepName: effect.stepName, post: shown, url }),
          ];
  await notificationsService.notify({
    userId: post.authorId,
    workspaceId: post.workspaceId,
    postId: post.id,
    type,
    data: { ...data, actorName: by, excerpt: excerptOf(data.excerpt, EXCERPT_LENGTH) },
    mail,
  });
}

async function runEffect(effect: ApprovalEffect): Promise<void> {
  if (effect.type === 'ASKED') {
    const reviewers = await readReviewers(effect.reviewerIds);
    for (const reviewer of reviewers) await tellReviewer(reviewer, 'APPROVAL_REQUESTED', requesterOf(reviewer));
    // In the background: the writer does not wait for the mail server, and sees the state of each email
    for (const reviewer of reviewers) void sendReviewMail(reviewer, 'REQUEST');
    return;
  }
  if (effect.type === 'CANCELLED') {
    const by = await actorName({ userId: effect.actorId });
    const reviewers = (await readReviewers(effect.reviewerIds)).filter((r) => !r.userId || r.userId !== effect.actorId);
    for (const reviewer of reviewers) {
      await tellReviewer(reviewer, 'APPROVAL_CANCELLED', by);
      void reviewedPost(reviewer)
        .then((post) => sendMail(reviewer.email, cancelledMail({ actorName: by, post })))
        .catch(logFailure(`email to reviewer ${reviewer.id}`));
    }
    return;
  }
  await tellAuthor(effect);
}

/** Tells people what happened. Runs after the transaction; an error here never undoes a decision. */
export async function runEffects(effects: ApprovalEffect[]): Promise<void> {
  for (const effect of effects) await runEffect(effect).catch(logFailure(effect.type));
}

/** Reminds the people of the present step whose answer is still missing. Answers how many emails went out. */
export async function remindRound(roundId: string, kind: 'DAY_BEFORE' | 'DUE'): Promise<number> {
  const round = await prisma.approvalRound.findFirst({
    where: { id: roundId, state: 'OPEN', post: { archivedAt: null } },
    include: { ...ROUND_INCLUDE, post: { select: { workspaceId: true } } },
  });
  if (!round) return 0;
  const members = await activeMembers(prisma, round.post.workspaceId);
  const approvers = approversOf(round);
  const asked = reviewersOf(round);
  const waiting = asked.filter(
    (r) => isNeeded(r, approvers, asked) && isEligible(r, approvers, members.find((m) => m.userId === r.userId))
  );
  let sent = 0;
  for (const reviewer of await readReviewers(waiting.map(({ id }) => id))) {
    await tellReviewer(reviewer, 'APPROVAL_REMINDER', requesterOf(reviewer)).catch(logFailure('reminder'));
    if (await sendReviewMail(reviewer, kind)) sent += 1;
  }
  return sent;
}

/** "Send again" by the writer. */
export async function remindReviewer(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  reviewerId: string
): Promise<void> {
  await loadForChange(prisma, viewer, workspaceId, postId);
  const round = await prisma.approvalRound.findFirst({ where: { postId, state: 'OPEN' }, include: ROUND_INCLUDE });
  const asked = round ? reviewersOf(round) : [];
  const reviewer = asked.find(({ id }) => id === reviewerId);
  if (!round || !reviewer) throw new HttpError(400, 'This review has ended.');
  const approvers = approversOf(round);
  const members = await activeMembers(prisma, workspaceId);
  if (!isNeeded(reviewer, approvers, asked)) throw new HttpError(400, 'The answer of this person is no longer needed.');
  if (!isEligible(reviewer, approvers, members.find((m) => m.userId === reviewer.userId))) {
    throw new HttpError(400, `${reviewer.name} can no longer review this post. Choose Edit and ask someone else.`);
  }

  // Claimed in one step, so that a double click sends one email. A failed one may be tried again at once.
  const now = new Date();
  const recently = new Date(now.getTime() - RESEND_AFTER_MS);
  const { count } = await prisma.roundReviewer.updateMany({
    where: {
      id: reviewerId,
      OR: [
        { mailState: 'FAILED' },
        { mailedAt: { lte: recently } },
        { mailedAt: null, createdAt: { lte: recently } },
      ],
    },
    data: { mailState: 'PENDING', mailedAt: now },
  });
  if (!count) throw new HttpError(400, 'An email was sent a moment ago. Try again in a minute.');
  const [row] = await readReviewers([reviewerId]);
  // Whoever never got the first email needs the request, not a reminder
  const arrived = reviewer.mailState === 'SENT';
  if (arrived) await tellReviewer(row, 'APPROVAL_REMINDER', requesterOf(row));
  if (!(await sendReviewMail(row, arrived ? 'AGAIN' : 'REQUEST'))) {
    throw new HttpError(502, 'The email could not be sent. Please try again later.');
  }
}
