import { Hono } from 'hono';
import type { AppDeps } from '../app.ts';

export function brandRoutes(deps: AppDeps): Hono {
  return new Hono().get('/', (c) => c.json(deps.brand));
}
