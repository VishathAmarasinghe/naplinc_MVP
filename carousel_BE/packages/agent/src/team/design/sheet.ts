import { sheetTypeScale } from '@vb/checks';
import {
  BACKGROUND_NAMES, CANVAS, CLOSING_LAYOUT, COVER_LAYOUT, FONT_PAIRS, FONT_ROLES, MIN_CONTRAST, SHEET_LIMITS, SHEET_SIZE_NAMES, SHEET_SIZES,
  catalogFont, contrastRatio, fontProblem, isHex, mix, paletteProblem, paletteTokens, StyleSheetSchema, themeTokens,
  type BackgroundLayer, type BrandKit, type FontChoice, type Hex, type Platform, type SheetBackground, type Storyline, type StyleLlm, type StyleSheet,
} from '@vb/schema';
import { clipWireframe } from './directionRules.ts';
import { layerColour, toBackground } from './draftPage.ts';

/** The style sheet of a look: from the designer's words to one that always works, and as the designer reads it again. */

/** A theme name in the arguments that means colours of its own. */
export const OWN_THEME = 'own';
export const innerSlides = (s: Pick<Storyline, 'slides'>) => s.slides.slice(1, -1);

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)));
const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
const clean = (t: string) => t.replace(/[[\]\s]/g, '');

/** Fonts that read well small: those the ready pairs use for running text, and the brand's. */
const bodyFonts = (brand: BrandKit) => new Set([brand.fonts.body.family, ...FONT_PAIRS.map((p) => p.body.family)]);

function colours(raw: StyleLlm, brand: BrandKit, id: string, problems: string[]): { theme: string; tokens: Record<string, Hex> } {
  const theme = flat(raw.theme);
  if (brand.themes[theme]) return { theme, tokens: themeTokens(brand, theme) };
  if (theme.toLowerCase() !== OWN_THEME) problems.push(`theme "${theme}" is not one of ${Object.keys(brand.themes).join(', ')}, or "${OWN_THEME}"`);
  const c = Object.fromEntries(Object.entries(raw.colors).map(([k, v]) => [k, v.trim().toUpperCase()])) as Record<keyof StyleLlm['colors'], string>;
  const bad = (['bg', 'ink', 'accent', 'accent2'] as const).filter((k) => !isHex(c[k]));
  if (theme.toLowerCase() === OWN_THEME && !bad.length) {
    const own = { bg: c.bg as Hex, ink: c.ink as Hex, accent: c.accent as Hex, accent2: c.accent2 as Hex };
    const hard = paletteProblem(own);
    if (!hard) return { theme: `${OWN_THEME}-${id}`, tokens: paletteTokens(own) };
    problems.push(`colours: ${hard}`);
  } else if (bad.length && theme.toLowerCase() === OWN_THEME) problems.push(`colours: ${bad.join(', ')} must be six-digit hex colours`);
  return { theme: brand.defaultTheme, tokens: themeTokens(brand, brand.defaultTheme) };
}

const nearestWeight = (family: string, weight: number): number => catalogFont(family)!.weights.reduce((a, w) => (Math.abs(w - weight) < Math.abs(a - weight) ? w : a));

function fonts(raw: StyleLlm, brand: BrandKit, problems: string[]): StyleSheet['fonts'] {
  const readable = bodyFonts(brand);
  const of = (role: (typeof FONT_ROLES)[number], fallback: FontChoice): FontChoice => {
    const f = { family: flat(raw.fonts[role].family), weight: Math.round(raw.fonts[role].weight) };
    if (!catalogFont(f.family)) { problems.push(`fonts.${role}: ${fontProblem(f)}`); return fallback; }
    if (role === 'body' && !readable.has(f.family)) { problems.push(`fonts.body: "${f.family}" is made for titles and hard to read small`); return fallback; }
    // The wrong weight of a font that exists is put right without a word: there is only one sensible answer.
    return { family: f.family, weight: nearestWeight(f.family, f.weight) };
  };
  const pick = (font: BrandKit['fonts']['body'], want: number) => ({ family: font.family, weight: font.weights.reduce((a, w) => (Math.abs(w - want) < Math.abs(a - want) ? w : a)) });
  const heading = of('heading', pick(brand.fonts.heading, 700));
  return { heading, secondary: of('secondary', heading), body: of('body', pick(brand.fonts.body, 400)), accent: of('accent', heading) };
}

