/**
 * Screenshot a local HTML design (one the user owns) at 1080×1350 into workspace/library/inbox/, with a copy of the HTML,
 * ready for `npm run import-library`. Usage: npx tsx scripts/screenshot-html.ts <file.html> [name]
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMeasurer } from '@vb/measure/node';

const [file, name] = process.argv.slice(2);
if (!file) {
  console.error('Usage: npx tsx scripts/screenshot-html.ts <file.html> [name]');
  process.exit(1);
}
const workspace = process.env.VB_WORKSPACE ?? fileURLToPath(new URL('../workspace', import.meta.url));
const inbox = join(workspace, 'library', 'inbox');
const stem = (name ?? basename(file, extname(file))).toLowerCase().replace(/[^a-z0-9]+/g, '-');
const measurer = await createMeasurer({ filesRoot: workspace });
try {
  const png = await measurer.screenshot(await readFile(resolve(file), 'utf8'));
  await mkdir(inbox, { recursive: true });
  await writeFile(join(inbox, `${stem}.png`), png);
  await copyFile(resolve(file), join(inbox, `${stem}.html`));
  console.log(`Saved library/inbox/${stem}.png and ${stem}.html`);
} finally {
  await measurer.close();
}
