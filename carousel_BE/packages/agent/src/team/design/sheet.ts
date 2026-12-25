import { groundOf } from '@vb/ops';
import { retoneLayers, sheetTypeScale, turnsOver } from '@vb/checks';
import {
  ALL_PALETTES, BACKGROUND_NAMES, CANVAS, CLOSING_LAYOUT, COVER_LAYOUT, FONT_PAIRS, FONT_ROLES, MIN_CONTRAST, SHEET_LIMITS, PALETTE_GROUPS, SHEET_SIZE_NAMES, SHEET_SIZES,
  catalogFont, contrastRatio, fontLock, fontProblem, isHex, mix, paletteProblem, paletteTokens, StyleSheetSchema, themeTokens,
  type BackgroundLayer, type BrandKit, type FontChoice, type GroundChoice, type Hex, type LookChoices, type Platform, type RestyleArgs, type SheetBackground, type SheetOrigin, type Storyline, type StyleLlm, type StyleSheet,
} from '@vb/schema';
import { layerText } from '../../prompts/layerText.ts';
import { clipWireframe } from './directionRules.ts';
import { layerColour, toBackground, unknownLayer } from './draftPage.ts';
import { runningOf, runningText } from './running.ts';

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
  const ready = ALL_PALETTES.find((p) => p.slug === theme.toLowerCase());
  if (ready) return { theme: `${OWN_THEME}-${id}`, tokens: paletteTokens(ready.colors) };
  if (theme.toLowerCase() !== OWN_THEME) problems.push(`theme "${theme}" is not one of ${Object.keys(brand.themes).join(', ')}, the name of a ready palette, or "${OWN_THEME}"`);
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

function fonts(raw: StyleLlm, brand: BrandKit, problems: string[], bodyGiven: boolean): StyleSheet['fonts'] {
  const readable = bodyFonts(brand);
  const of = (role: (typeof FONT_ROLES)[number], fallback: FontChoice): FontChoice => {
    const f = { family: flat(raw.fonts[role].family), weight: Math.round(raw.fonts[role].weight) };
    if (!catalogFont(f.family)) { problems.push(`fonts.${role}: ${fontProblem(f)}`); return fallback; }
    if (role === 'body' && !bodyGiven && !readable.has(f.family)) { problems.push(`fonts.body: "${f.family}" is made for titles and hard to read small`); return fallback; }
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
    if (l.off) continue;
    if (l.type === 'solid') out = [hex(l.color)].flatMap((x) => x ?? []);
    else if (l.type === 'gradient') out = [l.from, ...(l.via ?? []).map((x) => x.color), l.to].map(hex).flatMap((x) => x ?? []);
    else if (l.type === 'overlay') { const c = hex(l.color); if (c) out = out.map((b) => mix(b, c, l.opacity)); }
  }
  return out;
}
const reads = (bg: Pick<SheetBackground, 'layers' | 'ink'>, tokens: Record<string, Hex>) => grounds(bg.layers, tokens).every((g) => contrastRatio(tokens[bg.ink]!, g) >= MIN_CONTRAST);

/** A pattern stronger than this fights with the words on it. */
export const LOUDEST = 0.35;
const drawnOver = (l: BackgroundLayer) => (l.type === 'pattern' ? l.pattern : l.type === 'texture' ? l.texture : l.type === 'dots' ? 'dots' : null);

