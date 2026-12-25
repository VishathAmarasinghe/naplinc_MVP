import { describe, expect, test } from 'vitest';
import brandJson from '../../../../../workspace/brand.json' with { type: 'json' };
import { catalogFont, contrastRatio, GRADIENTS, loadBrand, SHEET_SIZES, StyleSheetSchema, type StyleLlm } from '@vb/schema';
import { style, title, words } from '../../../test/team.ts';
import { nextStoryline } from '../storyline.ts';
import { fontsForPrompt, linesOf, palettesForPrompt, sheetBrand, sheetsAlike, sheetText, toSheet } from './sheet.ts';

const brand = loadBrand(brandJson);
const storyline = nextStoryline(words(), null);
const make = (over: Partial<StyleLlm> = {}, at: Partial<Parameters<typeof toSheet>[1]> = {}) => toSheet(style(over), { id: 'c1', brand, storyline, platform: { minBody: 28 }, coverTitle: 'Do you know your main tap?', ...at });
const layer = (color: string, over = {}) => ({ type: 'solid' as const, color, angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null, name: null, scale: null, fade: null, ...over });

describe('from the designer\'s words to a style sheet that works', () => {
  test('a good one is taken as it is', () => {
    const { sheet, problems } = make();
    expect(problems).toEqual([]);
    expect(StyleSheetSchema.parse(sheet)).toMatchObject({ theme: 'night', sizes: { title: 96 }, pictures: '', slides: [{ slideId: 'p2' }, { slideId: 'p3' }], backgrounds: [{ name: 'A', ink: 'ink' }] });
  });

  test('colours of its own become a theme of its own; colours that cannot be read are named and the brand\'s are used', () => {
    const own = make({ theme: 'own', colors: { bg: '#fdf6ec', ink: '#22180f', accent: '#b3402a', accent2: '#2f5d50' } });
    expect(own.problems).toEqual([]);
    expect(own.sheet).toMatchObject({ theme: 'own-c1', tokens: { bg: '#FDF6EC', ink: '#22180F', accent: '#B3402A' } });
    const pale = make({ theme: 'own', colors: { bg: '#FFFFFF', ink: '#EEEEEE', accent: '#DDDDDD', accent2: '#CCCCCC' } });
    expect(pale.problems[0]).toMatch(/^colours: /);
    expect(pale.sheet.theme).toBe(brand.defaultTheme);
    expect(make({ theme: 'own', colors: { bg: 'cream', ink: '#000000', accent: '#111111', accent2: '' } }).problems[0]).toBe('colours: bg, accent2 must be six-digit hex colours');
    expect(make({ theme: 'sunset' }).problems[0]).toContain('theme "sunset" is not one of night, light, accent, the name of a ready palette, or "own"');
  });

  test('fonts: only hosted ones, a readable one for running text, and a weight the font has', () => {
    const f = style().fonts;
    const { sheet, problems } = make({ fonts: { ...f, heading: { family: 'Comic Papyrus', weight: 700 }, secondary: { family: 'Outfit', weight: 730 } } });
    expect(problems).toEqual([expect.stringContaining('Comic Papyrus')]);
    expect(sheet.fonts.heading.family).toBe(brand.fonts.heading.family);
    expect(catalogFont('Outfit')!.weights).toContain(sheet.fonts.secondary.weight);
    const script = make({ fonts: { ...f, body: { family: 'Shrikhand', weight: 400 } } });
    expect(script.problems).toEqual(['fonts.body: "Shrikhand" is made for titles and hard to read small']);
    expect(script.sheet.fonts.body.family).toBe(brand.fonts.body.family);
  });

  test('sizes stay in their range and in order; a title too long for its size makes it smaller and says so', () => {
    const { sheet, problems } = make({ sizes: { coverTitle: 90, title: 100, item: 30, body: 20, label: 24, number: 200 } });
    expect(problems.join('\n')).toMatch(/sizes\.item: 30 is outside 34 to 64[^]*sizes\.body: 20 is outside 32 to 44[^]*sizes\.coverTitle: at least sizes\.title/);
    expect(sheet.sizes.body < sheet.sizes.item && sheet.sizes.item < sheet.sizes.title && sheet.sizes.title <= sheet.sizes.coverTitle).toBe(true);
    const long = nextStoryline(words({ slide: { title: title('h1', 'One single valve in the cellar quietly feeds the kitchen, the bath, the garden and the garage of the house') } }), null);
    const tight = make({ sizes: { ...style().sizes, title: 120 } }, { storyline: long });
    expect(tight.problems[0]).toMatch(/^sizes\.title: at 120px "One single valve.*takes about \d+ lines; at most 4/);
    expect(tight.sheet.sizes.title).toBeLessThan(120);
    expect(tight.sheet.sizes.title).toBeGreaterThanOrEqual(SHEET_SIZES.title[0]);
    expect(linesOf('one two three', 100, 300)).toBe(3);
  });

  test('a background the words cannot be read on gets another text colour, or is replaced; a picture is no shared ground', () => {
    const accent = make({ backgrounds: [{ use: '', ink: 'ink', layers: [layer('$accent')] }] });
    expect(contrastRatio(accent.sheet.tokens[accent.sheet.backgrounds[0]!.ink]!, accent.sheet.tokens.accent!)).toBeGreaterThanOrEqual(4.5);
    const wrong = make({ backgrounds: [{ use: '', ink: 'ink', layers: [layer('$sky')] }, { use: 'the turn', ink: 'ink', layers: [layer('$bg')] }] });
    expect(wrong.problems).toEqual([expect.stringContaining('background A: there is no colour "sky"')]);
    expect(wrong.sheet.backgrounds).toMatchObject([{ name: 'A', use: 'the turn' }]);
    expect(make({ backgrounds: [] }).problems).toContain('backgrounds: name at least one');
  });

  test('layouts and the plan of the slides: 2 to 4, known names, every slide, no three alike in a row; gaps are filled', () => {
    const more = nextStoryline(words({ slides: (() => { const s = words().slides; return [s[0]!, ...['a', 'b', 'c'].map((id) => ({ ...s[2]!, id, title: title(`t${id}`, `Valve ${id}`) })), s[3]!]; })() }), null);
    const same = make({ slides: ['a', 'b', 'c'].map((slideId) => ({ slideId, layout: 'picture under', background: 'A', visual: 'v' })) }, { storyline: more });
    expect(same.problems).toEqual(['slides: more than 2 slides in a row have the layout "picture under"; change one']);
    const bad = make({ layouts: [{ name: 'Cover', use: '', sketch: '' }], slides: [{ slideId: 'p2', layout: 'nope', background: 'B', visual: 'x' }] });
    expect(bad.problems).toEqual([expect.stringContaining('"Cover" needs a name of its own'), 'layouts: 1; plan 2 to 4', 'slides: p3 is not planned', 'slides: p2 uses the layout "nope", which you did not plan']);
    expect(bad.sheet.layouts).toHaveLength(2);
    expect(bad.sheet.slides.map((x) => [x.slideId, x.background])).toEqual([['p2', 'A'], ['p3', 'A']]);
  });
});

test('three looks differ in their title font, and one is in the brand\'s colours', () => {
  const a = make().sheet;
  const own = make({ theme: 'own', colors: { bg: '#FDF6EC', ink: '#22180F', accent: '#B3402A', accent2: '#2F5D50' } }).sheet;
  expect(sheetsAlike([{ id: 'c1', sheet: a }, { id: 'c2', sheet: a }], brand)).toEqual([expect.stringContaining('another font for its titles')]);
  expect(sheetsAlike([{ id: 'c1', sheet: own }], brand)).toEqual([expect.stringContaining('at least one look uses the brand\'s colours')]);
});

test('the sheet as text and as the numbers of the checks; the font list turns from run to run and stays short', () => {
  const { sheet } = make();
  const text = sheetText(sheet);
  for (const part of ['coverTitle 136', 'the title starts at x 64, aligned left, y 80', 'heading Outfit 800', 'Background A: solid $bg', 'Layout "picture under"', 'p3 "text and picture" on A: a bucket filling up']) expect(text).toContain(part);
  expect(sheetBrand(brand, sheet)).toMatchObject({ spacing: { margin: 64 }, typeScale: { body: 34, hero: 136 } });
  const lists = ['r1', 'r2', 'r3'].map(fontsForPrompt);
  expect(new Set(lists).size).toBeGreaterThan(1);
  for (const l of lists) expect(l.split('\n')).toHaveLength(7);
});

  test('ready palettes, gradients, patterns and textures go by their names', () => {
    const over = (l: object) => [{ use: 'every slide', ink: 'ink' as const, layers: [layer('$bg'), { ...layer('', { color: null }), ...l }] }] as StyleLlm['backgrounds'];
    const { sheet, problems } = make({ theme: 'dark-3', backgrounds: over({ type: 'pattern', name: 'dots', fade: 'top' }) });
    expect(problems).toEqual([]);
    expect(sheet).toMatchObject({ theme: 'own-c1', tokens: { bg: '#1A0066' }, backgrounds: [{ layers: [{ type: 'solid' }, { type: 'pattern', pattern: 'dots', color: '$ink', opacity: 0.15, fade: 'top' }] }] });
    expect(sheetText(sheet)).toContain('pattern dots $ink 0.15, gone at the top');
    // A glow in the accent is too light for white words at the top: it is said, not drawn.
    expect(make({ backgrounds: over({ type: 'gradient', name: 'glow-top' }) }).problems).toEqual(['background A: no text colour reads on it (4.5:1)']);
    const readable = GRADIENTS.filter((g) => !make({ backgrounds: over({ type: 'gradient', name: g.slug }) }).problems.length);
    expect(readable.length).toBeGreaterThan(2);
    expect(make({ backgrounds: over({ type: 'gradient', name: readable[0]!.slug }) }).sheet.backgrounds[0]!.layers[1]).toEqual(readable[0]!.layer);
    expect(make({ backgrounds: over({ type: 'texture', name: 'velvet' }) }).problems[0]).toMatch(/^background A: there is no texture "velvet" \(/);
    const loud = make({ backgrounds: over({ type: 'pattern', name: 'dots', opacity: 0.9 }) });
    expect(loud.problems).toEqual([expect.stringContaining('disturbs the words')]);
    expect(loud.sheet.backgrounds[0]!.layers[1]).toMatchObject({ opacity: 0.35 });
  });

  test('one pattern or texture per look; the background the user chose stands alone', () => {
    const two = [layer('$bg'), { ...layer(''), type: 'pattern' as const, color: null, name: 'dots' }, { ...layer(''), type: 'texture' as const, color: null, name: 'paper' }];
    const { sheet, problems } = make({ backgrounds: [{ use: 'all', ink: 'ink', layers: two }] });
    expect(problems).toEqual(['background A: the look has the pattern or texture "dots" already; one is enough']);
    expect(sheet.backgrounds[0]!.layers).toHaveLength(2);
    const mine = make({ backgrounds: [{ use: 'all', ink: 'ink', layers: two }] }, { ground: { kind: 'plain', name: '' } });
    expect(mine.problems).toEqual([]);
    expect(mine.sheet.backgrounds).toEqual([{ name: 'A', use: 'every slide: the user chose it', layers: [{ type: 'solid', color: '$bg' }], ink: 'ink' }]);
  });

  test('a part that runs through all slides is in the sheet, and the designers are told not to draw it', () => {
    const { sheet } = make({ running: { kind: 'wave', decoration: '', color: 'accent', opacity: 0.3, y: 80, size: 60 } });
    expect(sheet.running).toMatchObject({ kind: 'wave', y: 80 });
    expect(sheetText(sheet)).toMatch(/Runs through all slides: a wave .* never draw it/);
    expect('running' in make().sheet).toBe(false);
  });

  test('about twenty palettes from every group, others for another carousel', () => {
    const text = palettesForPrompt('one');
    expect(text.split('\n')).toHaveLength(9);
    expect(palettesForPrompt('two')).not.toBe(text);
  });
