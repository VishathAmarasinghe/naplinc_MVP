import { Router, type Request } from 'express';
import { z } from 'zod';
import { handle } from '../../shared/http/httpError';
import { notificationsService } from './notifications.service';

const readSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ postId: z.string().min(1) }),
  z.object({ ids: z.array(z.string()).max(100) }),
]);

const userIdOf = (req: Request) => (req as any).user.id as string;

/** Mounted at /api/notifications behind `authenticate`. Everyone sees only their own. */
const router = Router();

router.get(
  '/',
  handle(async (req, res) => {
    res.json({ notifications: await notificationsService.list(userIdOf(req)) });
  })
);
router.get(
  '/unread-count',
  handle(async (req, res) => {
    res.json({ count: await notificationsService.unreadCount(userIdOf(req)) });
  })
);
router.post(
  '/read',
  handle(async (req, res) => {
    const input = readSchema.parse(req.body);
    await notificationsService.markRead(userIdOf(req), input);
    res.json({ count: await notificationsService.unreadCount(userIdOf(req)) });
  })
);

export const notificationsRoutes = router;
