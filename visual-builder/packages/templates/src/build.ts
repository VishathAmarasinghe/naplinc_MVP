import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runLayoutChecks } from '@vb/checks';
import type { Diff } from '@vb/converter';
import { renderPage, type RenderCtx } from '@vb/renderer';
import {
  FONT_PAIRS, fontProblem, PALETTES, paletteProblem, PIXEL_DIFF_MAX_PERCENT, walkNodes,
  type BrandKit, type Design, type ElementNode, type PageMeasurement, type TemplateInfo, type TemplateSlide,
} from '@vb/schema';
import { lintSlide } from './lint.ts';
import { loadTemplate, templateFolders, writeJson, type Template } from './load.ts';
import { templateToDesign } from './toDesign.ts';

export type CatalogEntry = Omit<TemplateInfo, 'layouts' | 'index'> & {
  slug: string;
  /** The result of the last full check, and what was checked: unchanged files are not checked again. */
  check: { ok: boolean; hash: string; problems: string[] };
  preview: string;
  layouts: (TemplateSlide & { preview: string })[];
};
/** `broken` are folders whose info.json or HTML cannot be read at all. Paths are relative to the catalog's folder. */
export type Catalog = { note: string; templates: CatalogEntry[]; broken: { slug: string; problems: string[] }[] };

/** The browser and the pictures: @vb/measure's measurer and pixelDiff. */
export type Studio = {
  brand: BrandKit; diff: Diff;
  icons: { get(name: string): string | undefined; search(meaning: string): `tabler:${string}` | null };
  measurer: { measure(html: string, pageId: string): Promise<PageMeasurement>; screenshot(html: string): Promise<Buffer> };
};

/** An exact icon name means that icon; anything else is searched by meaning. */
export const studioIcons = (index: { get(name: string): string | undefined; has(name: string): boolean; search(q: string, limit?: number): { name: `tabler:${string}` }[] }): Studio['icons'] => ({
  get: (n) => index.get(n), search: (q) => (index.has(q) ? `tabler:${q}` : index.search(q, 1)[0]?.name ?? null),
});

const NOTE = 'Built from each info.json. Do not edit by hand: change info.json instead.';
/** Raise when the checks change, so that every template is checked again. */
const CHECKS_VERSION = 1;

const palette = (slug: string) => PALETTES.find((p) => p.slug === slug)!.colors;
const pair = (slug: string) => { const { heading, body } = FONT_PAIRS.find((p) => p.slug === slug)!; return { heading, body, secondary: body, accent: heading }; };
/** Looks far from most templates' own: dark, strong and pale colours; condensed, wide and plain fonts. */
const LOOKS = [
  { name: 'dark-2, Anton + Roboto', colors: palette('dark-2'), fonts: pair('anton-roboto') },
  { name: 'vibrant-1, Unbounded + Pontano Sans', colors: palette('vibrant-1'), fonts: pair('unbounded-pontano') },
  { name: 'pastel-1, Playfair Display + Chivo', colors: palette('pastel-1'), fonts: pair('playfair-chivo') },
];

export const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

/** Ordinary words up to exactly `max` characters: what a slot must hold. */
function filler(max: number): string {
  const words = 'Make time each week for the work that matters most and share what you learn with others along the way'.split(' ');
  let s = '';
  for (let i = 0; s.length < max; i++) s += (s ? ' ' : '') + words[i % words.length];
  return s.slice(0, max).replace(/\s$/, 'e');
}

/** Every slot at its limit. */
function filled(design: Design, layout: TemplateSlide): Design {
  const out = structuredClone(design);
  for (const node of walkNodes(out.pages[0]!.root)) {
    const slot = node.name ? layout.slots[node.name] : undefined;
    if (slot && 'runs' in node) (node as ElementNode).runs = [{ text: slot.max <= 4 ? '8'.repeat(slot.max) : filler(slot.max) }];
  }
  return out;
}

/** One picture: the template's own look and the others, side by side; a row per layout. */
function sheet(studio: Studio, looks: Buffer[][]): Promise<Buffer> {
  const rows = looks[0]!.map((_, i) => looks.map((l) => l[i]!));
  const w = Math.min(250, 400 / rows.length);
  const cells = rows.map((r) => `<div style="display:flex;gap:10px">${r.map((b) => `<img style="width:${w}px;display:block" src="data:image/png;base64,${b.toString('base64')}">`).join('')}</div>`).join('');
  return studio.measurer.screenshot(`<!doctype html><body style="margin:0;padding:20px;height:1350px;box-sizing:border-box;align-items:center;justify-content:center;background:#8a8a8a;display:flex;flex-direction:column;gap:14px">${cells}</body>`);
}

/**
 * Every check of one template, and its previews. Problems keep it out of the index; notes (another font does not fit)
 * are only worth knowing, since no layout holds every font.
 */
