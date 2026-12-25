import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { createRuntime, type Runtime } from '@vb/agent';
import { loadBrand, newDesign, type CheckItem, type Design, type ProjectMeta } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-check-'));
  const fs = await import('node:fs/promises');
  await fs.writeFile(join(root, 'brand.json'), JSON.stringify(brandJson));
  await fs.writeFile(join(root, 'models.json'), JSON.stringify(modelsJson));
  rt = await createRuntime({ workspace: root });
  app = createApp({ store: rt.store, brand: loadBrand(brandJson), runtime: rt });
}, 60000);
afterAll(async () => { await rt?.measurer.close(); await rm(root, { recursive: true, force: true }); });

const oversized = (): Design => {
  const d = structuredClone(sampleJson) as unknown as Design;
  const title = (d.pages[0]!.root as { children: { id: string; style?: Record<string, string> }[] }).children.find((c) => c.id === 'n2')!;
  title.style = { 'font-size': '400px' };
  return d;
};

describe('check endpoint', () => {
  test('check endpoint returns overflow error for a fixture with an oversized title', async () => {
    const created = await app.request('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Big', format: 'carousel', design: oversized() }) });
    const meta = (await created.json()) as ProjectMeta;
    const res = await app.request(`/api/projects/${meta.id}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pages: [oversized().pages[0]!.id] }) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { pages: { pageId: string; items: CheckItem[] }[] };
    expect(body.pages).toHaveLength(1);
    expect(body.pages[0]!.items.some((i) => i.check === 'overflow' && i.severity === 'error')).toBe(true);
    const saved = JSON.parse((await new FileStore(root).readProjectFile(meta.id, 'checks/latest.json'))!.toString('utf8'));
    expect(saved.pages[0].items.length).toBe(body.pages[0]!.items.length);
  }, 60000);
});

test('the reading check finds words in the colour of their ground, names a colour that reads, and finds nothing on a good post', async () => {
  const post = async (color?: string) => {
    const d = newDesign(rt.brand, 'single');
    d.pages[0]!.root.children = [{ id: 'n2', tag: 'h1', name: 'Headline', style: { 'font-size': '90px', ...(color ? { color } : {}) }, runs: [{ text: 'Words to read' }] }];
    d.nextId = 3;
    d.pages[0]!.background = [{ type: 'solid', color: '$bg' }];
    const { id } = await rt.store.createProject({ name: 'Read', design: d });
    return (await (await app.request(`/api/projects/${id}/reading`, { method: 'POST' })).json()) as { version: number; texts: { nodeId: string; use: string | null }[] };
  };
  expect((await post()).texts).toEqual([]);
  const { texts } = await post('$bg');
  expect(texts).toEqual([expect.objectContaining({ nodeId: 'n2' })]);
  expect(texts[0]!.use).toBeTruthy();
}, 30_000);
