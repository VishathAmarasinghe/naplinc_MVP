/**
 * Whether every saved design still looks the same: each page is drawn by an older copy of the renderer and by this one, and
 * the pictures are compared. No AI calls, nothing is written.
 * Usage: npx tsx scripts/compare-renders.ts <visual-builder folder with the older code and the workspace> [part] [of]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createIconIndex } from '@vb/assets';
import { createMeasurer, pixelDiff } from '@vb/measure/node';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { DesignSchema, loadBrand, type Design } from '@vb/schema';

const [oldRoot, part = '0', of = '1'] = process.argv.slice(2);
if (!oldRoot) throw new Error('name the folder of the older visual builder');
const root = resolve(oldRoot);
const old = (await import(pathToFileURL(join(root, 'packages/renderer/src/index.ts')).href)) as { renderPage: typeof renderPage };
const workspace = join(root, 'workspace');
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as never;
const brand = loadBrand(read(join(workspace, 'brand.json')));
const icons = await createIconIndex(join(workspace, 'icons', 'tabler'));
const files = readdirSync(join(workspace, 'projects')).flatMap((p) => {
  const dir = join(workspace, 'projects', p);
  const own = existsSync(join(dir, 'concepts')) ? readdirSync(join(dir, 'concepts')).map((c) => join(dir, 'concepts', c, 'design.json')) : [];
  return [...own, join(dir, 'design.json')].filter((f) => existsSync(f)).map((file) => ({ project: p, file }));
}).filter((_, i) => i % Number(of) === Number(part));
const measurer = await createMeasurer({ filesRoot: workspace, poolSize: 4 });
let same = 0;
const other: string[] = [];
const one = async ({ project, file }: (typeof files)[number]) => {
  const design = DesignSchema.parse(read(file)) as Design;
  const list = join(workspace, 'projects', project, 'assets.json');
  const assets = (existsSync(list) ? read(list) : {}) as Record<string, { width: number; height: number; brightness: number; preview: string }>;
  const ctx: RenderCtx = {
    brand, icon: (n) => icons.get(n), assets, filesBaseUrl: 'http://vb.local/files', mode: 'export',
    assetUrl: (id) => `http://vb.local/files/projects/${encodeURIComponent(project)}/assets/${encodeURIComponent(assets[id]?.preview ?? id)}`,
  };
  for (const p of design.pages) {
    const [a, b] = await Promise.all([old.renderPage(design, p.id, ctx), renderPage(design, p.id, ctx)].map((h) => measurer.screenshot(h)));
    const { percent } = pixelDiff(a!, b!);
    if (percent === 0) same++; else other.push(`${percent}% ${file.slice(workspace.length + 10)} ${p.id}`);
  }
};
const queue = [...files];
await Promise.all(Array.from({ length: 2 }, async () => { for (let f = queue.shift(); f; f = queue.shift()) await one(f); }));
await measurer.close();
console.log(`${files.length} designs: ${same} pages the same, ${other.length} different${other.length ? `\n${other.slice(0, 20).join('\n')}` : ''}`);
if (other.length) process.exitCode = 1;
