import type { Prisma } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { can } from '../workspaces/permissions';
import type { PostViewer } from './postRecords';

/**
 * Which posts this person may see. Every read of a post for a person uses it; a hidden post is
 * answered as if it did not exist. Clients see posts they were asked about, and posts for a
 * LinkedIn profile they connected.
 */
export function visiblePosts(viewer: PostViewer): Prisma.PostWhereInput {
  if (can(viewer.role, 'posts.readAll')) return {};
  return {
    OR: [
      { approvalRounds: { some: { reviewers: { some: { userId: viewer.userId } } } } },
      { profile: { connectedByUserId: viewer.userId } },
    ],
  };
}

/**
 * Which comments of these posts this person may see. For clients: those of the review steps they were
 * asked in, and the threads they started. So what the team writes in an internal step stays internal.
 */
export async function visibleComments(viewer: PostViewer, postIds: string[]): Promise<Prisma.PostCommentWhereInput> {
  const where = { postId: { in: postIds } };
  if (can(viewer.role, 'posts.readAll')) return where;
  const asked = await prisma.roundReviewer.findMany({
    where: { userId: viewer.userId, round: { postId: { in: postIds } } },
    select: { roundId: true, step: true },
  });
  return {
    ...where,
    OR: [...asked, { authorId: viewer.userId }, { parent: { authorId: viewer.userId } }],
  };
}