/** The colours a background puts behind words, from its layers. */
function grounds(layers: BackgroundLayer[], tokens: Record<string, Hex>): Hex[] {
  const hex = (c: string): Hex | null => (c.startsWith('$') ? tokens[c.slice(1)] ?? null : (c as Hex));
  let out: Hex[] = [];
  for (const l of layers) {
    if (l.type === 'solid') out = [hex(l.color)].flatMap((x) => x ?? []);
    else if (l.type === 'gradient') out = [hex(l.from), hex(l.to)].flatMap((x) => x ?? []);
    else if (l.type === 'overlay') { const c = hex(l.color); if (c) out = out.map((b) => mix(b, c, l.opacity)); }
  }
  return out;
}
const reads = (bg: Pick<SheetBackground, 'layers' | 'ink'>, tokens: Record<string, Hex>) => grounds(bg.layers, tokens).every((g) => contrastRatio(tokens[bg.ink]!, g) >= MIN_CONTRAST);

function backgrounds(raw: StyleLlm, tokens: Record<string, Hex>, problems: string[]): SheetBackground[] {
  const out = raw.backgrounds.slice(0, SHEET_LIMITS.backgrounds).flatMap((b, i): SheetBackground[] => {
    const name = BACKGROUND_NAMES[i]!;
    const unknown = b.layers.flatMap((l) => [l.color, l.from, l.to]).map(layerColour).find((c) => c?.startsWith('$') && !tokens[c.slice(1)]);
    // A picture belongs to one slide, not to the ground all of them share.
    const layers = toBackground(b.layers.filter((l) => l.type !== 'image')).filter((l) => !('color' in l && l.color.startsWith('$') && !tokens[l.color.slice(1)]));
    if (unknown) { problems.push(`background ${name}: there is no colour "${unknown.slice(1)}"`); return []; }
    const made: SheetBackground = { name, use: flat(b.use), layers, ink: b.ink };
    if (reads(made, tokens)) return [made];
    const ink = (['ink', 'on-accent', 'on-accent2'] as const).find((k) => tokens[k] && reads({ ...made, ink: k }, tokens));
    if (ink) return [{ ...made, ink }];
    problems.push(`background ${name}: no text colour reads on it (${MIN_CONTRAST}:1)`);
    return [];
  });
  if (!raw.backgrounds.length) problems.push('backgrounds: name at least one');
  // The names go by order, also when one was left out.
  return out.length ? out.map((b, i) => ({ ...b, name: BACKGROUND_NAMES[i]! })) : [{ name: BACKGROUND_NAMES[0], use: '', layers: [{ type: 'solid', color: '$bg' }], ink: 'ink' }];
}

/** A rough count of the lines words take at a size, before anything is drawn. */
const CHAR_WIDTH = 0.5;
export function linesOf(text: string, size: number, width: number): number {
  const room = Math.max(1, Math.floor(width / (CHAR_WIDTH * size)));
  let lines = 1, at = 0;
  for (const w of flat(text).split(' ')) {
    if (at && at + 1 + w.length > room) { lines++; at = w.length; } else at += (at ? 1 : 0) + w.length;
  }
  return lines;
}

/** A size that is as asked, or the next smaller one at which every title fits. */
function fitting(texts: string[], size: number, lowest: number, width: number, max: number): number {
  let s = size;
  while (s > lowest && texts.some((t) => linesOf(t, s, width) > max)) s -= 4;
  return Math.max(s, lowest);
}

/**
 * A look's style sheet from what the designer wrote. It always works: what cannot be used is replaced by the nearest thing
 * that can, and named in `problems`, so the designer can choose better while it has tries left.
 */
