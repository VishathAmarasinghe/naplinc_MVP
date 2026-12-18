import { Hono } from 'hono';
import type { Runtime } from '@vb/agent';
import { ZodError } from 'zod';
import { emptyIconIndex, type IconIndex } from '@vb/assets';
import { validateBlockData } from '@vb/blocks';
import type { ApplyOptions } from '@vb/ops';
import type { BrandKit } from '@vb/schema';
import { NotFoundError, PathError, type Storage } from '@vb/store';
import { assetRoutes } from './routes/assets.ts';
import { brandRoutes } from './routes/brand.ts';
import { chatRoutes } from './routes/chat.ts';
import { checkRoutes } from './routes/check.ts';
import { fileRoutes } from './routes/files.ts';
import { iconRoutes } from './routes/icons.ts';
import { projectRoutes } from './routes/projects.ts';
import { runRoutes } from './routes/runs.ts';

export type AppDeps = { store: Storage; brand: BrandKit; validateBlock?: ApplyOptions['validateBlock']; icons?: IconIndex; runtime?: Runtime };

export class BadRequest extends Error {}

export function createApp(input: AppDeps): Hono {
  // Block data is checked against the block registry unless a test passes its own validator.
  const deps: AppDeps = { ...input, validateBlock: input.validateBlock ?? validateBlockData };
  const app = new Hono();
  app.route('/api/projects', projectRoutes(deps));
  app.route('/api/projects', assetRoutes(deps));
  app.route('/api/projects', runRoutes(deps.store));
  if (deps.runtime) {
    app.route('/api/projects', checkRoutes(deps.runtime));
    app.route('/api', chatRoutes(deps.runtime));
  }
  app.route('/api/brand', brandRoutes(deps));
  app.route('/api/icons', iconRoutes(deps.icons ?? emptyIconIndex));
  app.route('/files', fileRoutes(deps));
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((err, c) => {
    if (err instanceof PathError) return c.json({ error: 'bad_path', message: err.message }, 400);
    if (err instanceof NotFoundError) return c.json({ error: 'not_found', message: err.message }, 404);
    if (err instanceof ZodError) return c.json({ error: 'invalid', issues: err.issues }, 400);
    if (err instanceof BadRequest) return c.json({ error: 'bad_request', message: err.message }, 400);
    console.error(err);
    return c.json({ error: 'internal', message: err.message }, 500);
  });
  return app;
}
