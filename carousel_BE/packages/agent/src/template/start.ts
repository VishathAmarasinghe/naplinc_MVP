import { copyPage } from '@vb/ops';
import type { RenderCtx } from '@vb/renderer';
import { DesignSchema, firstBrand, MAX_PAGES, paletteTokens, placeAt, signature, templateSlides, type Design, type Page, type SlideChoices, type TemplateSlidePlan } from '@vb/schema';
import { brandKit } from '@vb/store';
import { drawProgress, slidesFor, templatePages, type SlideWords, type Template, type TemplateAuthor } from '@vb/templates';
import { slideNow, slidesJson, type SavedSlide } from '../edit/carousel.ts';
import { SERVER_FILES_BASE } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import type { SlideSource, SourceText } from './slideWords.ts';
import { fillSlides, toldTexts, type SlideToFill } from './plan.ts';

/** A new carousel from a template: with its sample words, or with pasted ones, one paragraph per slide. No model is asked. */

export const PASTE_MAX = 12_000;
/** A first sentence up to this long is the title of its slide. */
const TITLE_MAX = 70;
const BULLET = /^\s*(?:[-*•–]|\d{1,2}[.)])\s+/;

/** Blank lines part the slides; without any, every line is one. */
export function paragraphsOf(text: string): string[] {
  const clean = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u2060\uFEFF]/g, '').trim();
  const parts = clean.split(/\n[ \t]*\n\s*/).map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts : clean.split('\n').map((p) => p.trim()).filter(Boolean);
}

/** One paragraph as the words of a slide. Its first line is the title, or its first sentence; lines with a sign are points. */
export function wordsOfParagraph(paragraph: string, step: SlideWords['step']): SlideSource {
  const texts = new Map<string, SourceText>();
  const piece = (text: string) => { const id = `t${texts.size + 1}`; texts.set(id, { id, name: '', role: undefined, text, runs: [{ text }], lines: [], locked: false }); return { ids: [id], text }; };
  const lines = paragraph.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const words: SlideWords = { labels: [], units: [], ...(step ? { step } : {}) };
  const first = lines[0]!;
  let rest = lines;
  if (!BULLET.test(first)) {
    const sentence = /^(.+?[.!?:])\s+(\S.*)$/.exec(first);
    if (first.length <= TITLE_MAX || (lines.length > 1 && !sentence)) { words.head = piece(first); rest = lines.slice(1); }
    else if (sentence && sentence[1]!.length <= TITLE_MAX) { words.head = piece(sentence[1]!); rest = [sentence[2]!, ...lines.slice(1)]; }
  }
  words.units = rest.map((l) => ({ text: piece(l.replace(BULLET, '')) }));
  return { words, texts, picture: null, kept: [], dropped: 0 };
}

export type Started = { design: Design; slides: TemplateSlidePlan[]; author: TemplateAuthor; /** `slides.json` of the new carousel. */ saved: string };

export async function startDesign(rt: Runtime, template: Template, opts: { text?: string; choices?: SlideChoices } = {}): Promise<Started> {
  const author = signature(await brandKit(rt.store, firstBrand(rt.brand)).read());
  const ctx: RenderCtx = { brand: rt.brand, icon: (name) => rt.icons.get(name), assetUrl: (id) => id, assets: {}, filesBaseUrl: SERVER_FILES_BASE, mode: 'export' };
  const empty = (id: string): Page => ({ id, background: [{ type: 'solid', color: '$bg' }], root: { id: `${id}n0`, tag: 'div', name: 'Page', children: [] } });
  const shell = (pages: Page[]): Design => ({
    schemaVersion: 1, version: 1, format: { kind: 'carousel', w: 1080, h: 1350 }, theme: template.slug, tokens: paletteTokens(template.info.theme.colors), fonts: template.info.theme.fonts,
    pages, claims: [], motion: null, nextId: 1, lockedTokens: [],
  });
  const paragraphs = opts.text === undefined ? null : paragraphsOf(opts.text);
  const ids = Array.from({ length: paragraphs ? paragraphs.length : templateSlides(template.info).length }, (_, i) => `p${i + 1}`);
  const steps = new Set<string>();
  let pages: Page[];
  let slides: TemplateSlidePlan[] = [];
  if (!paragraphs) {
    const all = templateSlides(template.info);
    pages = (await templatePages(template, all.map((s) => ({ slideId: s.id })), { author }, { ctx, brand: rt.brand })).map((page, i) => { drawProgress(page, i, all.length); return page; });
  } else {
    if (!paragraphs.length || paragraphs.length > MAX_PAGES) throw new Error(`${paragraphs.length} paragraphs do not make a carousel`);
    const inner = Math.max(0, ids.length - 2);
    const fill = ids.map((pageId, i): SlideToFill => {
      const place = placeAt(i, ids.length);
      const choice = opts.choices?.[pageId];
      const layout = slidesFor(template, place).find((s) => s.id === choice?.layout && s.needs !== 'data')?.id;
      return { pageId, place, source: wordsOfParagraph(paragraphs[i]!, place === 'middle' && inner > 1 ? { n: i, of: inner, said: [] } : undefined), ...(choice ? { choice: { ...(layout ? { layout } : {}), out: new Set(choice.out ?? []) } } : {}) };
    });
    const filled = await fillSlides(rt, { ctx, template, author, slides: fill, order: ids, design: shell(ids.map(empty)), always: true });
    pages = filled.map((f) => { if (!f.made) throw new Error(f.why); return f.made.page; });
    slides = filled.map((f, i): TemplateSlidePlan => (f.made ? {
      pageId: f.pageId, layout: f.made.layout, layouts: slidesFor(template, fill[i]!.place).filter((s) => s.needs !== 'data').map((s) => ({ id: s.id, use: s.use })), texts: toldTexts(fill[i]!, f), problems: f.problems, notes: [],
    } : { pageId: f.pageId, layout: null, why: f.why, layouts: [], texts: [], problems: [], notes: [] }));
  }
  // Ids like those of every other carousel: counted, and the counter knows the next one.
  let next = 1;
  const design = DesignSchema.parse({ ...shell(pages.map((p, i) => ({ ...copyPage(p, `p${i + 1}`, (kind) => `${kind}${next++}`).page }))), nextId: Math.max(next, pages.length + 1) }) as Design;
  // Slides with a number are steps: the numbers follow when they are moved.
  design.pages.forEach((p, i) => { if (placeAt(i, design.pages.length) === 'middle' && JSON.stringify(p.root).includes('"name":"Number"')) steps.add(p.id); });
  const saved = Object.fromEntries(design.pages.map((p, i): [string, SavedSlide] => {
    const slide = slideNow(design, i, undefined, null);
    return [p.id, { slide: steps.has(p.id) ? { ...slide, job: 'step' } : slide, plan: null }];
  }));
  return { design, slides, author, saved: slidesJson(saved) };
}

/** The new carousel in the list, with whose it is and which template it was made from. */
export async function startProject(rt: Runtime, template: Template, name: string, opts: { text?: string; choices?: SlideChoices }) {
  const { design, author, saved } = await startDesign(rt, template, opts);
  const meta = await rt.store.createProject({ name, design });
  await rt.store.writeProjectFile(meta.id, 'source/look.json', JSON.stringify({ template: template.slug, ...(author.name ? author : {}) }, null, 2));
  await rt.store.writeProjectFile(meta.id, 'source/slides.json', saved);
  return meta;
}
