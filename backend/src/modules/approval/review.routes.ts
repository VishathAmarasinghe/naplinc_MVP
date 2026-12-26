import { Router, type Request } from 'express';
import { handle } from '../../shared/http/httpError';
import { rateLimit } from '../../shared/http/rateLimit';
import { commentSchema } from '../posts/posts.validation';
import { linkDecisionSchema } from './approval.validation';
import { reviewService } from './review.service';

/**
 * Mounted at /api/review, without sign-in. The token of the email comes in a header, so that it stands in
 * no address and no log. The login cookie is never looked at: whoever has the link acts as the link.
 */
const router = Router();
router.use(rateLimit({ max: 60, windowMs: 60_000 }));
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const tokenOf = (req: Request) => req.headers['x-review-token'];

router.get(
  '/',
  handle(async (req, res) => {
    res.json({ review: await reviewService.read(tokenOf(req)) });
  })
);
router.post(
  '/decision',
  handle(async (req, res) => {
    res.json({ review: await reviewService.decide(tokenOf(req), linkDecisionSchema.parse(req.body)) });
  })
);
router.post(
  '/comments',
  handle(async (req, res) => {
    const { text } = commentSchema.pick({ text: true }).parse(req.body);
    res.status(201).json({ review: await reviewService.comment(tokenOf(req), text) });
  })
);

export const reviewRoutes = router;
