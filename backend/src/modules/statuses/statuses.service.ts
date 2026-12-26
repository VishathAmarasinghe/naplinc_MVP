import type { PostStatus, PostStatusGroup } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { ensureStatuses, lockStatuses, readStatuses, type Tx } from '../posts/postRecords';
import { addProblem, deleteProblem, orderProblem, renameProblem } from './statusRules';
import type { AddStatusInput, ChangeStatusInput, OrderStatusesInput } from './statuses.validation';

export type StatusDto = {
  id: string;
  group: PostStatusGroup;
  name: string;
  color: string;
  /** Archived ones too. */
  posts: number;
  /** A step of an open review. */
  inOpenReview: boolean;
};

const refuse = (problem: string | null) => {
  if (problem) throw new HttpError(400, problem);
};

async function list(workspaceId: string): Promise<StatusDto[]> {
  const [statuses, posts, steps] = await Promise.all([
    ensureStatuses(workspaceId),
    prisma.post.groupBy({ by: ['statusId'], where: { workspaceId }, _count: { id: true } }),
    prisma.roundApprover.findMany({
      where: { round: { state: 'OPEN', post: { workspaceId } } },
      distinct: ['statusId'],
      select: { statusId: true },
    }),
  ]);
  const count = new Map(posts.map((row) => [row.statusId, row._count.id]));
  const reviewed = new Set(steps.map((row) => row.statusId));
  return statuses.map(({ id, group, name, color }) => ({
    id,
    group,
    name,
    color,
    posts: count.get(id) ?? 0,
    inOpenReview: reviewed.has(id),
  }));
}

/** Runs a change with the statuses locked against everyone, numbers them anew, and answers the whole list. */
async function change(
  workspaceId: string,
  fn: (tx: Tx, statuses: PostStatus[]) => Promise<void>
): Promise<StatusDto[]> {
  await ensureStatuses(workspaceId);
  await prisma.$transaction(
    async (tx) => {
      await lockStatuses(tx, workspaceId, 'EXCLUSIVE');
      await fn(tx, await readStatuses(tx, workspaceId));
      const after = await readStatuses(tx, workspaceId);
      for (const [sequence, status] of after.entries()) {
        if (status.sequence !== sequence) await tx.postStatus.update({ where: { id: status.id }, data: { sequence } });
      }
    },
    { timeout: 15_000 }
  );
  return list(workspaceId);
}

function find(statuses: PostStatus[], id: string): PostStatus {
  const status = statuses.find((one) => one.id === id);
  if (!status) throw new HttpError(404, 'This status does not exist or was deleted.');
  return status;
}

export const statusesService = {
  list,

  /** At the end of its group. */
  async add(workspaceId: string, { group, name, color }: AddStatusInput): Promise<StatusDto[]> {
    return change(workspaceId, async (tx, statuses) => {
      refuse(addProblem(statuses, group, name));
      const sequence = Math.max(...statuses.map((status) => status.sequence)) + 1;
      await tx.postStatus.create({ data: { workspaceId, group, name: name.trim(), color, sequence } });
    });
  },

  /** Open reviews and the history keep the name they were written with. */
  async update(workspaceId: string, statusId: string, { name, color }: ChangeStatusInput): Promise<StatusDto[]> {
    return change(workspaceId, async (tx, statuses) => {
      find(statuses, statusId);
      if (name !== undefined) refuse(renameProblem(statuses, statusId, name));
      await tx.postStatus.update({ where: { id: statusId }, data: { name: name?.trim(), color } });
    });
  },

  async order(workspaceId: string, { group, statusIds }: OrderStatusesInput): Promise<StatusDto[]> {
    return change(workspaceId, async (tx, statuses) => {
      const openRounds = await tx.approvalRound.count({ where: { state: 'OPEN', post: { workspaceId } } });
      refuse(orderProblem(statuses, group, statusIds, openRounds));
      for (const [sequence, id] of statusIds.entries()) {
        await tx.postStatus.update({ where: { id }, data: { sequence } });
      }
    });
  },

  /** Its posts go to `moveTo`, each with an entry in its history. */
  async remove(actorId: string, workspaceId: string, statusId: string, moveTo?: string): Promise<StatusDto[]> {
    return change(workspaceId, async (tx, statuses) => {
      const status = find(statuses, statusId);
      const posts = await tx.post.count({ where: { statusId } });
      const inOpenReview = await tx.approvalRound.count({
        where: { state: 'OPEN', approvers: { some: { statusId } } },
      });
      refuse(deleteProblem(statuses, statusId, { posts, inOpenReview, moveTo }));
      if (posts) {
        const target = find(statuses, moveTo!);
        // Raw, because nobody worked on these posts: `updatedAt` must stay, and so must their place
        const moved = await tx.$queryRaw<{ id: string }[]>`
          UPDATE posts SET "statusId" = ${target.id}, revision = revision + 1
          WHERE "statusId" = ${statusId} RETURNING id`;
        await tx.postEvent.createMany({
          data: moved.map(({ id }) => ({
            postId: id,
            actorId,
            type: 'STATUS_CHANGED' as const,
            data: { from: status.name, to: target.name },
          })),
        });
      }
      await tx.postStatus.delete({ where: { id: statusId } });
    });
  },
};