export async function checkTemplate(root: string, t: Template, studio: Studio): Promise<{ problems: string[]; notes: string[] }> {
  const { brand, measurer, diff, icons } = studio;
  const { layouts } = t.info;
  const problems = layouts.flatMap((s) => lintSlide(t.html[s.id]!, s));
  const { colors, fonts } = t.info.theme;
  const pale = paletteProblem(colors);
  if (pale) problems.push(`info.json: ${pale}`);
  for (const f of Object.values(fonts)) { const p = f && fontProblem(f); if (p) problems.push(`info.json: ${p}`); }
  if (problems.length) return { problems, notes: [] };

  const ctx: RenderCtx = { brand, icon: (name) => icons.get(name), assetUrl: (id) => id, assets: {}, filesBaseUrl: 'http://vb.local/files', mode: 'export' };
  const args = { ctx, brand, screenshot: (html: string) => measurer.screenshot(html), diff, iconSearch: icons.search, assetIds: new Set<string>() };
  const shot = (d: Design) => measurer.screenshot(renderPage(d, 'p1', ctx));
  const layoutOf = async (design: Design, file: string, label: string) =>
    runLayoutChecks(design, 'p1', await measurer.measure(renderPage(design, 'p1', ctx), 'p1'), brand).map((c) => `${file} (${label}): ${c.message}`);

  const dir = join(root, t.slug, 'previews');
  await mkdir(dir, { recursive: true });
  const notes: string[] = [];
  const looks: Buffer[][] = [[], ...LOOKS.map(() => [])];
  for (const l of layouts) {
    const { design, lost, roundTrip } = await templateToDesign(t, { ...args, layout: l.id });
    // A block that cannot be drawn stands on the page as a red box.
    for (const m of renderPage(design, 'p1', ctx).matchAll(/data-vb-block-error[^>]*>([^<]*)/g)) problems.push(`${l.html}: ${m[1]}`);
    problems.push(...lost.map((x) => `${l.html}, ${x.where}: ${x.what} (${x.reason})`));
    for (const r of roundTrip) if (r.percent > PIXEL_DIFF_MAX_PERCENT) problems.push(`${l.html}: the editable version differs from the HTML by ${r.percent.toFixed(2)}%`);
    problems.push(...await layoutOf(design, l.html, 'sample words'), ...await layoutOf(filled(design, l), l.html, 'slots full'));
    const own = await shot(design);
    await writeFile(join(dir, `${l.id}.png`), own);
    looks[0]!.push(own);
    for (const [i, look] of LOOKS.entries()) {
      const d = (await templateToDesign(t, { ...args, layout: l.id, colors: look.colors, fonts: look.fonts })).design;
      notes.push(...await layoutOf(d, l.html, look.name));
      looks[i + 1]!.push(await shot(d));
    }
  }
  await writeFile(join(dir, 'all.png'), await sheet(studio, looks));
  return { problems, notes };
}

export async function readCatalog(file: string): Promise<Catalog | null> {
  const text = await readFile(file, 'utf8').catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return null; throw e; });
  if (text === null) return null;
  try {
    const c = JSON.parse(text) as Catalog;
    return Array.isArray(c.templates) ? { ...c, broken: c.broken ?? [] } : null;
  } catch { return null; }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Check the templates beside the catalog and write the catalog. One template's problems never touch another's entry.
 * `full` checks unchanged templates too.
 */
export async function buildCatalog(file: string, studio: Studio, opts: { full?: boolean } = {}): Promise<{ catalog: Catalog; notes: Record<string, string[]> }> {
  const root = dirname(file);
  const before = await readCatalog(file);
  const catalog: Catalog = { note: NOTE, templates: [], broken: [] };
  const notes: Record<string, string[]> = {};
  const loaded: Template[] = [];
  for (const slug of await templateFolders(root)) {
    try { loaded.push(await loadTemplate(root, slug)); } catch (e) { catalog.broken.push({ slug, problems: [message(e)] }); }
  }
  // A copied folder brings its id along: the template that had the id first keeps it.
  const owner = new Map<string, string>();
  for (const t of loaded) {
    const known = before?.templates.find((x) => x.id === t.info.id)?.slug;
    if (!owner.has(t.info.id) || known === t.slug) owner.set(t.info.id, t.slug);
  }
  type Entry = { t: Template; hash: string; check?: CatalogEntry['check'] };
  const entries: Entry[] = [];
  for (const t of loaded) {
    if (owner.get(t.info.id) !== t.slug) {
      catalog.broken.push({ slug: t.slug, problems: [`info.json: the same id as "${owner.get(t.info.id)}"; delete the "id" line and a new one is made`] });
      continue;
    }
    const { status: _s, index: _i, ...content } = t.info;
    const contentHash = hash([CHECKS_VERSION, t.slug, content, t.html]);
    const old = before?.templates.find((x) => x.id === t.info.id)?.check;
    const drawn = await access(join(root, t.slug, 'previews', 'all.png')).then(() => true, () => false);
    entries.push({ t, hash: contentHash, ...(!opts.full && old?.hash === contentHash && (drawn || !old.ok) ? { check: old } : {}) });
  }
  // Three at a time: one check draws up to a dozen pages.
  const queue = entries.filter((e) => !e.check);
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      const r = await checkTemplate(root, e.t, studio).catch((x) => ({ problems: [message(x)], notes: [] as string[] }));
      e.check = { ok: r.problems.length === 0, hash: e.hash, problems: r.problems };
      if (r.notes.length) notes[e.t.slug] = r.notes;
    }
  }));
  for (const { t, check } of entries) {
    const { id, status, name, index: _i, layouts, ...rest } = t.info;
    catalog.templates.push({
      id, slug: t.slug, name, status, check: check!, ...rest, preview: `${t.slug}/previews/all.png`,
      layouts: layouts.map((l) => ({ ...l, html: `${t.slug}/${l.html}`, preview: `${t.slug}/previews/${l.id}.png` })),
    });
  }
  if (JSON.stringify(catalog) !== JSON.stringify(before)) await writeJson(file, catalog);
  return { catalog, notes };
}
