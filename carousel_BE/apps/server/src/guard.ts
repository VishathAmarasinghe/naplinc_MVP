import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';

/**
 * The server has no login yet and listens on this computer, so any website that is open in the browser could send it
 * changes. Browsers say where a request comes from; programs (tests, scripts) do not send this header.
 */
export const ownPagesOnly: MiddlewareHandler = async (c, next) => {
  const from = c.req.header('sec-fetch-site');
  const reads = c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS';
  if (!reads && from && from !== 'same-origin' && from !== 'none') return c.json({ error: 'forbidden', message: 'This request comes from another website' }, 403);
  await next();
};

/** Refuses a body while it arrives, before it is held in memory. A form needs a little more than its file. */
export const atMost = (bytes: number, message: string): MiddlewareHandler => bodyLimit({ maxSize: bytes + 64 * 1024, onError: (c) => c.json({ error: 'too_large', message }, 413) });
