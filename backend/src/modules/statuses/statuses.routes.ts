import { Router } from 'express';
import { requireAction } from '../workspaces/requireAction';
import { statusesController } from './statuses.controller';

/** Mounted at /api/workspaces/:workspaceId/statuses. Every change answers the whole list. */
const router = Router({ mergeParams: true });
router.get('/', requireAction('posts.create'), statusesController.list);

router.use(requireAction('workspace.manage'));
router.post('/', statusesController.add);
router.put('/order', statusesController.order);
router.patch('/:statusId', statusesController.update);
router.delete('/:statusId', statusesController.remove);

export const statusesRoutes = router;
