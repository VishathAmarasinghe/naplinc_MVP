import prisma from '../../shared/database/prisma';
import { config } from '../../shared/config';
import { HttpError } from '../../shared/http/httpError';
import { createComment } from '../posts/postComments.service';
import { nameOf, PERSON, StaleRevision } from '../posts/postRecords';
import type { PostContent } from '../posts/postRules';
import { approvalService } from './approval.service';
import { runEffects } from './approvalEffects';
import { activeMembers, approversOf, ROUND_INCLUDE } from './approvalRecords';
import { isEligible, LINK_DAYS } from './approvalRules';
import type { AnswerInput } from './approval.validation';
import { findReviewLink } from './reviewLinks';

/** Everything the page behind an email link learns. Nothing about the workspace or other reviewers. */
export type ReviewPageDto = {
  post: {
    text: string;
    media: { url: string; mimeType: string; altText: string }[];
    mediaTitle: string | null;
    authorName: string;
    authorImageUrl: string | null;
  };
  note: string | null;
  dueAt: Date | null;
  requestedBy: string;
  sentTo: string;
  decision: 'APPROVED' | 'CHANGES_REQUESTED' | null;
  comments: { author: string; text: string; createdAt: Date; mine: boolean }[];
};

type Link = NonNullable<Awaited<ReturnType<typeof findReviewLink>>>;

const ended = (sentence: string) => new HttpError(410, sentence);
const REVIEW_ENDED = 'This review has ended. There is nothing left for you to do.';

/** Why this link no longer works, or nothing. */
async function assertLinkOpen({ reviewer, expiresAt }: Link): Promise<void> {
  const { round } = reviewer;
  if (round.state === 'APPROVED') throw ended('This post is approved. There is nothing left for you to do.');
  if (round.state === 'CHANGES_REQUESTED') {
    throw ended('Changes were requested for this post. You will get a new email when it is ready again.');
  }
  if (round.state === 'CANCELLED') {
    throw ended('The writer is changing the post. You will get a new email if it needs your review again.');
  }
  if (round.currentStep !== reviewer.step) throw ended('This review step is finished. There is nothing left for you to do.');
  if (expiresAt <= new Date()) {
    throw ended(`This link is older than ${LINK_DAYS} days. Ask the sender for a new one.`);
  }
  const full = await prisma.approvalRound.findUniqueOrThrow({
    where: { id: round.id },
    include: { ...ROUND_INCLUDE, post: { select: { workspaceId: true, archivedAt: true } } },
  });
  const members = await activeMembers(prisma, full.post.workspaceId);
  const member = members.find((m) => m.userId === reviewer.userId);
  if (full.post.archivedAt || !isEligible(reviewer, approversOf(full), member)) throw ended(REVIEW_ENDED);
}

async function loadLink(token: unknown): Promise<Link> {
  const link = await findReviewLink(token);
  if (!link) throw new HttpError(404, 'This link does not work.');
  return link;
}

async function toPage({ reviewer }: Link): Promise<ReviewPageDto> {
  const [round, comments, { decision }] = await Promise.all([
    prisma.approvalRound.findUniqueOrThrow({
      where: { id: reviewer.roundId },
      include: { version: true, requestedBy: PERSON, post: { include: { author: PERSON } } },
    }),
    prisma.postComment.findMany({
      where: { roundId: reviewer.roundId, step: reviewer.step },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { author: PERSON },
    }),
    prisma.roundReviewer.findUniqueOrThrow({ where: { id: reviewer.id }, select: { decision: true } }),
  ]);
  // The version that was sent, never the post as it is now
  const content = round.version.content as unknown as PostContent;
  const [assets, profile] = await Promise.all([
    prisma.workspaceUploadAsset.findMany({
      where: { workspaceId: round.post.workspaceId, id: { in: content.media.map((m) => m.assetId) } },
      select: { id: true, url: true, mimeType: true },
    }),
    content.profileId ? prisma.linkedInConnection.findUnique({ where: { id: content.profileId } }) : null,
  ]);
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const { author } = round.post;
  const imageUrl = profile ? profile.avatarUrl : (author?.imageUrl ?? null);
  const requester = round.requestedBy ?? author;
  return {
    post: {
      text: content.text,
      media: content.media.flatMap(({ assetId, altText }) => {
        const asset = byId.get(assetId);
        return asset ? [{ url: asset.url, mimeType: asset.mimeType, altText }] : [];
      }),
      mediaTitle: content.mediaTitle,
      authorName: profile?.displayName || (author ? nameOf(author) : 'The author'),
      // The page loads nothing from other hosts, which would learn who reads it
      authorImageUrl: imageUrl?.startsWith(`${config.publicBaseUrl}/`) ? imageUrl : null,
    },
    note: round.note,
    dueAt: round.dueAt,
    requestedBy: requester ? nameOf(requester) : 'The team',
    sentTo: reviewer.email,
    decision,
    comments: comments.map((comment) => {
      const mine =
        comment.linkEmail === reviewer.email ||
        (comment.authorId !== null && comment.authorId === reviewer.userId);
      const isTeam = comment.author && !comment.linkEmail;
      return {
        author: mine ? 'You' : isTeam ? nameOf(comment.author!) : 'Another reviewer',
        text: comment.text,
        createdAt: comment.createdAt,
        mine,
      };
    }),
  };
}

export const reviewService = {
  async read(token: unknown): Promise<ReviewPageDto> {
    const link = await loadLink(token);
    await assertLinkOpen(link);
    return toPage(link);
  },

  async decide(token: unknown, input: AnswerInput): Promise<ReviewPageDto> {
    const link = await loadLink(token);
    await assertLinkOpen(link);
    const { reviewer } = link;
    try {
      const effects = await prisma.$transaction(
        (tx) =>
          approvalService.decideInTransaction(
            tx,
            reviewer.round.postId,
            { kind: 'LINK', reviewerId: reviewer.id },
            { roundId: reviewer.roundId, step: reviewer.step },
            input
          ),
        { timeout: 15_000 }
      );
      await runEffects(effects);
    } catch (error) {
      // The round ended between the two looks: say why
      if (error instanceof StaleRevision) {
        await assertLinkOpen(await loadLink(token));
        throw ended(REVIEW_ENDED);
      }
      if (error instanceof HttpError && error.status === 403) throw ended(REVIEW_ENDED);
      throw error;
    }
    return toPage(link);
  },

  async comment(token: unknown, text: string): Promise<ReviewPageDto> {
    const link = await loadLink(token);
    await assertLinkOpen(link);
    const { reviewer } = link;
    const post = await prisma.post.findUniqueOrThrow({
      where: { id: reviewer.round.postId },
      select: { id: true, workspaceId: true, authorId: true },
    });
    await createComment(
      post,
      { userId: null, linkEmail: reviewer.email },
      { text, roundId: reviewer.roundId, step: reviewer.step }
    );
    return toPage(link);
  },
};
