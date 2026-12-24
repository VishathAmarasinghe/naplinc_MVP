import { attr, isElement, parseHtml, parseStyle, serializeHtml, type P5Element, type P5Node, type P5Parent } from '@vb/converter';
import { filledPageName, SHEET_LIMITS, SHEET_SIZES, templateSlides, type FontChoice, type LogoAsset, type PaletteColors, type SheetSize, type TemplateSlide } from '@vb/schema';
import type { Template } from './load.ts';
import type { TemplateAuthor } from './toDesign.ts';

/** A template's slide with somebody's words in it, and the numbers of its style. Code only: a slide is filled the same way every time. */

const elements = (p: P5Parent): P5Element[] => p.childNodes.flatMap((n) => (isElement(n) ? [n, ...elements(n)] : []));
const named = (root: P5Parent, name: string) => elements(root).find((e) => attr(e, 'data-name') === name);
const setAttr = (el: P5Element, name: string, value: string) => { const a = el.attrs.find((x) => x.name === name); if (a) a.value = value; else el.attrs.push({ name, value }); };
const px = (el: P5Element, prop: string): number | null => { const m = /^(\d+(?:\.\d+)?)px/.exec(new Map(parseStyle(attr(el, 'style') ?? '')).get(prop) ?? ''); return m ? Number(m[1]) : null; };
const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const slideOf = (t: Template, slideId: string): TemplateSlide | undefined => templateSlides(t.info).find((s) => s.id === slideId);

/** The logo beside the name: large enough to be recognised, never larger than the row it stands in. */
const LOGO = { height: 48, maxWidth: 200 } as const;
export function logoHtml(logo: LogoAsset, height: number = LOGO.height): string {
  const h = Math.round(Math.min(height, (LOGO.maxWidth * logo.height) / logo.width));
  return `<div data-name="Logo" data-image="${escapeHtml(logo.asset)}" style="width:${Math.round((h * logo.width) / logo.height)}px;height:${h}px"></div>`;
}

export type FillWords = { slots: { slot: string; text: string }[]; author: TemplateAuthor; logo?: LogoAsset | null };

/**
 * The slide with these words. Nothing is ever cut or made smaller to fit: a text over its slot's limit is a problem, with
 * both lengths. A slot without words leaves the slide, with the row it stood in when nothing else is left there. `mark`:
 * the page says which template it is from, so that it keeps the template's own sizes.
 */
export function fillSlide(t: Template, slideId: string, words: FillWords, opts: { mark: boolean }): { html: string; problems: string[]; left: string[] } {
  const slide = slideOf(t, slideId);
  if (!slide) return { html: '', left: [], problems: [`${t.slug} has no slide "${slideId}"; it has ${templateSlides(t.info).map((s) => s.id).join(', ')}`] };
  const problems: string[] = [];
  const given = new Map<string, string>();
  for (const { slot, text } of words.slots) {
    const place = slide.slots[slot.trim()];
    if (!place) { problems.push(`there is no place "${slot}"; the places are ${Object.keys(slide.slots).filter((n) => !slide.slots[n]!.author).join(', ')}`); continue; }
    if (place.author || !flat(text)) continue;
    if (given.has(slot.trim())) problems.push(`"${slot}" is filled twice`);
    given.set(slot.trim(), flat(text));
    if (flat(text).length > place.max) problems.push(`"${slot}" holds ${place.max} characters, "${flat(text)}" has ${flat(text).length}`);
  }
  for (const [name, { author }] of Object.entries(slide.slots)) if (author && words.author[author]) given.set(name, words.author[author]);

  const page = parseHtml(t.html[slideId]!);
  const root = page.childNodes.find(isElement)!;
  const parts = new Map(Object.keys(slide.slots).flatMap((n) => { const el = named(root, n); return el ? [[n, el] as const] : []; }));
  // A page has one title. In a template the title of a middle slide is a "title"; for the carousel it is the headline.
  if (!elements(root).some((e) => attr(e, 'data-role') === 'headline')) {
    const heads = [...parts.values()].filter((e) => attr(e, 'data-role') === 'title').sort((a, b) => (px(b, 'font-size') ?? 0) - (px(a, 'font-size') ?? 0));
    if (heads[0]) setAttr(heads[0], 'data-role', 'headline');
  }
  const kept = new Set([...parts].filter(([n]) => given.has(n)).map(([, el]) => el));
  for (const [name, el] of parts) {
    const text = given.get(name);
    if (text !== undefined) { el.childNodes = parseHtml(escapeHtml(text)).childNodes.map((n) => Object.assign(n, { parentNode: el })) as P5Node[]; continue; }
    let gone: P5Element = el;
    // The row goes too when it held only this: a tick or a box without its words is a mistake to look at.
    for (let up = gone.parentNode; up && isElement(up as P5Node) && up !== root; up = (up as P5Element).parentNode) {
      const inside = elements(up);
      if (inside.some((x) => kept.has(x))) break;
      gone = up as P5Element;
    }
    const from = gone.parentNode as P5Parent | null;
    if (from) from.childNodes = from.childNodes.filter((n) => n !== gone);
  }
  const author = Object.entries(slide.slots).find(([n, s]) => s.author === 'name' && given.has(n))?.[0];
  if (words.logo && author) {
    const el = parts.get(author)!;
    const row = parseHtml(`<div data-name="Logo and name" style="display:flex;align-items:center;gap:16px">${logoHtml(words.logo)}</div>`).childNodes[0] as P5Element;
    const above = el.parentNode as P5Parent;
    above.childNodes = above.childNodes.map((n) => (n === el ? row : n));
    row.parentNode = above;
    row.childNodes.push(Object.assign(el, { parentNode: row }));
  }
  setAttr(root, 'data-name', opts.mark ? filledPageName(t.slug, slideId) : 'Page');
  return { html: serializeHtml(page), problems, left: Object.keys(slide.slots).filter((n) => !given.has(n) && !slide.slots[n]!.author) };
}

