import { serve } from '@hono/node-server';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { bagOfWordsEmbed, createRuntime, fakeChatFactoryFromFile, generateTool, registerAgentTool, restyleTool } from '@vb/agent';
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
await access(iconDir).catch(() => console.warn(`[server] no icons in ${iconDir}; run \`npm run sync-assets\``));
// VB_FAKE_MODEL=<json file> scripts the model for e2e tests; no OpenAI calls are made.
const fakeModel = process.env.VB_FAKE_MODEL;
if (fakeModel) console.warn(`[server] using the scripted fake model from ${fakeModel}`);
const runtime = await createRuntime({
  workspace: env.workspace,
  ...(fakeModel ? { chatFactory: await fakeChatFactoryFromFile(fakeModel), embedImpl: bagOfWordsEmbed } : { apiKey: process.env.OPENAI_API_KEY }),
});
registerAgentTool(generateTool);
registerAgentTool(restyleTool);
const app = createApp({ store: runtime.store, brand, icons: runtime.icons, runtime });

const shutdown = () => { void runtime.measurer.close().finally(() => process.exit(0)); };
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

serve({ fetch: app.fetch, hostname: env.host, port: env.port }, (info) => {
  console.log(`[server] http://${env.host}:${info.port} (workspace ${env.workspace})`);
});
