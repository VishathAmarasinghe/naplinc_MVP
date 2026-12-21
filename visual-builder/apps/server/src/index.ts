import { serve } from '@hono/node-server';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { bagOfWordsEmbed, checkLangfuse, createRuntime, fakeChatFactoryFromFile, generateTool, recoverRuns, registerAgentTool, restyleTool, startLangfuse, stopLangfuse } from '@vb/agent';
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
// Langfuse traces the real model only: scripted e2e runs would fill the project with noise.
const langfuse = fakeModel ? { on: false as const, reason: 'scripted fake model' } : startLangfuse();
console.log(`[server] Langfuse tracing ${langfuse.on ? `on (${langfuse.baseUrl})` : `off (${langfuse.reason})`}`);
if (langfuse.on) void checkLangfuse().then((problem) => { if (problem) console.warn(`[server] Langfuse: traces will not arrive, ${problem}`); });
const runtime = await createRuntime({
  workspace: env.workspace,
  ...(fakeModel ? { chatFactory: await fakeChatFactoryFromFile(fakeModel), embedImpl: bagOfWordsEmbed } : { apiKey: process.env.OPENAI_API_KEY }),
});
// Runs the last server left mid-step become failed; ones waiting on the user come back as interrupted.
const recovered = await recoverRuns(runtime);
if (recovered.interrupted || recovered.failed) console.warn(`[server] runs after restart: ${recovered.interrupted} waiting on the user, ${recovered.failed} stopped mid-step (failed)`);
registerAgentTool(generateTool);
registerAgentTool(restyleTool);
const app = createApp({ store: runtime.store, brand, icons: runtime.icons, runtime });

const shutdown = () => { void Promise.allSettled([runtime.measurer.close(), stopLangfuse()]).finally(() => process.exit(0)); };
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

serve({ fetch: app.fetch, hostname: env.host, port: env.port }, (info) => {
  console.log(`[server] http://${env.host}:${info.port} (workspace ${env.workspace})`);
});
