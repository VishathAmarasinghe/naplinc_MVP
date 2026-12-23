import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TemplateInfoSchema, templateSlides, type TemplateInfo } from '@vb/schema';

/** A template with the HTML of its slides, by slide id. `slug` is its folder's name, for people; `info.id` is its identity. */
export type Template = { slug: string; info: TemplateInfo; html: Record<string, string> };

export async function writeJson(file: string, value: unknown): Promise<void> {
  const tmp = `${file}.tmp-${process.pid}`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmp, file);
}

/**
 * Change info.json on disk. Writes only when something changes. Read and written in one go, without giving way in
 * between: someone may be saving a new status in it at that moment, and that must not be lost.
 */
export async function editInfo(root: string, slug: string, edit: (info: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
  const file = join(root, slug, 'info.json');
  const before = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const after = edit(before);
  if (JSON.stringify(after) === JSON.stringify(before)) return;
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(after, null, 2)}\n`);
  renameSync(tmp, file);
}

export async function loadTemplate(root: string, slug: string): Promise<Template> {
  const dir = join(root, slug);
  const read = async () => JSON.parse(await readFile(join(dir, 'info.json'), 'utf8')) as Record<string, unknown>;
  let raw = await read();
  if (raw.id === undefined || raw.id === '') {
    await editInfo(root, slug, ({ id: _none, ...rest }) => ({ id: randomUUID(), ...rest }));
    raw = await read();
  }
  const parsed = TemplateInfoSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw new Error(`info.json: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  const info = parsed.data;
  const slides = templateSlides(info);
  if (new Set(slides.map((s) => s.id)).size !== slides.length) throw new Error('info.json: two slides have the same id');
  const html = Object.fromEntries(await Promise.all(slides.map(async (s) => [s.id, await readFile(join(dir, s.html), 'utf8')] as const)));
  return { slug, info, html };
}

/** Folders that hold templates, by name. */
export async function templateFolders(root: string): Promise<string[]> {
  return (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort();
}
