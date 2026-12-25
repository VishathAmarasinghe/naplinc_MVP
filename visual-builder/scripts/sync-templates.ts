/**
 * Brings the search index in line with the templates' statuses, as the running server does by itself.
 * Usage: npm run templates:sync [-- --dry-run]      A dry run only lists what would change.
 */
import { buildCatalog, openaiEmbedder, qdrantStore, syncIndex } from '@vb/templates';
import { openStudio } from './studio.ts';

const dryRun = process.argv.includes('--dry-run');
const { settings, studio, measurer } = await openStudio();
try {
  const { catalog } = await buildCatalog(settings.catalog, studio);
  for (const b of catalog.broken) console.log(`cannot be read: ${b.slug} (${b.problems.join('; ')})`);
  const { actions, errors } = await syncIndex({ file: settings.catalog, catalog, store: qdrantStore(settings), embedder: openaiEmbedder(settings), dryRun });
  for (const a of actions) console.log(`${dryRun ? 'would ' : ''}${a.kind}: ${a.slug} (${a.why})`);
  for (const e of errors) console.log(`problem: ${e}`);
  if (!actions.length) console.log('nothing is published, and the index is empty');
  if (errors.length) process.exitCode = 1;
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await measurer.close();
}
