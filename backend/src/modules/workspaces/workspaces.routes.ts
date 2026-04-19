import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { workspaceImageUploadMiddleware } from '../../shared/uploads/workspaceImageUpload';
import { workspacesController } from './workspaces.controller';

const router = Router();

router.use(authenticate);

router.get('/', (req, res) => workspacesController.list(req, res));
router.patch('/me/active', (req, res) => workspacesController.setActive(req, res));
router.post('/invites/accept', (req, res) => workspacesController.acceptInvite(req, res));
router.post('/upload-image', workspaceImageUploadMiddleware, (req, res) =>
  workspacesController.uploadWorkspaceImage(req, res)
);
router.post('/', (req, res) => workspacesController.create(req, res));

router.get('/:workspaceId/members', (req, res) => workspacesController.members(req, res));
router.post('/:workspaceId/invites', (req, res) => workspacesController.invite(req, res));
router.patch('/:workspaceId/members/:memberId', (req, res) => workspacesController.patchMember(req, res));
router.post('/:workspaceId/members/:memberId/deactivate', (req, res) =>
  workspacesController.deactivateMember(req, res)
);

router.patch('/:workspaceId', (req, res) => workspacesController.update(req, res));
router.delete('/:workspaceId', (req, res) => workspacesController.remove(req, res));

export default router;
