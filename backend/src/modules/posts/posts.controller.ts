import type { Request } from 'express';
import { handle } from '../../shared/http/httpError';
import { boardService } from './board.service';
import { parseDraftFiles } from './draftImport';
import { addComment, listComments, resolveComment } from './postComments.service';
import { postsService, type PostViewer } from './posts.service';
import {
  openPlanItemAsPost,
  openRunAsPost,
  remediatePostQuality,
  reviewPostQuality,
} from './postsFromRuns.service';
import {
  boardSchema,
  commentSchema,
  createPostSchema,
  importSchema,
  listPostsSchema,
  openRunSchema,
  placeSchema,
  resolveSchema,
  restoreSchema,
  savePostSchema,
} from './posts.validation';

/** Needs `authenticate` and `requireAction` before it. */
export function viewerOf(req: Request): PostViewer {
  return { userId: (req as any).user.id as string, role: req.workspaceRole! };
}

export const postsController = {
  list: handle(async (req, res) => {
    res.json(await postsService.list(viewerOf(req), req.params.workspaceId, listPostsSchema.parse(req.query)));
  }),

  waiting: handle(async (req, res) => {
    res.json(await postsService.waiting(viewerOf(req), req.params.workspaceId));
  }),

  board: handle(async (req, res) => {
    res.json({ board: await boardService.read(viewerOf(req), req.params.workspaceId, boardSchema.parse(req.query)) });
  }),

  place: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    await boardService.place(viewerOf(req), workspaceId, postId, placeSchema.parse(req.body));
    res.json({ ok: true });
  }),

  options: handle(async (req, res) => {
    res.json(await postsService.options(viewerOf(req), req.params.workspaceId));
  }),

  create: handle(async (req, res) => {
    const { planItemId } = createPostSchema.parse(req.body ?? {});
    const viewer = viewerOf(req);
    const { workspaceId } = req.params;
    if (planItemId) {
      const { post, created } = await openPlanItemAsPost(viewer, workspaceId, planItemId);
      res.status(created ? 201 : 200).json({ post });
      return;
    }
    res.status(201).json({ post: await postsService.create(viewer, workspaceId, { origin: 'MANUAL', text: '' }) });
  }),

  fromRun: handle(async (req, res) => {
    res.json(await openRunAsPost(viewerOf(req), req.params.workspaceId, openRunSchema.parse(req.body)));
  }),

  import: handle(async (req, res) => {
    const { files, dryRun } = importSchema.parse(req.body);
    const drafts = parseDraftFiles(files);
    if (dryRun) {
      res.json({ drafts, created: 0 });
      return;
    }
    const inputs = drafts.map(({ text }) => ({ origin: 'IMPORT' as const, text }));
    const ids = await postsService.createMany(viewerOf(req), req.params.workspaceId, inputs);
    res.status(201).json({ drafts, created: ids.length });
  }),

  qualityReview: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    res.json({ review: await reviewPostQuality(viewerOf(req), workspaceId, postId, req.body?.postText) });
  }),

  remediate: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    res.json(await remediatePostQuality(viewerOf(req), workspaceId, postId, req.body ?? {}));
  }),

  get: handle(async (req, res) => {
    res.json({ post: await postsService.get(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  save: handle(async (req, res) => {
    const input = savePostSchema.parse(req.body);
    res.json({ post: await postsService.save(viewerOf(req), req.params.workspaceId, req.params.postId, input) });
  }),

  archive: handle(async (req, res) => {
    res.json({ post: await postsService.archive(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  unarchive: handle(async (req, res) => {
    res.json({ post: await postsService.unarchive(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  remove: handle(async (req, res) => {
    await postsService.remove(viewerOf(req), req.params.workspaceId, req.params.postId);
    res.status(204).end();
  }),

  versions: handle(async (req, res) => {
    res.json({ versions: await postsService.listVersions(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  restore: handle(async (req, res) => {
    const { workspaceId, postId, versionId } = req.params;
    const { revision } = restoreSchema.parse(req.body);
    res.json({ post: await postsService.restore(viewerOf(req), workspaceId, postId, versionId, revision) });
  }),

  events: handle(async (req, res) => {
    res.json({ events: await postsService.listEvents(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  comments: handle(async (req, res) => {
    res.json({ comments: await listComments(viewerOf(req), req.params.workspaceId, req.params.postId) });
  }),

  addComment: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    const input = commentSchema.parse(req.body);
    res.status(201).json({ comments: await addComment(viewerOf(req), workspaceId, postId, input) });
  }),

  resolveComment: handle(async (req, res) => {
    const { workspaceId, postId, commentId } = req.params;
    const { resolved } = resolveSchema.parse(req.body);
    res.json({ comments: await resolveComment(viewerOf(req), workspaceId, postId, commentId, resolved) });
  }),
};
