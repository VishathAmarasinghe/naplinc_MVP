import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { activeMembers, approversOf, reviewersOf, ROUND_INCLUDE, type Actor } from '../approval/approvalRecords';
import { isEligible } from '../approval/approvalRules';
import { commentMail, notificationsService } from '../notifications/notifications.service';
import { can } from '../workspaces/permissions';
import { excerptOf, nameOf, PERSON, postNotFound, toPerson, type PostViewer } from './postRecords';
import { visibleComments, visiblePosts } from './postVisibility';

const EXCERPT_LENGTH = 200;

async function loadPost(viewer: PostViewer, workspaceId: string, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId, ...visiblePosts(viewer) },
    select: { id: true, workspaceId: true, authorId: true, archivedAt: true },
  });
  if (!post) throw postNotFound();
  return post;
}

async function loadOpenPost(viewer: PostViewer, workspaceId: string, postId: string) {
  const post = await loadPost(viewer, workspaceId, postId);
  if (post.archivedAt) throw new HttpError(400, 'This post is archived. Restore it first.');
  return post;
}

/** Oldest first. */
async function readComments(viewer: PostViewer, postId: string) {
  const rows = await prisma.postComment.findMany({
    where: await visibleComments(viewer, [postId]),
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { author: PERSON },
  });
  const seesAll = can(viewer.role, 'posts.readAll');
  return rows.map(({ id, parentId, author, linkEmail, text, resolvedAt, createdAt }) => ({
    id,
    parentId,
    author: toPerson(author),
    /** Written with the review link sent to this address. Clients do not learn the address of others. */
    linkEmail: linkEmail && (seesAll ? linkEmail : 'Another reviewer'),
    text,
    resolvedAt,
    createdAt,
  }));
}

export async function listComments(viewer: PostViewer, workspaceId: string, postId: string) {
  await loadPost(viewer, workspaceId, postId);
  return readComments(viewer, postId);
}

/** Whether this person was asked in the step that is open now, and may still answer. */
async function isBeingAsked(viewer: PostViewer, workspaceId: string, round: NonNullable<OpenRound>) {
  const me = reviewersOf(round).find((reviewer) => reviewer.userId === viewer.userId);
  if (!me) return false;
  const members = await activeMembers(prisma, workspaceId);
  return isEligible(me, approversOf(round), members.find((member) => member.userId === viewer.userId));
}

const openRoundOf = (postId: string) =>
  prisma.approvalRound.findFirst({ where: { postId, state: 'OPEN' }, include: ROUND_INCLUDE });
type OpenRound = Awaited<ReturnType<typeof openRoundOf>>;

/** Stores a comment and tells the author of the post. */
export async function createComment(
  post: { id: string; workspaceId: string; authorId: string | null },
  by: Actor,
  input: { text: string; parentId?: string; roundId?: string | null; step?: number | null }
): Promise<void> {
  const comment = await prisma.postComment.create({
    data: {
      postId: post.id,
      authorId: by.userId,
      linkEmail: by.linkEmail,
      parentId: input.parentId,
      text: input.text,
      roundId: input.roundId,
      step: input.step,
    },
    include: { author: PERSON },
  });
  if (!post.authorId || post.authorId === by.userId) return;
  const data = {
    actorName: comment.author ? nameOf(comment.author) : (by.linkEmail ?? 'Someone'),
    excerpt: excerptOf(input.text, EXCERPT_LENGTH),
  };
  await notificationsService.notify({
    userId: post.authorId,
    workspaceId: post.workspaceId,
    type: 'POST_COMMENT',
    postId: post.id,
    data,
    mail: commentMail(data),
    once: true,
  });
}

export async function addComment(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  input: { text: string; parentId?: string }
) {
  const post = await loadOpenPost(viewer, workspaceId, postId);
  const round = await openRoundOf(postId);
  if (!can(viewer.role, 'posts.readAll') && !(round && (await isBeingAsked(viewer, workspaceId, round)))) {
    throw new HttpError(403, 'You can comment while the post waits for your review.');
  }
  const parent = input.parentId
    ? await prisma.postComment.findFirst({
        where: { AND: [{ id: input.parentId }, await visibleComments(viewer, [postId])] },
      })
    : null;
  if (input.parentId && !parent) throw new HttpError(400, 'The comment you answer does not exist.');
  if (parent?.parentId) throw new HttpError(400, 'Answer the first comment of the thread.');
  // An answer belongs to the step of its thread, so whoever reads the thread reads the answer
  const place = parent
    ? { roundId: parent.roundId, step: parent.step }
    : { roundId: round?.id, step: round?.currentStep };
  await createComment(post, { userId: viewer.userId }, { ...input, ...place });
  return readComments(viewer, postId);
}

export async function resolveComment(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  commentId: string,
  resolved: boolean
) {
  const post = await loadOpenPost(viewer, workspaceId, postId);
  const comment = await prisma.postComment.findFirst({
    where: { AND: [{ id: commentId }, await visibleComments(viewer, [postId])] },
  });
  if (!comment) throw new HttpError(404, 'This comment does not exist.');
  const allowed =
    comment.authorId === viewer.userId || post.authorId === viewer.userId || can(viewer.role, 'posts.editAny');
  if (!allowed) throw new HttpError(403, 'Forbidden');
  if (comment.parentId) throw new HttpError(400, 'Only a whole thread can be solved.');
  await prisma.postComment.update({
    where: { id: commentId },
    data: { resolvedAt: resolved ? new Date() : null, resolvedById: resolved ? viewer.userId : null },
  });
  return readComments(viewer, postId);
}
