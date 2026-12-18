import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LibraryItemSchema, type LibraryItem } from '@vb/schema';

/** Every ready item in `dir/<id>/item.json`. Invalid items, items without rights and items still in review are skipped (logged). */
export async function loadLibrary(dir: string): Promise<LibraryItem[]> {
  let names: string[];
  try { names = (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && d.name !== 'inbox').map((d) => d.name).sort(); } catch { return []; }
  const out: LibraryItem[] = [];
  for (const name of names) {
    let raw: unknown;
    try { raw = JSON.parse(await readFile(join(dir, name, 'item.json'), 'utf8')); } catch { continue; }
    const r = LibraryItemSchema.safeParse(raw);
    if (!r.success) {
      console.warn(`library: skipping ${name}: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
      continue;
    }
    if (r.data.rights === null || r.data.status !== 'ready') continue;
    out.push(r.data);
  }
  return out;
}
