import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import { createRuntime, type Runtime } from '@vb/agent';
import { backgroundOps, paletteOps } from '@vb/ops';
import { DesignSchema, loadBrand, newDesign, paletteTokens, StyleSheetSchema, type Design, type Operation, type StyleSheet } from '@vb/schema';
import { createApp } from '../app.ts';

/** What the Design tab needs of the server: own palettes, and which words are hard to read by the pixels. */

let root: string;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-look-'));
  await writeFile(join(root, 'brand.json'), JSON.stringify(brandJson));
  await writeFile(join(root, 'models.json'), JSON.stringify(modelsJson));
  rt = await createRuntime({ workspace: root });
  app = createApp({ store: rt.store, brand: loadBrand(brandJson), runtime: rt });
}, 60_000);
afterAll(async () => { await rt?.measurer.close(); await rm(root, { recursive: true, force: true }); });

const send = (method: string, path: string, body?: unknown) => app.request(path, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const light = { bg: '#FFFFFF', ink: '#111111', accent: '#5B4BDB' } as const;
const text = (id: string, top: number, color: string, more: object = {}) => ({ id, tag: 'p', name: id, style: { position: 'absolute', left: '80px', top: `${top}px`, width: '900px', 'font-size': '60px', color }, runs: [{ text: 'Words that everybody can read' }], ...more });
const design = (): Design => DesignSchema.parse({
  ...newDesign(loadBrand(brandJson), 'carousel'), tokens: paletteTokens(light), nextId: 100,
  pages: [{ id: 'p1', background: [{ type: 'solid', color: '$bg' }], root: { id: 'n1', tag: 'div', style: { position: 'relative', width: '1080px', height: '1350px' }, children: [text('n2', 100, '$ink'), text('n3', 400, '#EEEEEE'), text('n4', 700, '$ink', { style: { position: 'absolute', left: '80px', top: '700px', width: '900px', 'font-size': '60px', color: '$ink', opacity: '0.3' } })] } }],
});

test('own palettes are kept, two at once too, and can be removed', async () => {
  expect(await (await send('GET', '/api/palettes')).json()).toEqual([]);
  await Promise.all(['Sea', 'Sand'].map((name) => send('POST', '/api/palettes', { name, colors: light })));
  const list = await (await send('GET', '/api/palettes')).json() as { slug: string; name: string }[];
  expect(list.map((p) => p.name).sort()).toEqual(['Sand', 'Sea']);
  expect(await (await send('DELETE', `/api/palettes/${list[0]!.slug}`)).json()).toHaveLength(1);
  expect((await send('POST', '/api/palettes', { name: 'x', colors: { bg: 'red' } })).status).toBe(400);
});

test('words that are hard to read are named, with a colour that reads there', async () => {
  const { id } = await rt.store.createProject({ name: 'Reading', design: design() });
  const { texts } = await (await send('POST', `/api/projects/${id}/reading`, {})).json() as { texts: { nodeId: string; use: string | null }[] };
  expect(texts.map((t) => [t.nodeId, t.use])).toEqual([['n3', '$ink'], ['n4', null]]);
}, 60_000);

test('new colours reach the style sheet the agents draw by, and an undo takes them back there too', async () => {
  const made = design();
  const font = { family: 'Inter', weight: 400 };
  const sheet: StyleSheet = {
    version: 1, mood: 'calm', theme: made.theme, tokens: made.tokens, fonts: { heading: font, secondary: font, body: font, accent: font },
    sizes: { coverTitle: 140, title: 90, item: 48, body: 32, label: 32, number: 200 }, margin: 64, title: { align: 'left', top: 96 }, line: 6, corner: 24, drawing: '', pictures: '', footer: '',
    backgrounds: [{ name: 'A', use: '', layers: [{ type: 'solid', color: '$bg' }], ink: 'ink' }], closing: '', layouts: [{ name: 'a', use: '', sketch: '' }, { name: 'b', use: '', sketch: '' }], slides: [],
  };
  const { id } = await rt.store.createProject({ name: 'Sheet', design: made });
  await rt.store.saveVersion(id, made, { author: 'agent', sides: { styles: JSON.stringify(sheet) } });
  const now = async () => StyleSheetSchema.parse(JSON.parse((await rt.store.readSide(id, 'styles'))!.toString()));
  const ops: Operation[] = [
    ...paletteOps(made, 'dark', { bg: '#101418', ink: '#F2F5F7', accent: '#35D0A5' }, 'all'),
    ...backgroundOps(made, (l) => [...l, { type: 'pattern', pattern: 'grid', color: '$ink', opacity: 0.1 }], 'all'),
  ];
  const saved = await send('POST', `/api/projects/${id}/ops`, { baseVersion: 2, author: 'user', ops });
  expect(saved.status).toBe(200);
  expect((await now()).tokens.bg).toBe('#101418');
  expect((await now()).backgrounds[0]!.layers.map((l) => l.type)).toEqual(['solid', 'pattern']);
  expect((await send('POST', `/api/projects/${id}/undo`, { from: 3 })).status).toBe(200);
  expect(await now()).toEqual(sheet);
});
