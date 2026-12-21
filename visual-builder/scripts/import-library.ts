/**
 * Describe each screenshot in workspace/library/inbox/ with the vision model and save it as a library item for review.
 * Usage: npx tsx scripts/import-library.ts
 * A person then checks item.json, sets `rights` and `status: "ready"`; items without rights never load.
 */
import { copyFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { ModelClient, PromptLoader } from '@vb/agent';
import { CANVAS, LibraryDescribeLlmSchema, type LibraryItem } from '@vb/schema';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'design';

async function nextId(libraryDir: string, category: string): Promise<string> {
  const names = await readdir(libraryDir).catch(() => [] as string[]);
  let n = 1;
  while (names.includes(`${category}-${String(n).padStart(2, '0')}`)) n++;
  return `${category}-${String(n).padStart(2, '0')}`;
}

export async function importInbox(args: { libraryDir: string; models: ModelClient; prompts: PromptLoader; runId?: string }): Promise<string[]> {
  const inbox = join(args.libraryDir, 'inbox');
  const done = join(inbox, 'done');
  const files = (await readdir(inbox).catch(() => [] as string[])).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
  const prompt = args.prompts.load('library_import');
  const ids: string[] = [];
  for (const file of files) {
    const stem = basename(file, extname(file));
    const original = await readFile(join(inbox, file));
    const png = await sharp(original).resize({ width: CANVAS.w }).png().toBuffer();
    const { data } = await args.models.structured(
      { runId: args.runId ?? 'library-import', projectId: 'library', node: 'library_import', promptVersion: prompt.version },
      { schema: LibraryDescribeLlmSchema, schemaName: 'library_describe', system: prompt.text, user: `Describe the design "${stem}".`, images: [{ png, detail: 'high', caption: stem }] },
    );
    const category = slug(data.category);
    const id = await nextId(args.libraryDir, category);
    const dir = join(args.libraryDir, id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'preview.png'), png);
    const htmlName = `${stem}.html`;
    const hasHtml = (await readdir(inbox)).includes(htmlName);
    if (hasHtml) await copyFile(join(inbox, htmlName), join(dir, 'design.html'));
    const item: LibraryItem = {
      id, kind: 'reference', category, version: 1, format: `${CANVAS.w}x${CANVAS.h}`, preview: 'preview.png', ...(hasHtml ? { html: 'design.html' } : {}),
      tags: { goodFor: data.goodFor.map((t) => t.toLowerCase()), style: data.style.map((t) => t.toLowerCase()) },
      ideas: data.ideas, archetype: data.archetype, whyItWorks: data.whyItWorks, layout: data.layout, rights: null, origin: `inbox: ${file}`, status: 'review',
    };
    await writeFile(join(dir, 'item.json'), JSON.stringify(item, null, 2) + '\n');
    await mkdir(done, { recursive: true });
    await rename(join(inbox, file), join(done, file));
    if (hasHtml) await rename(join(inbox, htmlName), join(done, htmlName));
    ids.push(id);
  }
  return ids;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createModelClient, createPromptLoader, DEFAULT_PROMPTS_DIR, fileTraceSink, startLangfuse, stopLangfuse } = await import('@vb/agent');
  const { FileStore } = await import('@vb/store');
  const { ModelsConfigSchema } = await import('@vb/schema');
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  startLangfuse();
  const workspace = process.env.VB_WORKSPACE ?? fileURLToPath(new URL('../workspace', import.meta.url));
  const store = new FileStore(workspace);
  const config = ModelsConfigSchema.parse(JSON.parse((await store.readWorkspaceFile('models.json'))!.toString('utf8')));
  const models = createModelClient({ config, trace: fileTraceSink(store), apiKey: process.env.OPENAI_API_KEY });
  const ids = await importInbox({ libraryDir: join(workspace, 'library'), models, prompts: createPromptLoader(DEFAULT_PROMPTS_DIR) }).finally(stopLangfuse);
  console.log(ids.length ? `Imported ${ids.join(', ')}. Check each item.json, then set "rights" and "status": "ready".` : 'Nothing in library/inbox/.');
}
