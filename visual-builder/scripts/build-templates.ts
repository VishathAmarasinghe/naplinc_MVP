/**
 * Checks every template, draws its previews and writes templates/catalog.json. No AI calls. Unchanged templates are not
 * checked again unless --full is given. Usage: npm run templates [-- --full]
 * Exit code 1 when a published template has a problem. A draft may have some.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIconIndex } from '@vb/assets';
import { createMeasurer, pixelDiff } from '@vb/measure/node';
import { loadBrand } from '@vb/schema';
import { buildCatalog } from '@vb/templates';

const root = fileURLToPath(new URL('..', import.meta.url));
const workspace = join(root, 'workspace');
const brand = loadBrand(JSON.parse(await readFile(join(workspace, 'brand.json'), 'utf8')));
const index = await createIconIndex(join(workspace, 'icons', 'tabler'));
const icons = { get: (n: string) => index.get(n), search: (q: string) => (index.has(q) ? `tabler:${q}` as const : index.search(q, 1)[0]?.name ?? null) };
const measurer = await createMeasurer({ filesRoot: workspace, poolSize: 4 });
try {
  const { catalog, notes } = await buildCatalog(join(root, 'templates', 'catalog.json'), { brand, measurer, icons, diff: pixelDiff }, { full: process.argv.includes('--full') });
  for (const t of catalog.templates) {
    if (t.check.ok && !notes[t.slug]) continue;
    console.log(`${t.check.ok ? 'ok  ' : 'FAIL'} ${t.slug} (${t.status})`);
    for (const p of t.check.problems) console.log(`  - ${p}`);
    if (process.argv.includes('--notes')) for (const n of notes[t.slug] ?? []) console.log(`  note: ${n}`);
  }
  for (const b of catalog.broken) console.log(`FAIL ${b.slug}\n  - ${b.problems.join('\n  - ')}`);
  console.log(`${catalog.templates.filter((t) => t.check.ok).length} of ${catalog.templates.length + catalog.broken.length} templates pass`);
  if (catalog.broken.length || catalog.templates.some((t) => !t.check.ok && t.status !== 'draft' && t.status !== 'removed')) process.exitCode = 1;
} finally {
  await measurer.close();
}
