import type { Request } from 'express';
import { handle } from '../../shared/http/httpError';
import type { PostViewer } from '../posts/postRecords';
import { approvalService } from './approval.service';
import { remindReviewer } from './approvalEffects';
import { approvalSettingsService } from './approvalSettings.service';
import {
  approvalSettingsSchema,
  decisionSchema,
  editSchema,
  overrideSchema,
  requestSchema,
  skipSchema,
} from './approval.validation';
import { postsService } from '../posts/posts.service';

const viewerOf = (req: Request): PostViewer => ({ userId: (req as any).user.id as string, role: req.workspaceRole! });

export const approvalController = {
  settings: handle(async (req, res) => {
    res.json({ settings: await approvalSettingsService.get(req.params.workspaceId) });
  }),

  saveSettings: handle(async (req, res) => {
    const input = approvalSettingsSchema.parse(req.body);
    res.json({ settings: await approvalSettingsService.save(req.params.workspaceId, input) });
  }),

  proposal: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    res.json({ proposal: await approvalService.proposal(viewerOf(req), workspaceId, postId) });
  }),

  request: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    const input = requestSchema.parse(req.body);
    res.status(201).json({ post: await approvalService.request(viewerOf(req), workspaceId, postId, input) });
  }),

  decide: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    const input = decisionSchema.parse(req.body);
    res.json({ post: await approvalService.decide(viewerOf(req), workspaceId, postId, input) });
  }),

  edit: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    res.json({ post: await approvalService.edit(viewerOf(req), workspaceId, postId, editSchema.parse(req.body)) });
  }),

  override: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    const input = overrideSchema.parse(req.body);
    res.json({ post: await approvalService.override(viewerOf(req), workspaceId, postId, input) });
  }),

  skip: handle(async (req, res) => {
    const { workspaceId, postId } = req.params;
    const input = skipSchema.parse(req.body);
    res.json({ post: await approvalService.skip(viewerOf(req), workspaceId, postId, input) });
  }),

  remind: handle(async (req, res) => {
    const { workspaceId, postId, reviewerId } = req.params;
    const viewer = viewerOf(req);
    await remindReviewer(viewer, workspaceId, postId, reviewerId);
    res.json({ post: await postsService.get(viewer, workspaceId, postId) });
  }),
};
