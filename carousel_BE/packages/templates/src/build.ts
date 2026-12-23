import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runLayoutChecks } from '@vb/checks';
import type { Diff } from '@vb/converter';
import { renderPage, type RenderCtx } from '@vb/renderer';
import {
  FONT_PAIRS, fontProblem, PALETTES, paletteProblem, PIXEL_DIFF_MAX_PERCENT, templateSlides, walkNodes,
  type BrandKit, type Design, type ElementNode, type PageMeasurement, type TemplateInfo, type TemplateSlide,
} from '@vb/schema';
import { lintSlide } from './lint.ts';
import { loadTemplate, templateFolders, writeJson, type Template } from './load.ts';
import { templateToDesign } from './toDesign.ts';

export type CatalogEntry = Omit<TemplateInfo, 'slides' | 'index'> & {
  slug: string;
  /** The result of the last full check, and what was checked: unchanged files are not checked again. */
  check: { ok: boolean; hash: string; problems: string[] };
  preview: string;
  slides: (TemplateSlide & { kind: 'start' | 'middle' | 'end'; preview: string })[];
};
/** `broken` are folders whose info.json or HTML cannot be read at all. Paths are relative to the catalog's folder. */
export type Catalog = { note: string; templates: CatalogEntry[]; broken: { slug: string; problems: string[] }[] };

/** The browser and the pictures: @vb/measure's measurer and pixelDiff. */
export type Studio = {
  brand: BrandKit; diff: Diff;
  measurer: { measure(html: string, pageId: string): Promise<PageMeasurement>; screenshot(html: string): Promise<Buffer> };
};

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

function filled(design: Design, t: Template): Design {
  const out = structuredClone(design);
  templateSlides(t.info).forEach((slide, i) => {
    for (const node of walkNodes(out.pages[i]!.root)) {
      const slot = node.name ? slide.slots[node.name] : undefined;
      if (slot && 'runs' in node) (node as ElementNode).runs = [{ text: slot.max <= 3 ? '8'.repeat(slot.max) : filler(slot.max) }];
    }
  });
  return out;
}

/** One picture: a row per look, the template's own first. */
function sheet(studio: Studio, rows: Buffer[][]): Promise<Buffer> {
  const w = 1000 / rows[0]!.length;
  const cells = rows.map((r) => `<div style="display:flex;gap:10px">${r.map((b) => `<img style="width:${w}px;display:block" src="data:image/png;base64,${b.toString('base64')}">`).join('')}</div>`).join('');
  return studio.measurer.screenshot(`<!doctype html><body style="margin:0;padding:20px;height:1350px;box-sizing:border-box;justify-content:center;background:#8a8a8a;display:flex;flex-direction:column;gap:14px">${cells}</body>`);
}

/**
 * Every check of one template, and its previews. Problems keep it out of the index; notes (another font does not fit)
 * are only worth knowing, since no layout holds every font.
 */
export async function checkTemplate(root: string, t: Template, studio: Studio): Promise<{ problems: string[]; notes: string[] }> {
  const { brand, measurer, diff } = studio;
  const slides = templateSlides(t.info);
  const problems = slides.flatMap((s) => lintSlide(t.html[s.id]!, s));
  const { colors, fonts } = t.info.theme;
  const pale = paletteProblem(colors);
  if (pale) problems.push(`info.json: ${pale}`);
  for (const f of Object.values(fonts)) { const p = f && fontProblem(f); if (p) problems.push(`info.json: ${p}`); }
  if (problems.length) return { problems, notes: [] };

  const ctx: RenderCtx = { brand, icon: () => undefined, assetUrl: (id) => id, assets: {}, filesBaseUrl: 'http://vb.local/files', mode: 'export' };
  const args = { ctx, brand, screenshot: (html: string) => measurer.screenshot(html), diff, iconSearch: () => null, assetIds: new Set<string>() };
  const layout = async (design: Design, label: string) => (await Promise.all(design.pages.map(async (p, i) => {
    const m = await measurer.measure(renderPage(design, p.id, ctx), p.id);
    return runLayoutChecks(design, p.id, m, brand).map((c) => `${slides[i]!.html} (${label}): ${c.message}`);
  }))).flat();
  const shots = (d: Design) => Promise.all(d.pages.map((p) => measurer.screenshot(renderPage(d, p.id, ctx))));

  const { design, lost, roundTrip } = await templateToDesign(t, args);
  problems.push(...lost.map((l) => `${l.where}: ${l.what} (${l.reason})`));
  roundTrip.forEach((r, i) => { if (r.percent > PIXEL_DIFF_MAX_PERCENT) problems.push(`${slides[i]!.html}: the editable version differs from the HTML by ${r.percent.toFixed(2)}%`); });
  problems.push(...await layout(design, 'sample words'), ...await layout(filled(design, t), 'slots full'));

  const dir = join(root, t.slug, 'previews');
  await mkdir(dir, { recursive: true });
  const own = await shots(design);
  await Promise.all(own.map((png, i) => writeFile(join(dir, `${slides[i]!.id}.png`), png)));
  const notes: string[] = [];
  const looks = [own];
  for (const look of LOOKS) {
    const d = (await templateToDesign(t, { ...args, colors: look.colors, fonts: look.fonts })).design;
    notes.push(...await layout(d, look.name));
    looks.push(await shots(d));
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
  for (const t of loaded) {
    if (owner.get(t.info.id) !== t.slug) {
      catalog.broken.push({ slug: t.slug, problems: [`info.json: the same id as "${owner.get(t.info.id)}"; delete the "id" line and a new one is made`] });
      continue;
    }
    const { status: _s, index: _i, slides, ...content } = t.info;
    const old = before?.templates.find((x) => x.id === t.info.id);
    const contentHash = hash([CHECKS_VERSION, t.slug, content, slides, t.html]);
    const drawn = await access(join(root, t.slug, 'previews', 'all.png')).then(() => true, () => false);
    let check = old?.check;
    if (opts.full || !check || check.hash !== contentHash || (check.ok && !drawn)) {
      const r = await checkTemplate(root, t, studio).catch((e) => ({ problems: [message(e)], notes: [] }));
      check = { ok: r.problems.length === 0, hash: contentHash, problems: r.problems };
      if (r.notes.length) notes[t.slug] = r.notes;
    }
    const { id, status, name, ...rest } = { ...content, status: t.info.status };
    catalog.templates.push({
      id, slug: t.slug, name, status, check, ...rest, preview: `${t.slug}/previews/all.png`,
      slides: templateSlides(t.info).map((s) => ({
        ...s, kind: s === slides.start ? 'start' as const : s === slides.end ? 'end' as const : 'middle' as const,
        html: `${t.slug}/${s.html}`, preview: `${t.slug}/previews/${s.id}.png`,
      })),
    });
  }
  if (JSON.stringify(catalog) !== JSON.stringify(before)) await writeJson(file, catalog);
  return { catalog, notes };
}