function backgrounds(raw: StyleLlm, tokens: Record<string, Hex>, problems: string[], chosen?: GroundChoice): SheetBackground[] {
  if (chosen) {
    const layers = groundOf(chosen);
    // What the user wants is said when it is hard to read, never refused: any other words colour would only read worse.
    return [{ name: BACKGROUND_NAMES[0], use: 'every slide: the user chose it', layers, ink: (['ink', 'on-accent', 'on-accent2'] as const).find((k) => tokens[k] && reads({ layers, ink: k }, tokens)) ?? 'ink' }];
  }
  const first = { name: null as string | null };
  const out = raw.backgrounds.slice(0, SHEET_LIMITS.backgrounds).flatMap((b, i): SheetBackground[] => {
    const name = BACKGROUND_NAMES[i]!;
    const unknown = b.layers.flatMap((l) => [l.color, l.from, l.to]).map(layerColour).find((c) => c?.startsWith('$') && !tokens[c.slice(1)]);
    // A picture belongs to one slide, not to the ground all of them share.
    const layers = toBackground(b.layers.filter((l) => l.type !== 'image')).filter((l) => !('color' in l && l.color.startsWith('$') && !tokens[l.color.slice(1)])).flatMap((l): BackgroundLayer[] => {
      const over = drawnOver(l);
      if (!over) return [l];
      // One of them is a style, two are noise.
      if (first.name && first.name !== over) { problems.push(`background ${name}: the look has the pattern or texture "${first.name}" already; one is enough`); return []; }
      first.name = over;
      if ((l.opacity ?? 1) <= LOUDEST) return [l];
      problems.push(`background ${name}: "${over}" at ${l.opacity} disturbs the words; at most ${LOUDEST}`);
      return [{ ...l, opacity: LOUDEST } as BackgroundLayer];
    });
    for (const l of b.layers) { const no = unknownLayer(l); if (no) problems.push(`background ${name}: ${no}`); }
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
export function toSheet(raw: StyleLlm, at: { id: string; brand: BrandKit; storyline: Storyline; platform: Pick<Platform, 'minBody'>; coverTitle: string; origin?: SheetOrigin; /** Fonts and layouts come from a template, or from the user. */ given?: { body?: boolean; repeats?: boolean }; /** The background the user chose for every slide. */ ground?: GroundChoice }): { sheet: StyleSheet; problems: string[] } {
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

  const ground = backgrounds(raw, tokens, problems, at.ground);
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
  // A template often has one slide to repeat for every point: the drawing on it is what changes.
  if (run >= 0 && !at.given?.repeats) problems.push(`slides: more than ${row} slides in a row have the layout "${slides[run]!.layout}"; change one`);

  const running = runningOf(raw.running, problems);
  const sheet = StyleSheetSchema.parse({
    version: 1, mood: flat(raw.mood), theme, tokens, fonts: fonts(raw, at.brand, problems, !!at.given?.body), sizes, margin,
    title: { align: raw.titleAlign, top: clamp(raw.titleTop, SHEET_LIMITS.titleTop) }, line: clamp(raw.lineWidth, SHEET_LIMITS.line), corner: clamp(raw.corner, SHEET_LIMITS.corner),
    drawing: flat(raw.drawing), pictures: /^none\.?$/i.test(flat(raw.pictures)) ? '' : flat(raw.pictures), footer: /^none\.?$/i.test(flat(raw.footer)) ? '' : flat(raw.footer),
    backgrounds: ground, ...(running ? { running } : {}), closing: flat(raw.closing), layouts, slides, ...(at.origin ? { origin: at.origin } : {}),
  } satisfies StyleSheet);
  return { sheet, problems };
}

const SOFT_SHADE = 0.07;
/**
 * The sheet with what the user wants changed. Unlike a new look it is not repaired silently: what cannot be is said, and
 * nothing changes. Colours and fonts the user set by hand stay (`locked`: token names, and "font-<role>").
 */
export function restyledSheet(now: StyleSheet, args: RestyleArgs, at: { brand: BrandKit; locked: string[]; titles: string[]; coverTitle: string }): { sheet: StyleSheet; problems: string[]; notes: string[] } {
  const problems: string[] = [];
  const notes: string[] = [];
  let { theme, tokens } = now;
  if (args.theme !== null && !at.brand.themes[args.theme]) problems.push(`There is no theme "${args.theme}": use ${Object.keys(at.brand.themes).join(', ')}, or colors.`);
  else if (args.theme !== null) [theme, tokens] = [args.theme, themeTokens(at.brand, args.theme)];
  const wanted = Object.entries(args.colors ?? {}).flatMap(([k, v]) => (v === null ? [] : [[k, v.trim().toUpperCase()] as const]));
  if (wanted.length) {
    const bad = wanted.filter(([, v]) => !isHex(v)).map(([k]) => k);
    const own = { ...Object.fromEntries((['bg', 'ink', 'accent', 'accent2'] as const).flatMap((k) => (tokens[k] ? [[k, tokens[k]!]] : []))), ...Object.fromEntries(wanted) } as Parameters<typeof paletteTokens>[0];
    const hard = bad.length ? `${bad.join(', ')} must be six-digit hex colours` : paletteProblem(own);
    if (hard) problems.push(`Colours: ${hard}.`);
    else [theme, tokens] = [OWN_THEME, { ...tokens, ...paletteTokens(own) }];
  }
  if (turnsOver(now.tokens, tokens)) {
    // The deeper shade of a dark ground is a quiet one; a quarter of black on a light ground is mud.
    const soft = now.tokens.bg && tokens.ink && contrastRatio(tokens.bg!, '#000000') > contrastRatio(tokens.bg!, '#FFFFFF') ? '-dark' : '-light';
    tokens = { ...tokens, ...Object.fromEntries((['bg', 'panel'] as const).flatMap((t) => (tokens[`${t}${soft}`] && tokens[t] ? [[`${t}${soft}`, mix(tokens[t]!, tokens.ink!, SOFT_SHADE)]] : []))) };
  }
  const kept = at.locked.filter((t) => now.tokens[t] && tokens[t] !== now.tokens[t]);
  if (kept.length) { tokens = { ...tokens, ...Object.fromEntries(kept.map((t) => [t, now.tokens[t]!])) }; notes.push(`The user chose ${kept.join(', ')} by hand: kept.`); }

  const fonts = { ...now.fonts };
  for (const role of FONT_ROLES) {
    const f = args.fonts?.[role];
    if (!f) continue;
    if (at.locked.includes(fontLock(role))) notes.push(`The user chose the ${role} font by hand: kept.`);
    else if (!catalogFont(flat(f.family))) problems.push(`Font for ${role}: ${fontProblem({ family: flat(f.family), weight: Math.round(f.weight) })}.`);
    else fonts[role] = { family: flat(f.family), weight: nearestWeight(flat(f.family), f.weight) };
  }

  const sizes = { ...now.sizes };
  for (const n of SHEET_SIZE_NAMES) {
    const v = args.sizes?.[n];
    if (v === null || v === undefined) continue;
    sizes[n] = clamp(v, SHEET_SIZES[n]);
    if (sizes[n] !== Math.round(v)) notes.push(`sizes.${n} can be ${SHEET_SIZES[n].join(' to ')}px: ${sizes[n]} is used.`);
  }
  if (args.sizes) {
    if (sizes.item <= sizes.body || sizes.title <= sizes.item || sizes.coverTitle < sizes.title) problems.push(`Sizes must fall from coverTitle to title, item and body (now ${sizes.coverTitle}, ${sizes.title}, ${sizes.item}, ${sizes.body}).`);
    const width = CANVAS.w - 2 * now.margin;
    const fit = (n: 'title' | 'coverTitle', texts: string[], max: number) => {
      if (sizes[n] <= now.sizes[n]) return;
      const to = Math.max(now.sizes[n], fitting(texts, sizes[n], SHEET_SIZES[n][0], width, max));
      if (to !== sizes[n]) { notes.push(`sizes.${n}: ${to}px is the largest at which the longest title still fits.`); sizes[n] = to; }
    };
    fit('title', at.titles, SHEET_LIMITS.titleLines);
    fit('coverTitle', [at.coverTitle], SHEET_LIMITS.coverLines);
  }
  const sheet: StyleSheet = {
    ...now, theme, tokens, fonts, sizes, backgrounds: theme === now.theme && tokens === now.tokens ? now.backgrounds : now.backgrounds.map((b) => ({ ...b, layers: retoneLayers(b.layers, now.tokens, tokens) })),
    line: args.line === null ? now.line : clamp(args.line, SHEET_LIMITS.line), corner: args.corner === null ? now.corner : clamp(args.corner, SHEET_LIMITS.corner),
  };
  for (const b of sheet.backgrounds) if (!reads(b, tokens)) problems.push(`The words on background ${b.name} (${b.ink} ${tokens[b.ink]}) do not reach a contrast of ${MIN_CONTRAST}:1 with these colours.`);
  return { sheet, problems, notes };
}

/** What the looks of one set must not share: then the user chooses between looks, not between details. */
export function sheetsAlike(sheets: { id: string; sheet: StyleSheet }[], brand: BrandKit, look: LookChoices = {}): string[] {
  const out: string[] = [];
  const families = sheets.map((x) => x.sheet.fonts.heading.family);
  if (!look.fonts?.heading && new Set(families).size < families.length) out.push(`each look needs another font for its titles (now ${families.join(', ')})`);
  // Not when the user chose the colours, or wants templates only: those bring their own.
  if (!look.colors && look.templates !== 'only' && !sheets.some((x) => brand.themes[x.sheet.theme])) out.push(`at least one look uses the brand's colours: a theme of ${Object.keys(brand.themes).join(', ')}`);
  return out;
}

/** The brand kit as the checks read it for a slide of this sheet. */
export const sheetBrand = (brand: BrandKit, sheet: StyleSheet): BrandKit =>
  ({ ...brand, typeScale: sheetTypeScale(sheet) as BrandKit['typeScale'], spacing: { ...brand.spacing, margin: sheet.margin } });

const ONLY_COLOURS = ['bg', 'panel', 'ink', 'ink-muted', 'accent', 'accent-light', 'accent-dark', 'accent2', 'accent2-light', 'accent2-dark', 'on-accent', 'on-accent2'];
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
    ...(s.running ? [runningText(s.running)] : []),
    ...s.layouts.map((l) => `Layout "${l.name}": ${l.use}\n${l.sketch}`),
    ...(s.closing ? [`Closing: ${s.closing}`] : []),
    ...(s.origin && s.origin.way !== 'own' ? [`Made from: ${s.origin.leader ? `the template "${s.origin.leader}" leads` : 'your own design leads'}${s.origin.lenders.length ? `; borrowed: ${s.origin.lenders.map((l) => `${l.part} (${l.from}${l.slide ? `, ${l.slide}` : ''}: ${l.why})`).join('; ')}` : ''}${s.origin.coverFrom ? `; the cover is the one of look ${s.origin.coverFrom}, redrawn in this style as the user asked` : ''}.${s.origin.why ? ` ${s.origin.why}` : ''}`] : []),
    `Slides: ${s.slides.map((x) => `${x.slideId} "${x.layout}" on ${x.background}${x.visual ? `: ${x.visual}` : ''}`).join('; ')}`,
  ].join('\n');
}

const turnOf = (seed: string) => [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const MOODS = ['classic', 'modern', 'impactful', 'creative', 'playful', 'techy', 'handwritten'];
const PAIRS_PER_MOOD = 4;
/**
 * A short list of font pairs for each mood. `seed` turns the list, so one person's carousels do not all choose from the same
 * four. Every pair is shown under one mood only.
 */
export function fontsForPrompt(seed: string): string {
  const turn = turnOf(seed);
  const shown = new Set<string>();
  return MOODS.map((mood) => {
    const all = FONT_PAIRS.filter((p) => p.categories.includes(mood) && !shown.has(p.slug));
    const picked = Array.from({ length: Math.min(PAIRS_PER_MOOD, all.length) }, (_, i) => all[(turn + i) % all.length]!);
    picked.forEach((p) => shown.add(p.slug));
    return `- ${mood}: ${picked.map((p) => `${p.heading.family} ${p.heading.weight} with ${p.body.family} ${p.body.weight}`).join('; ')}`;
  }).join('\n');
}

const PALETTES_PER_GROUP = 2;
/** About twenty of the ready palettes, from every group; `seed` turns the list from carousel to carousel. The others go by name too. */
export function palettesForPrompt(seed: string): string {
  const turn = turnOf(seed);
  return PALETTE_GROUPS.map((group) => {
    const all = ALL_PALETTES.filter((p) => p.group === group);
    const picked = Array.from({ length: Math.min(PALETTES_PER_GROUP, all.length) }, (_, i) => all[(turn + i) % all.length]!);
    return `- ${picked.map((p) => `${p.slug} ${p.colors.bg} ${p.colors.ink} ${p.colors.accent}${p.colors.accent2 ? ` ${p.colors.accent2}` : ''}`).join('; ')}`;
  }).join('\n');
}
