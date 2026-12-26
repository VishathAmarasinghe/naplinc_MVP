import { Router } from 'express';
import { requireAction } from '../workspaces/requireAction';
import { approvalController } from './approval.controller';

/** Mounted at /api/workspaces/:workspaceId/posts/:postId/approval. The service checks the rights on this one post. */
const router = Router({ mergeParams: true });

// Whoever was asked may answer, clients too
router.post('/decision', requireAction('posts.read'), approvalController.decide);

router.use(requireAction('posts.create'));
router.get('/proposal', approvalController.proposal);
router.post('/request', approvalController.request);
router.post('/edit', approvalController.edit);
router.post('/override', approvalController.override);
router.post('/skip', approvalController.skip);
router.post('/reviewers/:reviewerId/remind', approvalController.remind);

export const approvalRoutes = router;
