import { serve } from '@hono/node-server';
import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bagOfWordsEmbed, checkLangfuse, createRuntime, fakeChatFactoryFromFile, generateTool, type FakeRouteModule, recoverRuns, registerAgentTool, startLangfuse, stopLangfuse } from '@vb/agent';
import { pixelDiff } from '@vb/measure/node';
import { BIN_DAYS } from '@vb/schema';
import { indexSettings, startTemplateIndex, templateShelf } from '@vb/templates';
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
// VB_FAKE_ROUTES=<module> adds scripted answers in code before the JSON file's (e2e: the two agents' drafts).
const fakeRoutes = fakeModel && process.env.VB_FAKE_ROUTES ? (await import(pathToFileURL(resolve(process.env.VB_FAKE_ROUTES)).href)) as FakeRouteModule : undefined;
const runtime = await createRuntime({
  workspace: env.workspace,
  ...(fakeModel ? { chatFactory: await fakeChatFactoryFromFile(fakeModel, fakeRoutes), embedImpl: bagOfWordsEmbed } : { apiKey: process.env.OPENAI_API_KEY }),
});
// Runs the last server left mid-step become stopped and can continue; ones waiting on the user come back as interrupted.
const recovered = await recoverRuns(runtime);
if (recovered.interrupted || recovered.stopped) console.warn(`[server] runs after restart: ${recovered.interrupted} waiting on the user, ${recovered.stopped} stopped (they can continue)`);
const removed = await runtime.store.emptyBin(new Date(Date.now() - BIN_DAYS * 86_400_000));
if (removed.length) console.log(`[server] ${removed.length} carousels were in the bin for over ${BIN_DAYS} days and are removed: ${removed.join(', ')}`);
registerAgentTool(generateTool);
// The template search index follows templates/*/info.json (docs/template-index.md); the server runs without it too.
const templates = fakeModel ? undefined : startTemplateIndex(indexSettings(process.cwd()), { brand, measurer: runtime.measurer, diff: pixelDiff });
// The design agent searches the same index; a search that does not answer never stops a carousel.
if (templates) runtime.templates = templates.library;
// Using one by hand needs its files only.
const shelf = templateShelf(indexSettings(process.cwd()).catalog);
runtime.shelf = shelf;
const app = createApp({ store: runtime.store, brand, icons: runtime.icons, runtime, shelf, ...(templates ? { templates } : {}) });

const shutdown = () => { templates?.close(); void Promise.allSettled([runtime.measurer.close(), stopLangfuse()]).finally(() => process.exit(0)); };
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

serve({ fetch: app.fetch, hostname: env.host, port: env.port }, (info) => {
  console.log(`[server] http://${env.host}:${info.port} (workspace ${env.workspace})`);
});
