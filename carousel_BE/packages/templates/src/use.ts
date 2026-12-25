import { attr, draftToDesign, isElement, parseHtml, type P5Element, type P5Parent } from '@vb/converter';
import type { RenderCtx } from '@vb/renderer';
import { groundOf, MAX_PAGES, paletteTokens, placeAt, templateSlides, walkNodes, type BrandKit, type ElementNode, type GalleryTemplate, type LogoAsset, type Page, type SlidePlace, type TemplateLook, type TemplateSlide } from '@vb/schema';
import { fillSlide } from './fill.ts';
import type { Template } from './load.ts';
import type { TemplateAuthor } from './toDesign.ts';

/** A template's slides and its look as parts of a carousel, for everything that uses a template without a model. */

export const placeOf = (t: Template, slideId: string): SlidePlace => (slideId === t.info.slides.start.id ? 'start' : slideId === t.info.slides.end.id ? 'end' : 'middle');
/** The layouts for a slide at this place, in the template's order. */
export const slidesFor = (t: Template, place: SlidePlace): TemplateSlide[] => (place === 'middle' ? t.info.slides.middle : [t.info.slides[place]]);

/** The template's own words, by the name of their place. */
export function samplesOf(t: Template, slideId: string): Record<string, string> {
  const out: Record<string, string> = {};
  const text = (p: P5Parent): string => p.childNodes.map((n) => ('value' in n ? String(n.value) : isElement(n) ? text(n) : '')).join('');
  const visit = (p: P5Parent) => { for (const n of p.childNodes) if (isElement(n)) { const name = attr(n as P5Element, 'data-name'); if (name) out[name] = text(n).replace(/\s+/g, ' ').trim(); visit(n); } };
  visit(parseHtml(t.html[slideId]!));
  const { slots } = templateSlides(t.info).find((s) => s.id === slideId)!;
  return Object.fromEntries(Object.entries(out).filter(([name]) => name in slots));
}

// The picture of a page is compared with its HTML when a template is built (npm run templates); here it is known to be the same.
const BLANK = Buffer.alloc(0);
const SAME = { screenshot: async () => BLANK, diff: () => ({ diffPixels: 0, percent: 0 }), iconSearch: () => null };
export type Drawing = { ctx: RenderCtx; brand: BrandKit };
/** One slide to make. Without `slots` it keeps the template's sample words. */
export type SlideToMake = { slideId: string; slots?: { slot: string; text: string }[] };

/** Slides of the template as pages of a design, with these words and this author. Their ids count from 1: rename them before use. */
export async function templatePages(t: Template, slides: SlideToMake[], who: { author: TemplateAuthor; logo?: LogoAsset | null }, { ctx, brand }: Drawing): Promise<Page[]> {
  if (!slides.length) return [];
  // A design holds only so many pages.
  if (slides.length > MAX_PAGES) return [...await templatePages(t, slides.slice(0, MAX_PAGES), who, { ctx, brand }), ...await templatePages(t, slides.slice(MAX_PAGES), who, { ctx, brand })];
  const html = slides.map(({ slideId, slots }) => {
    // The sample words go through the same door, so that the author's name takes the place of the template's.
    const samples = slots ?? Object.entries(samplesOf(t, slideId)).map(([slot, text]) => ({ slot, text }));
    return fillSlide(t, slideId, { slots: samples, ...who }, { mark: true }).html;
  });
  const { design } = await draftToDesign({
    conceptId: t.slug, approach: 'free', theme: t.slug, tokens: paletteTokens(t.info.theme.colors), usedFactIds: [], round: 0,
    pages: html.map((h, i) => ({ id: `p${i + 1}`, background: [{ type: 'solid', color: '$bg' }], html: h })),
  }, { ctx, brand, ...SAME, format: 'carousel', theme: t.slug, sources: [], facts: [], footer: false, fonts: t.info.theme.fonts, assetIds: new Set(who.logo ? [who.logo.asset] : []) });
  return design.pages;
}

/** Puts the squares or dots that show how far one is in the carousel right: the template draws them for its own number of slides. */
export function drawProgress(page: Page, index: number, total: number): void {
  const svg = [...walkNodes(page.root)].find((n) => n.name === 'Progress') as ElementNode | undefined;
  const parts = (svg?.children ?? []) as ElementNode[];
  const box = parts.find((c) => c.tag === 'rect');
  const dot = parts.find((c) => c.tag === 'circle');
  if (!svg || !box) return;
  const ids = parts.map((c) => c.id);
  const made: ElementNode[] = [];
  let x = Number(box.attrs?.x ?? 0);
  if (!dot) {
    const step = Number(parts[1]?.attrs?.x ?? 0) - Number(parts[0]?.attrs?.x ?? 0);
    const full = parts.find((c) => c.attrs?.fill !== 'none')!.attrs!.fill!;
    x = Number(parts[0]!.attrs?.x ?? 0);
    for (let i = 0; i < total; i++, x += step) made.push({ ...box, id: '', attrs: { ...box.attrs, x: String(x), fill: i <= index ? full : 'none' } });
  } else {
    const [r, w, gap] = [Number(dot.attrs?.r ?? 0), Number(box.attrs?.width ?? 0), 18];
    x = 0;
    for (let i = 0; i < total; i++) {
      made.push(i === index ? { ...box, id: '', attrs: { ...box.attrs, x: String(x) } } : { ...dot, id: '', attrs: { ...dot.attrs, cx: String(x + r) } });
      x += (i === index ? w : 2 * r) + gap;
    }
  }
  made.forEach((c, i) => { c.id = ids[i] ?? `${svg.id}x${i}`; });
  svg.children = made;
  const height = svg.attrs?.viewBox?.split(/\s+/)[3] ?? svg.attrs?.height ?? '0';
  svg.attrs = { ...svg.attrs, viewBox: `0 0 ${Math.round(x)} ${height}`, width: String(Math.round(x)) };
}

/** What the gallery shows of a template, and everything needed to put its look on a carousel. */
export async function galleryTemplate(t: Template, version: string, drawing: Drawing): Promise<GalleryTemplate> {
  const all = templateSlides(t.info);
  const { colors, fonts: { heading, body, secondary, accent } } = t.info.theme;
  const pages = await templatePages(t, all.map((s) => ({ slideId: s.id })), { author: { name: '', handle: '' } }, drawing);
  const grounds: TemplateLook['grounds'] = { start: [], middle: [], end: [] };
  pages.forEach((p, i) => grounds[placeAt(i, pages.length)].push(groundOf(p)));
  return {
    slug: t.slug, name: t.info.name, styleTags: t.info.metadata.styleTags, useCaseTags: t.info.metadata.useCaseTags, colorFamily: t.info.metadata.colorFamily, about: t.info.embed.fits,
    look: { slug: t.slug, name: t.info.name, colors, fonts: { heading, body, secondary: secondary ?? heading, accent: accent ?? heading }, grounds },
    slides: all.map((s) => ({ id: s.id, place: placeOf(t, s.id), use: s.use, ...(s.needs ? { needs: s.needs } : {}), picture: `/api/templates/${t.slug}/slides/${s.id}/picture?v=${version}` })),
  };
}