export function toSheet(raw: StyleLlm, at: { id: string; brand: BrandKit; storyline: Storyline; platform: Pick<Platform, 'minBody'>; coverTitle: string }): { sheet: StyleSheet; problems: string[] } {
  const problems: string[] = [];
  const { theme, tokens } = colours(raw, at.brand, at.id, problems);
  const sizes = Object.fromEntries(SHEET_SIZE_NAMES.map((n) => {
    const v = clamp(raw.sizes[n], SHEET_SIZES[n]);
    if (v !== Math.round(raw.sizes[n])) problems.push(`sizes.${n}: ${raw.sizes[n]} is outside ${SHEET_SIZES[n].join(' to ')}`);
    return [n, v];
  })) as StyleSheet['sizes'];
  if (sizes.body < at.platform.minBody) { problems.push(`sizes.body: at least ${at.platform.minBody} on this platform`); sizes.body = clamp(at.platform.minBody, SHEET_SIZES.body); }
  if (sizes.item <= sizes.body) { problems.push('sizes.item: larger than sizes.body, or a heading does not look like one'); sizes.item = clamp(sizes.body + 8, SHEET_SIZES.item); }
  if (sizes.title <= sizes.item) { problems.push('sizes.title: larger than sizes.item'); sizes.title = clamp(sizes.item + 16, SHEET_SIZES.title); }
  if (sizes.coverTitle < sizes.title) { problems.push('sizes.coverTitle: at least sizes.title'); sizes.coverTitle = clamp(sizes.title, SHEET_SIZES.coverTitle); }

  const margin = clamp(raw.margin, SHEET_LIMITS.margin);
  const width = CANVAS.w - 2 * margin;
  const inner = innerSlides(at.storyline);
  const fit = (name: 'title' | 'coverTitle', texts: string[], max: number) => {
    const to = fitting(texts, sizes[name], SHEET_SIZES[name][0], width, max);
    if (to === sizes[name]) return;
    const longest = texts.reduce((a, t) => (linesOf(t, sizes[name], width) > linesOf(a, sizes[name], width) ? t : a));
    problems.push(`sizes.${name}: at ${sizes[name]}px "${longest}" takes about ${linesOf(longest, sizes[name], width)} lines; at most ${max} (about ${to}px)`);
    sizes[name] = to;
  };
  fit('title', inner.map((x) => x.title.text), SHEET_LIMITS.titleLines);
  fit('coverTitle', [at.coverTitle], SHEET_LIMITS.coverLines);
  if (sizes.coverTitle < sizes.title) sizes.title = clamp(sizes.coverTitle, SHEET_SIZES.title);

  const names = new Set<string>([COVER_LAYOUT, CLOSING_LAYOUT]);
  const layouts = raw.layouts.slice(0, SHEET_LIMITS.layoutsMax).flatMap((l) => {
    const name = flat(l.name).toLowerCase();
    if (!name || names.has(name)) { problems.push(`layouts: "${l.name}" needs a name of its own (not ${COVER_LAYOUT} or ${CLOSING_LAYOUT})`); return []; }
    names.add(name);
    return [{ name, use: flat(l.use), sketch: clipWireframe(l.sketch) || '(none)' }];
  });
  if (raw.layouts.length < SHEET_LIMITS.layoutsMin || raw.layouts.length > SHEET_LIMITS.layoutsMax) problems.push(`layouts: ${raw.layouts.length}; plan ${SHEET_LIMITS.layoutsMin} to ${SHEET_LIMITS.layoutsMax}`);
  for (const spare of ['title and drawing', 'title and text']) if (layouts.length < SHEET_LIMITS.layoutsMin && !names.has(spare)) layouts.push({ name: spare, use: 'any slide', sketch: '(none)' });

  const ground = backgrounds(raw, tokens, problems);
  const planned = new Map(raw.slides.map((x) => [clean(x.slideId), x]));
  const missing = inner.filter((x) => !planned.has(x.id)).map((x) => x.id);
  if (missing.length) problems.push(`slides: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not planned`);
  const slides = inner.map((x, i): StyleSheet['slides'][number] => {
    const p = planned.get(x.id);
    const layout = p ? layouts.find((l) => l.name === flat(p.layout).toLowerCase()) : undefined;
    if (p && !layout) problems.push(`slides: ${x.id} uses the layout "${p.layout}", which you did not plan`);
    return { slideId: x.id, layout: (layout ?? layouts[i % layouts.length]!).name, background: ground.some((g) => g.name === p?.background) ? p!.background : ground[0]!.name, visual: flat(p?.visual ?? '') };
  });
  const row = SHEET_LIMITS.layoutInARow;
  const run = slides.findIndex((_, i) => i >= row && slides.slice(i - row, i + 1).every((x) => x.layout === slides[i]!.layout));
  if (run >= 0) problems.push(`slides: more than ${row} slides in a row have the layout "${slides[run]!.layout}"; change one`);

  const sheet = StyleSheetSchema.parse({
    version: 1, mood: flat(raw.mood), theme, tokens, fonts: fonts(raw, at.brand, problems), sizes, margin,
    title: { align: raw.titleAlign, top: clamp(raw.titleTop, SHEET_LIMITS.titleTop) }, line: clamp(raw.lineWidth, SHEET_LIMITS.line), corner: clamp(raw.corner, SHEET_LIMITS.corner),
    drawing: flat(raw.drawing), pictures: /^none\.?$/i.test(flat(raw.pictures)) ? '' : flat(raw.pictures), footer: /^none\.?$/i.test(flat(raw.footer)) ? '' : flat(raw.footer),
    backgrounds: ground, closing: flat(raw.closing), layouts, slides,
  } satisfies StyleSheet);
  return { sheet, problems };
}

