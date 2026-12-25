import { Hono } from 'hono';
import { Jobs, ResumeError, type Runtime } from '@vb/agent';
import { ZodError } from 'zod';
import { emptyIconIndex, type IconIndex } from '@vb/assets';
import { validateBlockData } from '@vb/blocks';
import type { ApplyOptions } from '@vb/ops';
import type { BrandKit } from '@vb/schema';
import { NotFoundError, PathError, type Storage } from '@vb/store';
import type { TemplateIndex, TemplateShelf } from '@vb/templates';
import { assetRoutes } from './routes/assets.ts';
import { ownPagesOnly } from './guard.ts';
import { brandRoutes, projectBrandRoutes } from './routes/brand.ts';
import { chatRoutes } from './routes/chat.ts';
import { conversationRoutes } from './routes/chats.ts';
import { checkRoutes } from './routes/check.ts';
import { exportRoutes } from './routes/export.ts';
import { fileRoutes } from './routes/files.ts';
import { iconRoutes } from './routes/icons.ts';
import { paletteRoutes } from './routes/palettes.ts';
import { projectRoutes } from './routes/projects.ts';
import { sourceRoutes } from './routes/sources.ts';
import { conceptRoutes } from './routes/concepts.ts';
import { runActionRoutes, runRoutes } from './routes/runs.ts';
import { templateIndexRoutes } from './routes/templates.ts';
import { templateUseRoutes } from './routes/useTemplate.ts';
import { themeRoutes } from './routes/themes.ts';

export type AppDeps = { store: Storage; brand: BrandKit; validateBlock?: ApplyOptions['validateBlock']; icons?: IconIndex; runtime?: Runtime; /** The search index of the templates. */ templates?: TemplateIndex; /** Their files, for using one by hand. */ shelf?: TemplateShelf };

export class BadRequest extends Error {}

export function createApp(input: AppDeps): Hono {
  // Block data is checked against the block registry unless a test passes its own validator.
  const deps: AppDeps = { ...input, validateBlock: input.validateBlock ?? validateBlockData };
  const app = new Hono();
  app.use('/api/*', ownPagesOnly);
  app.route('/api/projects', projectRoutes(deps));
  app.route('/api/projects', assetRoutes(deps));
  app.route('/api/projects', projectBrandRoutes(deps));
  app.route('/api/projects', sourceRoutes(deps));
  app.route('/api/projects', runRoutes(deps.store));
  app.route('/api/projects', conceptRoutes(deps.store));
  if (deps.runtime) {
    // One list: a chat message and an answer on a card never run at once in the same carousel.
    const jobs = new Jobs();
    app.route('/api/projects', conversationRoutes(deps.store, jobs));
    app.route('/api/projects', checkRoutes(deps.runtime));
    app.route('/api/projects', exportRoutes(deps.runtime));
    app.route('/api', chatRoutes(deps.runtime, jobs));
    app.route('/api', runActionRoutes(deps.runtime, jobs));
  }
  app.route('/api/brand', brandRoutes(deps));
  app.route('/api/themes', themeRoutes());
  app.route('/api/palettes', paletteRoutes(deps.store));
  if (deps.runtime && deps.shelf) app.route('/api', templateUseRoutes(deps.runtime, deps.shelf));
  if (deps.templates) app.route('/api/templates', templateIndexRoutes(deps.templates));
  app.route('/api/icons', iconRoutes(deps.icons ?? emptyIconIndex));
  app.route('/files', fileRoutes(deps));
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((err, c) => {
    if (err instanceof ResumeError) return c.json(err.body, err.status);
    if (err instanceof PathError) return c.json({ error: 'bad_path', message: err.message }, 400);
    if (err instanceof NotFoundError) return c.json({ error: 'not_found', message: err.message }, 404);
    if (err instanceof ZodError) return c.json({ error: 'invalid', issues: err.issues }, 400);
    if (err instanceof BadRequest) return c.json({ error: 'bad_request', message: err.message }, 400);
    console.error(err);
    return c.json({ error: 'internal', message: err.message }, 500);
  });
  return app;
}
