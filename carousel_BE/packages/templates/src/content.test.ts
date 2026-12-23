import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { templateSlides } from '@vb/schema';
import { expect, test } from 'vitest';
import { loadTemplate, templateFolders } from './load.ts';
import { templateDraft } from './toDesign.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../templates');
const all = await Promise.all((await templateFolders(root)).map((slug) => loadTemplate(root, slug)));

// A user's carousel must never carry Naplinc's name, whichever template it starts from.
test.each(all.map((t) => [t.slug, t] as const))('%s: the author of a carousel replaces ours everywhere they are named', (_slug, t) => {
  const pages = templateDraft(t, { author: { name: 'Ana & Co', handle: '@ana' } }).pages;
  const html = pages.map((p) => p.html).join('');
  expect(html).toMatch(/Ana &amp; Co|@ana/);
  const author = templateSlides(t.info).flatMap((s) => Object.entries(s.slots).filter(([, v]) => v.author).map(([name]) => `${s.id} ${name}`));
  expect(author.length).toBeGreaterThan(0);
  expect(html.match(/[^>]*naplinc[^<]*/gi) ?? []).toEqual([]);
});
