import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { lintSlide } from './lint.ts';
import { loadTemplate, templateFolders } from './load.ts';
import { templateDraft } from './toDesign.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../templates');
const all = await Promise.all((await templateFolders(root)).map((slug) => loadTemplate(root, slug)));

test('there are at least 60 templates, no two with the same id or name', () => {
  expect(all.length).toBeGreaterThanOrEqual(60);
  expect(new Set(all.map((t) => t.info.id)).size).toBe(all.length);
  expect(new Set(all.map((t) => t.info.name)).size).toBe(all.length);
});

test('the catalog lists every template and all of them passed the check', () => {
  const catalog = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8')) as { templates: { slug: string; check: { ok: boolean } }[]; broken: unknown[] };
  expect(catalog.broken).toEqual([]);
  expect(catalog.templates.map((t) => t.slug).sort()).toEqual(all.map((t) => t.slug).sort());
  expect(catalog.templates.filter((t) => !t.check.ok).map((t) => t.slug)).toEqual([]);
});

test('a chart in a template needs its mark, and only colours of the theme', () => {
  const t = all.find((x) => x.slug === 'ranked-bars-report')!;
  const layout = t.info.layouts[0]!;
  const { live: _live, ...unmarked } = layout;
  expect(lintSlide(t.html[layout.id]!, unmarked).join()).toContain('needs "live": true');
  expect(lintSlide('<p>x</p>', { ...layout, slots: {} }).join()).toContain('no chart block');
  expect(lintSlide(t.html[layout.id]!.replace('"$accent2"', '"#112233"'), layout).join()).toContain('#112233');
  expect(lintSlide(t.html[layout.id]!.replace('"$accent2"', '"$pink"'), layout).join()).toContain('$pink is not a theme colour');
});

// A user's post must never carry Naplinc's name, whichever template it starts from.
test.each(all.map((t) => [t.slug, t] as const))('%s: follows the theme, and the author of a post replaces ours', (_slug, t) => {
  for (const layout of t.info.layouts) {
    expect(lintSlide(t.html[layout.id]!, layout)).toEqual([]);
    const html = templateDraft(t, { layout: layout.id, author: { name: 'Ana & Co', handle: '@ana' } }).pages[0]!.html!;
    expect(html).toContain('Ana &amp; Co');
    expect(html).toContain('@ana');
    expect(html.match(/[^>]*naplinc[^<]*/gi) ?? []).toEqual([]);
  }
});
