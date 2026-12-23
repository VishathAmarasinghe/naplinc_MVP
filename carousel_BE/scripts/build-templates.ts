/**
 * Checks every template, draws its previews and writes the catalog; the index is not touched. Usage: npm run templates
 * Exit code 1 when a published template has a problem. A draft may have some.
 */
import { buildCatalog } from '@vb/templates';
import { openStudio } from './studio.ts';

const { settings, studio, measurer } = await openStudio();
try {
  const { catalog, notes } = await buildCatalog(settings.catalog, studio, { full: true });
  for (const t of catalog.templates) {
    console.log(`${t.check.ok ? 'ok  ' : 'FAIL'} ${t.slug} (${t.status})`);
    for (const p of t.check.problems) console.log(`  - ${p}`);
    for (const n of notes[t.slug] ?? []) console.log(`  note: ${n}`);
  }
  for (const b of catalog.broken) console.log(`FAIL ${b.slug}\n  - ${b.problems.join('\n  - ')}`);
  console.log(`${settings.catalog}: ${catalog.templates.length} templates`);
  if (catalog.broken.length || catalog.templates.some((t) => !t.check.ok && t.status !== 'draft' && t.status !== 'removed')) process.exitCode = 1;
} finally {
  await measurer.close();
}
