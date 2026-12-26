import type { RequestHandler } from 'express';

/** At most `max` requests per address in each window. Kept in memory, so it counts per server. */
export function rateLimit(options: { max: number; windowMs: number; now?: () => number }): RequestHandler {
  const { max, windowMs, now = Date.now } = options;
  const seen = new Map<string, { count: number; endsAt: number }>();
  let cleanAt = now() + windowMs;

  return (req, res, next) => {
    const time = now();
    if (time >= cleanAt) {
      for (const [address, entry] of seen) if (entry.endsAt <= time) seen.delete(address);
      cleanAt = time + windowMs;
    }
    const address = req.ip ?? '';
    const present = seen.get(address);
    const entry = present && present.endsAt > time ? present : { count: 0, endsAt: time + windowMs };
    entry.count += 1;
    seen.set(address, entry);
    if (entry.count <= max) return next();
    res.setHeader('Retry-After', Math.ceil((entry.endsAt - time) / 1000));
    res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  };
}
