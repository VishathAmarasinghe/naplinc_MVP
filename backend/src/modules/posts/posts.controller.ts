import type { Request } from 'express';
import { handle } from '../../shared/http/httpError';
import { postsService, type PostViewer } from './posts.service';
import {
  openPlanItemAsPost,
  openRunAsPost,
  remediatePostQuality,
  reviewPostQuality,
} from './postsFromRuns.service';
import { createPostSchema, listPostsSchema, openRunSchema, restoreSchema, savePostSchema } from './posts.validation';

/** Needs `authenticate` and `requireAction` before it. */
export function viewerOf(req: Request): PostViewer {
  return { userId: (req as any).user.id as string, role: req.workspaceRole! };
}

export const postsController = {
  list: handle(async (req, res) => {
    res.json(await postsService.list(viewerOf(req), req.params.workspaceId, listPostsSchema.parse(req.query)));
  }),

  options: handle(async (req, res) => {
    res.json(await postsService.options(req.params.workspaceId));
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
    res.json({ versions: await postsService.listVersions(req.params.workspaceId, req.params.postId) });
  }),

  restore: handle(async (req, res) => {
    const { workspaceId, postId, versionId } = req.params;
    const { revision } = restoreSchema.parse(req.body);
    res.json({ post: await postsService.restore(viewerOf(req), workspaceId, postId, versionId, revision) });
  }),

  events: handle(async (req, res) => {
    res.json({ events: await postsService.listEvents(req.params.workspaceId, req.params.postId) });
  }),
};
