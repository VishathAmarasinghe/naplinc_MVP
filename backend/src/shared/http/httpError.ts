import type { Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

/** A refusal with a sentence that the user may read. `body` is added to the JSON answer. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: object
  ) {
    super(message);
  }
}

/** Runs a route and turns refusals into answers. Everything else goes to the global error handler. */
export function handle(fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (res.headersSent) return next(error);
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message, ...error.body });
      } else if (error instanceof ZodError) {
        res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request' });
      } else if (error instanceof Error && error.message === 'Forbidden') {
        res.status(403).json({ error: 'Forbidden' });
      } else {
        next(error);
      }
    }
  };
}
