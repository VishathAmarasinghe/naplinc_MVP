import {
  Prisma,
  type PostEventType,
  type PostOrigin,
  type PostStatus,
  type PostVersionReason,
  type WorkspaceMemberRole,
} from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import {
  canEditPost,
  DEFAULT_STATUSES,
  mediaProblem,
  moveProblem,
  needsVersion,
  sameContent,
  type PostContent,
} from './postRules';
import type { ListPostsInput, SavePostInput } from './posts.validation';

export type PostViewer = { userId: string; role: WorkspaceMemberRole };

export type CreatePostInput = {
  origin: PostOrigin;
  text: string;
  generationRunId?: string;
  planItemId?: string;
  repurposeSessionId?: string;
  qualityReview?: object;
};

type Tx = Prisma.TransactionClient;

const EDIT_EVENT_INTERVAL_MS = 10 * 60_000;
const LIST_TEXT_LENGTH = 280;

const PERSON = { select: { id: true, name: true, email: true, imageUrl: true } } as const;
const STATUS = { select: { id: true, group: true, name: true, color: true } } as const;
const PROFILE = { select: { id: true, displayName: true, linkedinSub: true, headline: true, avatarUrl: true } } as const;
const MEDIA = {
  orderBy: { sequence: 'asc' },
  select: { assetId: true, altText: true, asset: { select: { url: true, mimeType: true } } },
} as const;

type PersonRow = { id: string; name: string | null; email: string; imageUrl: string | null };
export const toPerson = (row: PersonRow | null) =>
  row && { id: row.id, name: row.name?.trim() || row.email.split('@')[0], imageUrl: row.imageUrl };

const toProfile = (
  row: {
    id: string;
    displayName: string | null;
    linkedinSub: string;
    headline: string | null;
    avatarUrl: string | null;
  } | null
) =>
  row && {
    id: row.id,
    name: row.displayName || row.linkedinSub,
    headline: row.headline,
    avatarUrl: row.avatarUrl,
  };

const LIST_INCLUDE = {
  status: STATUS,
  author: PERSON,
  profile: PROFILE,
  media: { ...MEDIA, take: 1 },
  _count: { select: { media: true, comments: true } },
} as const;

const DETAIL_INCLUDE = {
  status: STATUS,
  author: PERSON,
  profile: PROFILE,
  media: MEDIA,
  planItem: { select: { id: true, title: true, description: true } },
  generationRun: { select: { userId: true, intake: true, validation: true } },
} as const;

