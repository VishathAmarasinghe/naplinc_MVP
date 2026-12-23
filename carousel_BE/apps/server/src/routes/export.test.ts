import { afterEach, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, type ClaimReport } from '@vb/schema';
import { fakeMeasurer } from '../../../../packages/agent/test/fakeMeasurer.ts';
import { cleanDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { createApp } from '../app.ts';

afterEach(() => vi.restoreAllMocks());
const json = { 'content-type': 'application/json' };
const framing = (ids: string[]) => ({ texts: ids.map((partId) => ({ partId, verdict: 'framing', reason: 'states no fact', suggestion: null })), missingItems: [], mustIncludeMissing: [] });
const ALL = Array.from({ length: 30 }, (_, i) => `n${i + 1}`);

async function withApp(responses: unknown[], fn: (post: (path: string, body?: unknown) => Promise<Response>, env: TestEnv, get: (url: string) => Promise<Response>) => Promise<void>) {
  const env = await testEnv({ design: cleanDesign(), responses: responses as never, measurer: fakeMeasurer() });
  try {
    const app = createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
    await fn(async (path, body = {}) => app.request(`/api/projects/${env.projectId}/${path}`, { method: 'POST', headers: json, body: JSON.stringify(body) }), env, async (url) => app.request(url));
  } finally { await env.cleanup(); }
}

test('export is refused while a text has no fact behind it; accepting each one lets it through, one PNG per page', () => withApp([framing(ALL)], async (post, _env, get) => {
  const refused = await post('export', { format: 'png' });
  expect(refused.status).toBe(409);
  const body = await refused.json() as { error: string; report: ClaimReport };
  expect(body.error).toBe('claims_open');
  // The caption names a year no source has.
  const open = body.report.texts.filter((t) => t.verdict === 'unsupported' || t.verdict === 'overstated');
  expect(open.map((t) => t.partId)).toContain('n10');
  for (const t of open) expect((await post('claims/accept', { partId: t.partId, accept: true })).status).toBe(200);
  expect((await post('claims/accept', { partId: 'n404', accept: true })).status).toBe(404);

  const ok = await post('export', { format: 'png' });
  expect(ok.status).toBe(200);
  const { version, files } = await ok.json() as { version: number; files: { name: string; url: string }[] };
  expect(files.map((f) => f.name)).toEqual(['page-1.png', 'page-2.png']);
  const png = await get(files[0]!.url);
  expect(png.status).toBe(200);
  expect(files[0]!.url).toContain(`/exports/v${version}/`);
  expect(Buffer.from(await png.arrayBuffer()).subarray(1, 4).toString()).toBe('PNG');
}));

test('a model that cannot answer does not let an export through', () => withApp([new Error('boom')], async (post) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await post('export', { format: 'png' });
  expect(res.status).toBe(409);
  expect((await res.json() as { report: ClaimReport }).report.texts.some((t) => t.by === 'none')).toBe(true);
}));

test('bad input: an unknown format is 400, an unknown project 404', () => withApp([], async (post, env) => {
  expect((await post('export', { format: 'pdf' })).status).toBe(400);
  const app = createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
  expect((await app.request('/api/projects/nope-123456/claims', { method: 'POST' })).status).toBe(404);
}));
