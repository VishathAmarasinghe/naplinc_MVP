import type { PostStatusGroup } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { readApprovalRules } from '../approval/approvalRecords';
import { postsWaitingFor } from '../approval/approvalView';
import { can } from '../workspaces/permissions';
import { dropCode, RANK_STEP, rankBetween, type DropCode } from './boardRules';
import {
  ensureStatuses,
  lockPost,
  lockStatuses,
  postNotFound,
  StaleRevision,
  topRank,
  type PostViewer,
} from './postRecords';
import { LIST_INCLUDE, postsService, toListItems, type PostListItem } from './posts.service';
import type { BoardInput, PlaceInput } from './posts.validation';

export type BoardCard = PostListItem & {
  revision: number;
  /** By status id, for every status but its own. Inside its own column every card can be sorted. */
  drops: Record<string, DropCode>;
  /** This person is asked and has not answered. */
  waitsForMe: boolean;
};
export type Board = {
  columns: {
    id: string;
    group: PostStatusGroup;
    name: string;
    color: string;
    total: number;
    cards: BoardCard[];
  }[];
};

/** The highest number is on top; among equal ones the id decides, so that everyone sees one order. */
const BOARD_ORDER = [{ boardRank: 'desc' as const }, { id: 'asc' as const }];

/** Between the two cards no number is left. */
class NoRoom extends Error {}

async function placeOnce(workspaceId: string, postId: string, { statusId, belowId }: PlaceInput): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await lockPost(tx, postId);
      const post = await tx.post.findFirst({ where: { id: postId, workspaceId } });
      if (!post) throw postNotFound();
      if (post.archivedAt || post.statusId !== statusId) throw new StaleRevision();

      let rank: number;
      if (belowId === null) {
        rank = await topRank(tx, statusId, postId);
      } else {
        const above = await tx.post.findFirst({ where: { id: belowId, statusId, archivedAt: null } });
        if (!above) throw new StaleRevision();
        // The real neighbour, also when the person saw only a part of the column
        const below = await tx.post.findFirst({
          where: {
            statusId,
            archivedAt: null,
            id: { not: postId },
            OR: [{ boardRank: { lt: above.boardRank } }, { boardRank: above.boardRank, id: { gt: above.id } }],
          },
          orderBy: BOARD_ORDER,
        });
        const between = rankBetween(above.boardRank, below?.boardRank ?? null);
        if (between === null) throw new NoRoom();
        rank = between;
      }
      // Raw, because sorting is not a change of the post: `updatedAt` must stay
      await tx.$executeRaw`UPDATE posts SET "boardRank" = ${rank} WHERE id = ${postId}`;
    },
    { timeout: 15_000 }
  );
}

/** The same order with room between the cards. Alone, so it runs only in a transaction without other locks. */
async function numberAnew(workspaceId: string, statusId: string): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await lockStatuses(tx, workspaceId, 'EXCLUSIVE');
      await tx.$executeRaw`
        WITH sorted AS (
          SELECT id,
                 row_number() OVER (ORDER BY "boardRank" DESC, id ASC) - 1 AS place,
                 max("boardRank") OVER () AS top
          FROM posts WHERE "statusId" = ${statusId} AND "archivedAt" IS NULL
        )
        UPDATE posts SET "boardRank" = sorted.top - sorted.place * ${RANK_STEP}::float8
        FROM sorted WHERE posts.id = sorted.id`;
    },
    { timeout: 15_000 }
  );
}

export const boardService = {
  /** The whole board in one answer: the first cards of every column, and what may be done with each. */
  async read(viewer: PostViewer, workspaceId: string, input: BoardInput): Promise<Board> {
    const [statuses, rules, waitingIds] = await Promise.all([
      ensureStatuses(workspaceId),
      readApprovalRules(prisma, workspaceId),
      postsWaitingFor(viewer, workspaceId),
    ]);
    const where = {
      workspaceId,
      archivedAt: null,
      authorId: input.authorId || undefined,
      profileId: input.profileId || undefined,
      id: input.waiting ? { in: waitingIds } : undefined,
    };
    const [totals, ...found] = await Promise.all([
      prisma.post.groupBy({ by: ['statusId'], where, _count: { id: true } }),
      ...statuses.map(({ id }) =>
        prisma.post.findMany({
          where: { ...where, statusId: id },
          include: LIST_INCLUDE,
          orderBy: BOARD_ORDER,
          take: input.perColumn,
        })
      ),
    ]);
    const rows = found.flat();
    const [items, rounds] = await Promise.all([
      toListItems(viewer, workspaceId, rows),
      prisma.approvalRound.findMany({
        where: { state: 'OPEN', postId: { in: rows.map(({ id }) => id) } },
        select: { postId: true, currentStep: true, approvers: { select: { step: true, statusId: true } } },
      }),
    ]);

    const waiting = new Set(waitingIds);
    const total = new Map(totals.map((row) => [row.statusId, row._count.id]));
    const roundOf = new Map(
      rounds.map(({ postId, currentStep, approvers }) => [
        postId,
        {
          currentStep,
          stepOf: Object.fromEntries(approvers.flatMap(({ statusId, step }) => (statusId ? [[statusId, step]] : []))),
        },
      ])
    );
    const dropRules = { approvalRequired: rules.required, mayOverride: can(viewer.role, 'approval.override') };
    const cards = rows.map((row, i): BoardCard => {
      const card = {
        group: row.status.group,
        statusId: row.statusId,
        canEdit: items[i].canEdit,
        approved: row.approvedVersionId !== null,
        round: roundOf.get(row.id) ?? null,
      };
      return {
        ...items[i],
        revision: row.revision,
        drops: Object.fromEntries(
          statuses.filter(({ id }) => id !== row.statusId).map((status) => [status.id, dropCode(card, status, dropRules)])
        ),
        waitsForMe: waiting.has(row.id),
      };
    });
    return {
      columns: statuses.map(({ id, group, name, color }) => ({
        id,
        group,
        name,
        color,
        total: total.get(id) ?? 0,
        cards: cards.filter((card) => card.status.id === id),
      })),
    };
  },

  /** Puts a card directly below another one of its column, or on top. Everyone in the team may sort. */
  async place(viewer: PostViewer, workspaceId: string, postId: string, input: PlaceInput): Promise<void> {
    if (input.belowId === postId) throw new HttpError(400, 'A card cannot be below itself.');
    try {
      try {
        await placeOnce(workspaceId, postId, input);
      } catch (error) {
        if (!(error instanceof NoRoom)) throw error;
        await numberAnew(workspaceId, input.statusId);
        await placeOnce(workspaceId, postId, input);
      }
    } catch (error) {
      if (!(error instanceof StaleRevision || error instanceof NoRoom)) throw error;
      throw new HttpError(409, 'Conflict', { post: await postsService.get(viewer, workspaceId, postId) });
    }
  },
};
