// Copies the self-hosted assets into the workspace: Tabler outline icons with search keywords, and the
// woff2 files of every font in the catalog (packages/schema/src/fontCatalog.ts). Safe to run again: files already identical are left alone.
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fontSlug } from '@vb/renderer';
import { FONT_CATALOG } from '@vb/schema';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(root, process.env['VB_WORKSPACE'] ?? 'workspace');
const modules = join(root, 'node_modules');

async function sameSize(a: string, b: string): Promise<boolean> {
  try {
    const [x, y] = await Promise.all([stat(a), stat(b)]);
    return x.size === y.size;
  } catch {
    return false;
  }
}

async function copyIfChanged(from: string, to: string): Promise<boolean> {
  if (await sameSize(from, to)) return false;
  await copyFile(from, to);
  return true;
}

async function syncIcons(): Promise<string> {
  const src = join(modules, '@tabler/icons/icons/outline');
  const out = join(workspace, 'icons/tabler');
  await mkdir(out, { recursive: true });
  const files = (await readdir(src)).filter((f) => f.endsWith('.svg'));
  let copied = 0;
  for (const f of files) if (await copyIfChanged(join(src, f), join(out, f))) copied++;
  // icons.json: { [name]: { name, category, tags: string[], styles: { outline?, filled? } } }
  const meta = JSON.parse(await readFile(join(modules, '@tabler/icons/icons.json'), 'utf8')) as Record<string, { tags?: (string | number)[]; category?: string }>;
  const names = new Set(files.map((f) => f.slice(0, -4)));
  const keywords: Record<string, string[]> = {};
  for (const name of [...names].sort()) {
    const m = meta[name];
    const words = [...(m?.tags ?? []).map(String), ...(m?.category ? [m.category] : [])].map((w) => w.toLowerCase());
    keywords[name] = [...new Set(words)];
  }
  await writeFile(join(out, 'keywords.json'), `${JSON.stringify(keywords)}\n`);
  return `icons: ${files.length} outline icons (${copied} copied), keywords for ${Object.keys(keywords).length}`;
}

/** Every font of the catalog: from node_modules when installed there, else fetched once from Fontsource's CDN at its fixed version. */
async function syncFonts(): Promise<string> {
  const jobs = FONT_CATALOG.flatMap((f) => f.weights.map((weight) => ({ slug: fontSlug(f.family), weight, version: f.version })));
  let added = 0;
  const failed: string[] = [];
  const one = async ({ slug, weight, version }: (typeof jobs)[number]) => {
    const file = `${slug}-latin-${weight}-normal.woff2`;
    const to = join(workspace, 'fonts', slug, file);
    if (await stat(to).then((s) => s.size > 0, () => false)) return;
    await mkdir(dirname(to), { recursive: true });
    try {
      await copyFile(join(modules, '@fontsource', slug, 'files', file), to);
    } catch {
      const url = `https://cdn.jsdelivr.net/fontsource/fonts/${slug}@${version}/latin-${weight}-normal.woff2`;
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
      const data = res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
      if (!data || data.subarray(0, 4).toString('latin1') !== 'wOF2') { failed.push(file); return; }
      await writeFile(to, data);
    }
    added++;
  };
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 12 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await one(j); }));
  if (failed.length) { process.exitCode = 1; console.error(`[sync-assets] could not get ${failed.length} fonts, run it again: ${failed.join(', ')}`); }
  return `fonts: ${jobs.length} files of ${FONT_CATALOG.length} families (${added} added)`;
}

console.log(`[sync-assets] workspace ${workspace}`);
console.log(`[sync-assets] ${await syncIcons()}`);
console.log(`[sync-assets] ${await syncFonts()}`);