/** What the looks of one set must not share: then the user chooses between looks, not between details. */
export function sheetsAlike(sheets: { id: string; sheet: StyleSheet }[], brand: BrandKit): string[] {
  const out: string[] = [];
  const families = sheets.map((x) => x.sheet.fonts.heading.family);
  if (new Set(families).size < families.length) out.push(`each look needs another font for its titles (now ${families.join(', ')})`);
  if (!sheets.some((x) => brand.themes[x.sheet.theme])) out.push(`at least one look uses the brand's colours: a theme of ${Object.keys(brand.themes).join(', ')}`);
  return out;
}

/** The brand kit as the checks read it for a slide of this sheet. */
export const sheetBrand = (brand: BrandKit, sheet: StyleSheet): BrandKit =>
  ({ ...brand, typeScale: sheetTypeScale(sheet) as BrandKit['typeScale'], spacing: { ...brand.spacing, margin: sheet.margin } });

const ONLY_COLOURS = ['bg', 'panel', 'ink', 'ink-muted', 'accent', 'accent-light', 'accent-dark', 'accent2', 'accent2-light', 'accent2-dark', 'on-accent', 'on-accent2'];
const layerText = (l: BackgroundLayer): string => {
  switch (l.type) {
    case 'solid': return `solid ${l.color}`;
    case 'gradient': return `gradient ${l.angle}° ${l.from} to ${l.to}`;
    case 'dots': return `dots ${l.color}, ${l.gap}px apart, ${l.opacity}`;
    case 'overlay': return `overlay ${l.color} ${l.opacity}`;
    case 'image': return `picture ${l.asset}`;
  }
};

/** The sheet as the designer reads it with every task: what is fixed, and how to write it. */
export function sheetText(s: StyleSheet): string {
  const f = (r: (typeof FONT_ROLES)[number]) => `${r} ${s.fonts[r].family} ${s.fonts[r].weight}`;
  return [
    `Mood: ${s.mood || 'none named'}.`,
    `Colours (var(--name)): ${ONLY_COLOURS.filter((t) => s.tokens[t]).map((t) => `${t} ${s.tokens[t]}`).join(', ')}. Tones between them are fine as hex; any other colour is replaced by the nearest one.`,
    `Fonts: ${FONT_ROLES.map(f).join(', ')}. Write font-family:var(--font-heading);font-weight:var(--weight-heading), and so on.`,
    `Sizes in px: ${SHEET_SIZE_NAMES.map((n) => `${n} ${s.sizes[n]}`).join(', ')}.`,
    `Margin ${s.margin}. On every slide between the cover and the closing the title starts at ${s.title.align === 'left' ? `x ${s.margin}, aligned left` : 'the centre line x 540, aligned centre'}, y ${s.title.top}.`,
    `Lines ${s.line}px (half and double are allowed), corners ${s.corner}px (or half).`,
    `Drawing: ${s.drawing || 'as fits the idea'}.${s.pictures ? ` Pictures: ${s.pictures}.` : ''}`,
    `Footer: ${s.footer || 'none'}.`,
    ...s.backgrounds.map((b) => `Background ${b.name}: ${b.layers.map(layerText).join(', ')}; words in var(--${b.ink}).${b.use ? ` ${b.use}` : ''}`),
    ...s.layouts.map((l) => `Layout "${l.name}": ${l.use}\n${l.sketch}`),
    ...(s.closing ? [`Closing: ${s.closing}`] : []),
    `Slides: ${s.slides.map((x) => `${x.slideId} "${x.layout}" on ${x.background}${x.visual ? `: ${x.visual}` : ''}`).join('; ')}`,
  ].join('\n');
}

const MOODS = ['classic', 'modern', 'impactful', 'creative', 'playful', 'techy', 'handwritten'];
const PAIRS_PER_MOOD = 4;
/**
 * A short list of font pairs for each mood. `seed` turns the list, so one person's carousels do not all choose from the same
 * four. Every pair is shown under one mood only.
 */
export function fontsForPrompt(seed: string): string {
  const turn = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const shown = new Set<string>();
  return MOODS.map((mood) => {
    const all = FONT_PAIRS.filter((p) => p.categories.includes(mood) && !shown.has(p.slug));
    const picked = Array.from({ length: Math.min(PAIRS_PER_MOOD, all.length) }, (_, i) => all[(turn + i) % all.length]!);
    picked.forEach((p) => shown.add(p.slug));
    return `- ${mood}: ${picked.map((p) => `${p.heading.family} ${p.heading.weight} with ${p.body.family} ${p.body.weight}`).join('; ')}`;
  }).join('\n');
}
