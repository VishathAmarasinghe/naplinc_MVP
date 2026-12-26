import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { notificationsService } from '../notifications/notifications.service';
import { can } from '../workspaces/permissions';
import { toPerson, type PostViewer } from './posts.service';

const EXCERPT_LENGTH = 200;

function excerptOf(text: string): string {
  const letters = Array.from(text);
  return letters.length <= EXCERPT_LENGTH ? text : `${letters.slice(0, EXCERPT_LENGTH - 1).join('')}…`;
}

async function loadPost(workspaceId: string, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, workspaceId },
    select: { id: true, authorId: true, archivedAt: true },
  });
  if (!post) throw new HttpError(404, 'This post does not exist or was deleted.');
  return post;
}

async function loadOpenPost(workspaceId: string, postId: string) {
  const post = await loadPost(workspaceId, postId);
  if (post.archivedAt) throw new HttpError(400, 'This post is archived. Restore it first.');
  return post;
}

/** Oldest first. */
async function readComments(postId: string) {
  const rows = await prisma.postComment.findMany({
    where: { postId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { author: { select: { id: true, name: true, email: true, imageUrl: true } } },
  });
  return rows.map(({ id, parentId, author, text, resolvedAt, createdAt }) => ({
    id,
    parentId,
    author: toPerson(author),
    text,
    resolvedAt,
    createdAt,
  }));
}

export async function listComments(workspaceId: string, postId: string) {
  await loadPost(workspaceId, postId);
  return readComments(postId);
}

export async function addComment(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  input: { text: string; parentId?: string }
) {
  const post = await loadOpenPost(workspaceId, postId);
  if (input.parentId) {
    const parent = await prisma.postComment.findFirst({ where: { id: input.parentId, postId } });
    if (!parent) throw new HttpError(400, 'The comment you answer does not exist.');
    if (parent.parentId) throw new HttpError(400, 'Answer the first comment of the thread.');
  }
  const comment = await prisma.postComment.create({
    data: { postId, authorId: viewer.userId, parentId: input.parentId, text: input.text },
    include: { author: { select: { id: true, name: true, email: true, imageUrl: true } } },
  });
  if (post.authorId && post.authorId !== viewer.userId) {
    await notificationsService.notify({
      userId: post.authorId,
      workspaceId,
      type: 'POST_COMMENT',
      postId,
      data: { actorName: toPerson(comment.author)?.name ?? 'Someone', excerpt: excerptOf(input.text) },
    });
  }
  return readComments(postId);
}

export async function resolveComment(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  commentId: string,
  resolved: boolean
) {
  const post = await loadOpenPost(workspaceId, postId);
  const comment = await prisma.postComment.findFirst({ where: { id: commentId, postId } });
  if (!comment) throw new HttpError(404, 'This comment does not exist.');
  const allowed =
    comment.authorId === viewer.userId || post.authorId === viewer.userId || can(viewer.role, 'posts.editAny');
  if (!allowed) throw new HttpError(403, 'Forbidden');
  if (comment.parentId) throw new HttpError(400, 'Only a whole thread can be solved.');
  await prisma.postComment.update({
    where: { id: commentId },
    data: { resolvedAt: resolved ? new Date() : null, resolvedById: resolved ? viewer.userId : null },
  });
  return readComments(postId);
}