/** Whether the slides show the name in a row of its own at the bottom, which code can copy to slides drawn beside them. */
export const SIGNATURE = 'Signature';
export const hasSignature = (t: Template): boolean => t.html[t.info.slides.middle[0]!.id]!.includes(`data-name="${SIGNATURE}"`);

export type TemplateStyle = {
  colors: Required<PaletteColors>; fonts: Record<'heading' | 'secondary' | 'body' | 'accent', FontChoice>;
  sizes: Record<SheetSize, number>; margin: number; line: number; corner: number; align: 'left' | 'center';
};

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)));
const usual = (xs: number[]): number | undefined => [...new Set(xs)].sort((a, b) => xs.filter((x) => x === b).length - xs.filter((x) => x === a).length)[0];

/** The template's style as numbers of a style sheet, read from its HTML: slides drawn beside its own then look like them. */
export function templateStyle(t: Template): TemplateStyle {
  const { start, middle } = t.info.slides;
  const all = templateSlides(t.info).map((s) => elements(parseHtml(t.html[s.id]!)));
  const cover = elements(parseHtml(t.html[start.id]!));
  const first = elements(parseHtml(t.html[middle[0]!.id]!));
  const inner = middle.flatMap((s) => elements(parseHtml(t.html[s.id]!)));
  const size = (from: P5Element[], role: string, largest = false) => {
    const xs = from.filter((e) => attr(e, 'data-role') === role).flatMap((e) => px(e, 'font-size') ?? []);
    return xs.length ? (largest ? Math.max(...xs) : usual(xs)!) : null;
  };
  const text = clamp(size(inner, 'body') ?? 38, SHEET_SIZES.body);
  const title = clamp(size(first, 'title', true) ?? size(inner, 'title', true) ?? 88, SHEET_SIZES.title);
  const { heading, body, secondary, accent } = t.info.theme.fonts;
  const { colors } = t.info.theme;
  const flatAll = all.flat();
  const root = first[0]!;
  const strokes = flatAll.flatMap((e) => { const w = Number(attr(e, 'stroke-width')); return w > 0 && w <= SHEET_LIMITS.line[1] ? [w] : []; });
  const corners = flatAll.flatMap((e) => { const r = px(e, 'border-radius'); return r !== null && r < 100 ? [r] : []; });
  const head = first.find((e) => attr(e, 'data-role') === 'title');
  return {
    colors: { ...colors, accent2: colors.accent2 ?? colors.accent },
    fonts: { heading, body, secondary: secondary ?? heading, accent: accent ?? heading },
    sizes: {
      coverTitle: clamp(size(cover, 'headline', true) ?? 120, SHEET_SIZES.coverTitle), title, body: text,
      item: clamp(Math.max(text + 8, Math.min(title - 16, 52)), SHEET_SIZES.item), label: clamp(size(inner, 'label') ?? 32, SHEET_SIZES.label), number: clamp(size(inner, 'number', true) ?? 200, SHEET_SIZES.number),
    },
    // The second value of the padding is the side; a slide that places everything itself has none.
    margin: clamp(Number.parseInt((new Map(parseStyle(attr(root, 'style') ?? '')).get('padding') ?? '').split(/\s+/)[1] ?? '') || 88, SHEET_LIMITS.margin),
    line: clamp(usual(strokes) ?? 4, SHEET_LIMITS.line), corner: clamp(usual(corners) ?? 0, SHEET_LIMITS.corner),
    align: head && /text-align:\s*center/.test(`${attr(head, 'style') ?? ''};${attr(root, 'style') ?? ''}`) ? 'center' : 'left',
  };
}

/** What the agent reads about a template: what it is for, and the places of its slides with the most characters each holds. */
export function templateText(t: Template, slideIds?: string[]): string {
  const { info } = t;
  const kind = (s: TemplateSlide) => (s === info.slides.start ? 'cover' : s === info.slides.end ? 'last slide' : 'inner slide');
  const slides = templateSlides(info).filter((s) => !slideIds || slideIds.includes(s.id));
  return [
    `Template "${t.slug}": ${info.embed.style}`,
    `Made for: ${info.embed.fits}`,
    `Not when: ${info.agentNotes.avoidWhen} Keep: ${info.agentNotes.keep}${info.agentNotes.watchOut ? ` Watch out: ${info.agentNotes.watchOut}` : ''}`,
    ...slides.map((s) => `- ${s.id} (${kind(s)}): ${s.use}. Places: ${Object.entries(s.slots).filter(([, x]) => !x.author).map(([n, x]) => `${n} ${x.max}`).join(', ')}`),
  ].join('\n');
}

