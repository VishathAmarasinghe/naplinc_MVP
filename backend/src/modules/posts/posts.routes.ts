import { Router } from 'express';
import { requireAction } from '../workspaces/requireAction';
import { approvalRoutes } from '../approval/approval.routes';
import { postsController } from './posts.controller';

/** Mounted at /api/workspaces/:workspaceId/posts. Whether someone may change this one post is checked in the service. */
const router = Router({ mergeParams: true });

// Everyone who sees a post may comment on it; for clients the service allows it only during their review
const comments = Router({ mergeParams: true });
comments.use(requireAction('posts.read'));
comments.get('/', postsController.comments);
comments.post('/', postsController.addComment);
comments.patch('/:commentId', postsController.resolveComment);
router.use('/:postId/comments', comments);
router.use('/:postId/approval', approvalRoutes);

router.use((req, res, next) =>
  requireAction(req.method === 'GET' ? 'posts.read' : 'posts.create')(req, res, next)
);

router.get('/', postsController.list);
router.post('/', postsController.create);
router.post('/from-run', postsController.fromRun);
router.post('/import', postsController.import);
router.get('/options', postsController.options);
router.get('/waiting', postsController.waiting);
router.get('/board', requireAction('posts.readAll'), postsController.board);
router.get('/:postId', postsController.get);
router.patch('/:postId', postsController.save);
router.delete('/:postId', postsController.remove);
router.post('/:postId/place', postsController.place);
router.post('/:postId/archive', postsController.archive);
router.post('/:postId/unarchive', postsController.unarchive);
router.get('/:postId/versions', requireAction('posts.readAll'), postsController.versions);
router.post('/:postId/versions/:versionId/restore', postsController.restore);
router.post('/:postId/quality-review', postsController.qualityReview);
router.post('/:postId/quality-review/remediate', postsController.remediate);
router.get('/:postId/events', requireAction('posts.readAll'), postsController.events);

export const postsRoutes = router;
