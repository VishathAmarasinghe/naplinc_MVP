import { serve } from '@hono/node-server';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { createIconIndex, emptyIconIndex } from '@vb/assets';
import { FileStore } from '@vb/store';
import { createApp } from './app.ts';
import { loadEnv } from './env.ts';
import { ensureWorkspace, readBrand } from './workspace.ts';

const env = loadEnv();
try {
  await ensureWorkspace(env.workspace);
} catch (e) {
  console.error(`[server] ${(e as Error).message}`);
  process.exit(1);
}
const brand = await readBrand(env.workspace);
const iconDir = join(env.workspace, 'icons', 'tabler');
const icons = await access(iconDir).then(
  () => createIconIndex(iconDir),
  () => {
    console.warn(`[server] no icons in ${iconDir}; run \`npm run sync-assets\``);
    return emptyIconIndex;
  },
);
const app = createApp({ store: new FileStore(env.workspace), brand, icons });

serve({ fetch: app.fetch, hostname: env.host, port: env.port }, (info) => {
  console.log(`[server] http://${env.host}:${info.port} (workspace ${env.workspace})`);
});
