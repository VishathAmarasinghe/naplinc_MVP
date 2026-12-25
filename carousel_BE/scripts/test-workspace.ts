/**
 * A throwaway workspace for the canvas tests of carousel_maker_frontend: copies of the carousels the agents drew that have all their
 * slides, plus filled templates. Usage: tsx scripts/test-workspace.ts <folder>. The real workspace is only read.
 */
import { cp, mkdir, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pixelDiff } from '@vb/measure/node';
import type { RenderCtx } from '@vb/renderer';
import { loadBrand, type Design } from '@vb/schema';
import { FileStore } from '@vb/store';
import { loadTemplate, templateToDesign } from '@vb/templates';

/** The first two are tested in every way; the others only where a test is about all templates. */
const FIRST = ['dark-tape-labels', 'winding-road-map'];
const MARK = '.test-workspace';

const out = resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('Usage: tsx scripts/test-workspace.ts <folder>');
if (existsSync(out) && !existsSync(join(out, MARK))) throw new Error(`${out} exists and is not a test workspace`);
const real = resolve('workspace');
await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'projects'), { recursive: true });
await writeFile(join(out, MARK), '');
for (const f of ['brand.json', 'models.json', 'cliches.json', 'platforms.json']) await cp(join(real, f), join(out, f));
for (const d of ['fonts', 'icons']) await symlink(join(real, d), join(out, d));

const store = new FileStore(out);
const made: { id: string; name: string; from: string }[] = [];
for (const id of (await readdir(join(real, 'projects'))).sort()) {
  const file = join(real, 'projects', id, 'design.json');
  // Those the agents drew. What somebody makes from a template in the real workspace must not change the tests.
  if (!existsSync(file) || !existsSync(join(real, 'projects', id, 'source', 'storyline.json'))) continue;
  const design = JSON.parse(await readFile(file, 'utf8')) as Design;
  if (design.pages.length < 4) continue;
  const meta = await store.createProject({ name: `Real ${made.length + 1}`, design });
  for (const d of ['assets', 'source']) await cp(join(real, 'projects', id, d), join(out, 'projects', meta.id, d), { recursive: true });
  made.push({ id: meta.id, name: meta.name, from: id });
}

const brand = loadBrand(JSON.parse(await readFile(join(real, 'brand.json'), 'utf8')));
const ctx: RenderCtx = { brand, icon: () => undefined, assetUrl: (id) => id, assets: {}, filesBaseUrl: '/files', mode: 'export' };
const same = (() => ({ percent: 0, diffPixels: 0 })) as unknown as typeof pixelDiff;
const blank = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==', 'base64');
const others = (await readdir(resolve('templates'), { withFileTypes: true })).filter((d) => d.isDirectory() && !FIRST.includes(d.name)).map((d) => d.name).sort();
for (const slug of [...FIRST, ...others]) {
  const t = await loadTemplate(resolve('templates'), slug);
  const { design } = await templateToDesign(t, { ctx, brand, screenshot: async () => blank, diff: same, iconSearch: () => null, assetIds: new Set(), author: { name: 'Test Person', handle: '@test' } });
  const meta = await store.createProject({ name: `Template ${slug}`, design });
  // As a carousel that was made with this name has it.
  await store.writeProjectFile(meta.id, 'source/look.json', JSON.stringify({ name: 'Test Person', handle: '@test' }));
  made.push({ id: meta.id, name: meta.name, from: slug });
}
await writeFile(join(out, 'made.json'), JSON.stringify(made, null, 2));
console.log(made.map((m) => `${m.id}  (${m.from})`).join('\n'));
