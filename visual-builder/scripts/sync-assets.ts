// Copies the self-hosted assets into the workspace: Tabler outline icons with search keywords, and the
// brand's fontsource woff2 files. Safe to run again: files already identical are left alone.
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(root, process.env['VB_WORKSPACE'] ?? 'workspace');
const modules = join(root, 'node_modules');

const FONTS: { pkg: string; slug: string; weights: number[] }[] = [
  { pkg: '@fontsource/outfit', slug: 'outfit', weights: [400, 500, 600, 700, 800] },
  { pkg: '@fontsource/jetbrains-mono', slug: 'jetbrains-mono', weights: [400, 700] },
];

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

async function syncFonts(): Promise<string> {
  let copied = 0;
  let total = 0;
  for (const font of FONTS) {
    const out = join(workspace, 'fonts', font.slug);
    await mkdir(out, { recursive: true });
    for (const w of font.weights) {
      const file = `${font.slug}-latin-${w}-normal.woff2`;
      total++;
      if (await copyIfChanged(join(modules, font.pkg, 'files', file), join(out, file))) copied++;
    }
  }
  return `fonts: ${total} files (${copied} copied)`;
}

console.log(`[sync-assets] workspace ${workspace}`);
console.log(`[sync-assets] ${await syncIcons()}`);
console.log(`[sync-assets] ${await syncFonts()}`);
