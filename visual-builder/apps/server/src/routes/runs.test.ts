import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { fileTraceSink } from '@vb/agent';
import { loadBrand, type Design } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'vb-runs-')); });
afterEach(() => rm(root, { recursive: true, force: true }));

test('trace route returns the run trace lines, [] when missing, 400 on a bad run id', async () => {
  const store = new FileStore(root);
  const app = createApp({ store, brand: loadBrand(brandJson) });
  const meta = await store.createProject({ name: 'T', design: sampleJson as unknown as Design });
  expect(await (await app.request(`/api/projects/${meta.id}/runs/r1/trace`)).json()).toEqual([]);
  await fileTraceSink(store).write(meta.id, 'r1', { at: 'now', node: 'chat_agent', promptVersion: '1', model: 'm', system: '', user: '', output: null, inputTokens: 1, cachedInputTokens: 0, outputTokens: 2, usd: 0.1, ms: 5, attempt: 1 });
  const rows = (await (await app.request(`/api/projects/${meta.id}/runs/r1/trace`)).json()) as { usd: number }[];
  expect(rows.map((r) => r.usd)).toEqual([0.1]);
  expect((await app.request(`/api/projects/${meta.id}/runs/r..1/trace`)).status).toBe(400);
});