const contentOf = (post: {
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

function toListItem(post: Prisma.PostGetPayload<{ include: typeof LIST_INCLUDE }>, viewer: PostViewer) {
  const first = post.media[0]?.asset;
  return {
    id: post.id,
    text: post.text.slice(0, LIST_TEXT_LENGTH),
    status: post.status,
    author: toPerson(post.author),
    profile: toProfile(post.profile),
    origin: post.origin,
    mediaCount: post._count.media,
    thumbnailUrl: first?.mimeType.startsWith('image/') ? first.url : null,
    commentCount: post._count.comments,
    canEdit: canEditPost(viewer.role, post.authorId === viewer.userId),
    updatedAt: post.updatedAt,
    archivedAt: post.archivedAt,
  };
}
export type PostListItem = ReturnType<typeof toListItem>;

function issuesOf(validation: Prisma.JsonValue | undefined): string[] {
  const issues = (validation as { issues?: unknown } | null | undefined)?.issues;
  return Array.isArray(issues) ? issues.filter((issue): issue is string => typeof issue === 'string') : [];
}

async function readDetail(viewer: PostViewer, workspaceId: string, postId: string) {
  const post = await prisma.post.findFirst({ where: { id: postId, workspaceId }, include: DETAIL_INCLUDE });
  if (!post) throw new HttpError(404, 'This post does not exist or was deleted.');

  // The conversation behind the text is shown only to the person who had it
  const sessionId = (post.generationRun?.intake as { ideationChatSessionId?: unknown } | null)?.ideationChatSessionId;
  const ideation =
    typeof sessionId === 'string'
      ? await prisma.ideationChatSession.findFirst({
          where: { id: sessionId, userId: viewer.userId, workspaceId },
          select: { id: true },
        })
      : null;

  return {
    id: post.id,
    revision: post.revision,
    text: post.text,
    media: post.media.map(({ assetId, altText, asset }) => ({ assetId, altText, ...asset })),
    mediaTitle: post.mediaTitle,
    profileId: post.profileId,
    status: post.status,
    author: toPerson(post.author),
    profile: toProfile(post.profile),
    publishState: post.publishState,
    origin: post.origin,
    generationRunId: post.generationRunId,
    ideationSessionId: ideation?.id ?? null,
    generationIssues: post.revision === 0 ? issuesOf(post.generationRun?.validation) : [],
    qualityReview: post.qualityReview,
    planItem: post.planItem,
    canEdit: canEditPost(viewer.role, post.authorId === viewer.userId) && post.status.group !== 'PUBLISHED',
    archivedAt: post.archivedAt,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}
export type PostDetail = Awaited<ReturnType<typeof readDetail>>;

/** Someone else saved first. Becomes a 409 with the present post. */
class StaleRevision extends Error {}

/** The post for a change: in this workspace, and this person may edit it. */
async function loadForChange(tx: Tx, viewer: PostViewer, workspaceId: string, postId: string) {
  const post = await tx.post.findFirst({
    where: { id: postId, workspaceId },
    include: { status: true, media: MEDIA },
  });
  if (!post) throw new HttpError(404, 'This post does not exist or was deleted.');
  if (!canEditPost(viewer.role, post.authorId === viewer.userId)) throw new HttpError(403, 'Forbidden');
  return post;
}
type LoadedPost = Awaited<ReturnType<typeof loadForChange>>;

function assertOpen(post: LoadedPost) {
  if (post.archivedAt) throw new HttpError(400, 'This post is archived. Restore it first.');
  if (post.status.group === 'PUBLISHED') throw new HttpError(400, 'A published post cannot be changed.');
}

async function mimeTypesOf(tx: Tx, workspaceId: string, media: PostContent['media']): Promise<string[]> {
  const assets = await tx.workspaceUploadAsset.findMany({
    where: { workspaceId, id: { in: media.map((m) => m.assetId) } },
    select: { id: true, mimeType: true },
  });
  const types = new Map(assets.map((asset) => [asset.id, asset.mimeType]));
  return media.map(({ assetId }) => {
    const type = types.get(assetId);
    if (!type) throw new HttpError(400, 'A file does not exist in this workspace.');
    return type;
  });
}

async function addVersion(
  tx: Tx,
  postId: string,
  authorId: string,
  reason: PostVersionReason,
  content: PostContent
) {
  await tx.postVersion.create({ data: { postId, authorId, reason, content } });
}

async function addEvent(tx: Tx, postId: string, actorId: string, type: PostEventType, data: object = {}) {
  await tx.postEvent.create({ data: { postId, actorId, type, data } });
}

async function latestVersion(tx: Tx, postId: string) {
  const row = await tx.postVersion.findFirst({ where: { postId }, orderBy: { createdAt: 'desc' } });
  return row && { createdAt: row.createdAt, content: row.content as unknown as PostContent };
}

/**
 * Writes content and status when nobody saved in between. The update comes first: it locks the row,
 * so everything after it in the transaction belongs to this save alone.
 */
async function writeContent(
  tx: Tx,
  viewer: PostViewer,
  post: LoadedPost,
  next: PostContent,
  target: PostStatus
): Promise<void> {
  let status = target;
  const problem = status.group === 'READY' ? moveProblem(post.status.group, 'READY', next) : null;
  if (problem) {
    // Asked for Approved: refuse. Was Approved and no longer fits: keep the text, take the approval back.
    if (status.id !== post.statusId) throw new HttpError(400, problem);
    status = await tx.postStatus.findFirstOrThrow({
      where: { workspaceId: post.workspaceId, group: 'PREPARING' },
      orderBy: { sequence: 'asc' },
    });
  }

  const { count } = await tx.post.updateMany({
    where: { id: post.id, revision: post.revision, archivedAt: null },
    data: {
      text: next.text,
      mediaTitle: next.mediaTitle,
      profileId: next.profileId,
      statusId: status.id,
      lastEditorId: viewer.userId,
      revision: { increment: 1 },
    },
  });
  if (!count) throw new StaleRevision();

  await tx.postMedia.deleteMany({ where: { postId: post.id } });
  await tx.postMedia.createMany({
    data: next.media.map((m, sequence) => ({ postId: post.id, assetId: m.assetId, altText: m.altText, sequence })),
  });
  if (status.id !== post.statusId) {
    await addEvent(tx, post.id, viewer.userId, 'STATUS_CHANGED', { from: post.status.name, to: status.name });
  }
}

export class PostsService {
  /** Creates the four default statuses when the workspace has none. */
  async ensureStatuses(workspaceId: string): Promise<PostStatus[]> {
    const read = () => prisma.postStatus.findMany({ where: { workspaceId }, orderBy: { sequence: 'asc' } });
    const found = await read();
    if (found.length) return found;
    await prisma.postStatus.createMany({
      data: DEFAULT_STATUSES.map((status) => ({ ...status, workspaceId })),
      skipDuplicates: true,
    });
    return read();
  }

  /** Creates posts in one transaction: all of them or none. */
  async createMany(viewer: PostViewer, workspaceId: string, inputs: CreatePostInput[]): Promise<string[]> {
    const statuses = await this.ensureStatuses(workspaceId);
    const statusId = statuses.find((status) => status.group === 'PREPARING')!.id;
    return prisma.$transaction(
      async (tx) => {
        const ids: string[] = [];
        for (const input of inputs) {
          const { id } = await tx.post.create({
            data: { ...input, workspaceId, statusId, authorId: viewer.userId, lastEditorId: viewer.userId },
            select: { id: true },
          });
          const content = { text: input.text, media: [], mediaTitle: null, profileId: null };
          await addVersion(tx, id, viewer.userId, 'CREATED', content);
          await addEvent(tx, id, viewer.userId, 'CREATED', { origin: input.origin });
          ids.push(id);
        }
        return ids;
      },
      { timeout: 30_000 }
    );
  }

  async create(viewer: PostViewer, workspaceId: string, input: CreatePostInput): Promise<PostDetail> {
    const [id] = await this.createMany(viewer, workspaceId, [input]);
    return readDetail(viewer, workspaceId, id);
  }

  async get(viewer: PostViewer, workspaceId: string, postId: string): Promise<PostDetail> {
    return readDetail(viewer, workspaceId, postId);
  }

  async list(viewer: PostViewer, workspaceId: string, input: ListPostsInput) {
    const { cursor, limit } = input;
    const rows = await prisma.post.findMany({
      where: {
        workspaceId,
        archivedAt: input.archived ? { not: null } : null,
        // Prisma leaves % and _ as wildcards
        text: input.search
          ? { contains: input.search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
          : undefined,
        statusId: input.statusId || undefined,
        authorId: input.authorId || undefined,
        profileId: input.profileId || undefined,
        updatedAt: { gte: input.from, lt: input.to },
        OR: cursor && [
          { updatedAt: { lt: cursor.updatedAt } },
          { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
        ],
      },
      include: LIST_INCLUDE,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => toListItem(row, viewer)),
      nextCursor: rows.length > limit ? `${last.updatedAt.toISOString()}_${last.id}` : null,
    };
  }

  async options(workspaceId: string) {
    const [statuses, authors, profiles] = await Promise.all([
      this.ensureStatuses(workspaceId),
      prisma.user.findMany({
        where: { authoredPosts: { some: { workspaceId } } },
        orderBy: { name: 'asc' },
        ...PERSON,
      }),
      prisma.linkedInConnection.findMany({
        where: { workspaceId, kind: 'PERSONAL' },
        orderBy: { createdAt: 'asc' },
        ...PROFILE,
      }),
    ]);
    return {
      statuses: statuses.map(({ id, group, name, color }) => ({ id, group, name, color })),
      authors: authors.map((author) => toPerson(author)!),
      profiles: profiles.map((profile) => toProfile(profile)!),
    };
  }

  /** Runs a change; a lost race is answered with the present post. */
  private async change(
    viewer: PostViewer,
    workspaceId: string,
    postId: string,
    fn: (tx: Tx) => Promise<void>
  ): Promise<PostDetail> {
    try {
      await prisma.$transaction(fn);
    } catch (error) {
      if (!(error instanceof StaleRevision)) throw error;
      throw new HttpError(409, 'Conflict', { post: await readDetail(viewer, workspaceId, postId) });
    }
    return readDetail(viewer, workspaceId, postId);
  }

  async save(viewer: PostViewer, workspaceId: string, postId: string, input: SavePostInput): Promise<PostDetail> {
    return this.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadForChange(tx, viewer, workspaceId, postId);
      assertOpen(post);
      if (post.revision !== input.revision) throw new StaleRevision();

      const current = contentOf(post);
      const next: PostContent = {
        text: input.text ?? current.text,
        media: input.media ?? current.media,
        mediaTitle: input.mediaTitle === undefined ? current.mediaTitle : input.mediaTitle,
        profileId: input.profileId === undefined ? current.profileId : input.profileId,
      };
      const mimeTypes = await mimeTypesOf(tx, workspaceId, next.media);
      const problem = mediaProblem(mimeTypes, next.mediaTitle);
      if (problem) throw new HttpError(400, problem);
      if (!mimeTypes.includes('application/pdf')) next.mediaTitle = null;

      if (next.profileId && next.profileId !== current.profileId) {
        const profile = await tx.linkedInConnection.findFirst({
          where: { id: next.profileId, workspaceId, kind: 'PERSONAL' },
          select: { id: true },
        });
        if (!profile) throw new HttpError(400, 'This LinkedIn profile is not connected to the workspace.');
      }

      let status = post.status;
      if (input.statusId && input.statusId !== post.statusId) {
        const target = await tx.postStatus.findFirst({ where: { id: input.statusId, workspaceId } });
        if (!target) throw new HttpError(400, 'This status does not exist.');
        const refused = moveProblem(post.status.group, target.group, next);
        if (refused) throw new HttpError(400, refused);
        status = target;
      }

      const contentChanged = !sameContent(current, next);
      if (!contentChanged && status.id === post.statusId) return;

      await writeContent(tx, viewer, post, next, status);
      if (!contentChanged) return;

      const now = new Date();
      const isForeign = post.lastEditorId !== null && post.lastEditorId !== viewer.userId;
      if (needsVersion(await latestVersion(tx, postId), current, now, isForeign)) {
        await addVersion(tx, postId, post.lastEditorId ?? viewer.userId, 'EDIT', current);
      }
      // Typing saves every few seconds; the history needs each person once in a while, not each save
      const recent = await tx.postEvent.findFirst({
        where: {
          postId,
          actorId: viewer.userId,
          type: 'EDITED',
          createdAt: { gt: new Date(now.getTime() - EDIT_EVENT_INTERVAL_MS) },
        },
        select: { id: true },
      });
      if (!recent) await addEvent(tx, postId, viewer.userId, 'EDITED');
    });
  }

  async restore(
    viewer: PostViewer,
    workspaceId: string,
    postId: string,
    versionId: string,
    revision: number
  ): Promise<PostDetail> {
    return this.change(viewer, workspaceId, postId, async (tx) => {
      const post = await loadForChange(tx, viewer, workspaceId, postId);
      assertOpen(post);
      const version = await tx.postVersion.findFirst({ where: { id: versionId, postId } });
      if (!version) throw new HttpError(404, 'This version does not exist.');
      if (post.revision !== revision) throw new StaleRevision();

      const current = contentOf(post);
      const old = version.content as unknown as PostContent;
      // Files and the profile may have been removed since
      const [assets, profile] = await Promise.all([
        tx.workspaceUploadAsset.findMany({
          where: { workspaceId, id: { in: old.media.map((m) => m.assetId) } },
          select: { id: true },
        }),
        old.profileId
          ? tx.linkedInConnection.findFirst({ where: { id: old.profileId, workspaceId }, select: { id: true } })
          : null,
      ]);
      const media = old.media.filter((m) => assets.some((asset) => asset.id === m.assetId));
      const next: PostContent = {
        text: old.text,
        media,
        mediaTitle: media.length ? old.mediaTitle : null,
        profileId: profile?.id ?? null,
      };

      await writeContent(tx, viewer, post, next, post.status);
      const last = await latestVersion(tx, postId);
      if (!last || !sameContent(last.content, current)) {
        await addVersion(tx, postId, post.lastEditorId ?? viewer.userId, 'RESTORE', current);
      }
      await addEvent(tx, postId, viewer.userId, 'RESTORED', { versionCreatedAt: version.createdAt.toISOString() });
    });
  }

  async archive(viewer: PostViewer, workspaceId: string, postId: string): Promise<PostDetail> {
    return this.setArchived(viewer, workspaceId, postId, true);
  }

  async unarchive(viewer: PostViewer, workspaceId: string, postId: string): Promise<PostDetail> {
    return this.setArchived(viewer, workspaceId, postId, false);
  }

  private async setArchived(viewer: PostViewer, workspaceId: string, postId: string, archived: boolean) {
    return this.change(viewer, workspaceId, postId, async (tx) => {
      await loadForChange(tx, viewer, workspaceId, postId);
      const { count } = await tx.post.updateMany({
        where: { id: postId, archivedAt: archived ? null : { not: null } },
        data: { archivedAt: archived ? new Date() : null },
      });
      if (count) await addEvent(tx, postId, viewer.userId, archived ? 'ARCHIVED' : 'UNARCHIVED');
    });
  }

  async remove(viewer: PostViewer, workspaceId: string, postId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await loadForChange(tx, viewer, workspaceId, postId);
      const { count } = await tx.post.deleteMany({ where: { id: postId, archivedAt: { not: null } } });
      if (!count) throw new HttpError(400, 'Archive the post before you delete it for good.');
    });
  }

  async assertCanEdit(viewer: PostViewer, workspaceId: string, postId: string): Promise<void> {
    assertOpen(await loadForChange(prisma, viewer, workspaceId, postId));
  }

  private async assertExists(workspaceId: string, postId: string): Promise<void> {
    const post = await prisma.post.findFirst({ where: { id: postId, workspaceId }, select: { id: true } });
    if (!post) throw new HttpError(404, 'This post does not exist or was deleted.');
  }

  async listVersions(workspaceId: string, postId: string) {
    await this.assertExists(workspaceId, postId);
    const rows = await prisma.postVersion.findMany({
      where: { postId },
      orderBy: { createdAt: 'desc' },
      include: { author: PERSON },
      take: 200,
    });
    const contents = rows.map((row) => row.content as unknown as PostContent);
    const assets = await prisma.workspaceUploadAsset.findMany({
      where: { workspaceId, id: { in: contents.flatMap((content) => content.media.map((m) => m.assetId)) } },
      select: { id: true, url: true, mimeType: true },
    });
    const byId = new Map(assets.map(({ id, ...asset }) => [id, asset]));
    return rows.map((row, i) => ({
      id: row.id,
      reason: row.reason,
      author: toPerson(row.author),
      createdAt: row.createdAt,
      content: {
        ...contents[i],
        media: contents[i].media.flatMap((m) => {
          const asset = byId.get(m.assetId);
          return asset ? [{ ...m, ...asset }] : [];
        }),
      },
    }));
  }

  async listEvents(workspaceId: string, postId: string) {
    await this.assertExists(workspaceId, postId);
    const rows = await prisma.postEvent.findMany({
      where: { postId },
      orderBy: { createdAt: 'desc' },
      include: { actor: PERSON },
      take: 500,
    });
    return rows.map(({ id, type, data, actor, createdAt }) => ({ id, type, data, actor: toPerson(actor), createdAt }));
  }
}

export const postsService = new PostsService();
