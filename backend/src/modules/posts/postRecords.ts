import type { PostEventType, PostStatus, PostVersionReason, Prisma, WorkspaceMemberRole } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { inBoardOrder } from '../statuses/statusRules';
import { rankAtTop } from './boardRules';
import { canEditPost, DEFAULT_STATUSES, type PostContent } from './postRules';

/** What posts and approvals share: reading and writing the rows of one post. */

export type PostViewer = { userId: string; role: WorkspaceMemberRole };
export type Tx = Prisma.TransactionClient;

export const PERSON = { select: { id: true, name: true, email: true, imageUrl: true } } as const;
export const MEDIA = {
  orderBy: { sequence: 'asc' },
  select: { assetId: true, altText: true, asset: { select: { url: true, mimeType: true } } },
} as const;

type PersonRow = { id: string; name: string | null; email: string; imageUrl: string | null };
export const nameOf = (row: { name: string | null; email: string }) => row.name?.trim() || row.email.split('@')[0];
export const toPerson = (row: PersonRow | null) => row && { id: row.id, name: nameOf(row), imageUrl: row.imageUrl };

export const contentOf = (post: {
  text: string;
  mediaTitle: string | null;
  profileId: string | null;
  media: { assetId: string; altText: string }[];
}): PostContent => ({
  text: post.text,
  media: post.media.map(({ assetId, altText }) => ({ assetId, altText })),
  mediaTitle: post.mediaTitle,
  profileId: post.profileId,
});

/** The start of a text, cut between letters and never inside an emoji. */
export function excerptOf(text: string, length: number): string {
  const letters = Array.from(text);
  return letters.length <= length ? text : `${letters.slice(0, length - 1).join('')}…`;
}

/** Someone else changed the post first. Becomes a 409 with the present post. */
export class StaleRevision extends Error {}

export const postNotFound = () => new HttpError(404, 'This post does not exist or was deleted.');

/**
 * Keeps changes to the statuses of a workspace apart from changes to its posts: posts share the lock,
 * whoever changes the statuses has it alone. It comes before every other lock, and statuses are read after it.
 */
export async function lockStatuses(tx: Tx, workspaceId: string, mode: 'SHARED' | 'EXCLUSIVE'): Promise<void> {
  // The functions answer `void`, which only $executeRaw can take
  if (mode === 'SHARED') await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${workspaceId}, 0))`;
  else await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${workspaceId}, 0))`;
}

/** The first thing in every transaction that changes a post or its approval, so that they run one after another. */
export async function lockPost(tx: Tx, postId: string): Promise<void> {
  const post = await tx.post.findUnique({ where: { id: postId }, select: { workspaceId: true } });
  if (post) await lockStatuses(tx, post.workspaceId, 'SHARED');
  await tx.$queryRaw`SELECT id FROM posts WHERE id = ${postId} FOR UPDATE`;
}

/** The post for a change: in this workspace, and this person may edit it. */
export async function loadForChange(tx: Tx, viewer: PostViewer, workspaceId: string, postId: string) {
  const post = await tx.post.findFirst({
    where: { id: postId, workspaceId },
    include: { status: true, media: MEDIA, author: PERSON },
  });
  if (!post) throw postNotFound();
  if (!canEditPost(viewer.role, post.authorId === viewer.userId)) throw new HttpError(403, 'Forbidden');
  return post;
}
export type LoadedPost = Awaited<ReturnType<typeof loadForChange>>;

export function assertOpen(post: Pick<LoadedPost, 'archivedAt' | 'status'>) {
  if (post.archivedAt) throw new HttpError(400, 'This post is archived. Restore it first.');
  if (post.status.group === 'PUBLISHED') throw new HttpError(400, 'A published post cannot be changed.');
}

export async function addVersion(
  tx: Tx,
  postId: string,
  authorId: string,
  reason: PostVersionReason,
  content: PostContent
) {
  return tx.postVersion.create({ data: { postId, authorId, reason, content } });
}

export async function addEvent(tx: Tx, postId: string, actorId: string | null, type: PostEventType, data: object = {}) {
  await tx.postEvent.create({ data: { postId, actorId, type, data } });
}

export function firstStatus(tx: Tx, workspaceId: string, group: PostStatus['group']): Promise<PostStatus> {
  return tx.postStatus.findFirstOrThrow({ where: { workspaceId, group }, orderBy: { sequence: 'asc' } });
}

/** The place on top of a column, for every card that comes into it. */
export async function topRank(tx: Tx, statusId: string, exceptId?: string): Promise<number> {
  const { _max } = await tx.post.aggregate({
    where: { statusId, archivedAt: null, id: exceptId && { not: exceptId } },
    _max: { boardRank: true },
  });
  return rankAtTop(_max.boardRank, Date.now());
}

/** The statuses in board order. In a transaction that depends on them, after `lockStatuses`. */
export async function readStatuses(tx: Tx, workspaceId: string): Promise<PostStatus[]> {
  return inBoardOrder(await tx.postStatus.findMany({ where: { workspaceId }, orderBy: { sequence: 'asc' } }));
}

/** The statuses in board order. Creates the four default ones when the workspace has none. */
export async function ensureStatuses(workspaceId: string): Promise<PostStatus[]> {
  const found = await readStatuses(prisma, workspaceId);
  if (found.length) return found;
  await prisma.postStatus.createMany({
    data: DEFAULT_STATUSES.map((status) => ({ ...status, workspaceId })),
    skipDuplicates: true,
  });
  return readStatuses(prisma, workspaceId);
}
