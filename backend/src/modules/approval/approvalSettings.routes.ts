import { Router } from 'express';
import { requireAction } from '../workspaces/requireAction';
import { approvalController } from './approval.controller';

/** Mounted at /api/workspaces/:workspaceId/approval-settings. */
const router = Router({ mergeParams: true });
router.get('/', requireAction('posts.create'), approvalController.settings);
router.put('/', requireAction('workspace.manage'), approvalController.saveSettings);

export const approvalSettingsRoutes = router;
