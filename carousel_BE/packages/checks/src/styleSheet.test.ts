import { describe, expect, test } from 'vitest';
import type { Design, MeasuredNode, Node, PageMeasurement, StyleSheet } from '@vb/schema';
import { applyStyleSheet, checkStyleSheet, restyleDesign, sheetTone, sheetTypeScale, turnsOver } from './styleSheet.ts';

const font = { family: 'Outfit', weight: 700 };
const sheet: StyleSheet = {
  version: 1, mood: 'calm', theme: 'own-c1', tokens: { bg: '#101010', panel: '#202020', ink: '#FFFFFF', accent: '#FF0000', accent2: '#0000FF' }, fonts: { heading: font, secondary: font, body: { family: 'Inter', weight: 400 }, accent: font },
  sizes: { coverTitle: 140, title: 90, item: 48, body: 32, label: 24, number: 200 }, margin: 64, title: { align: 'left', top: 96 }, line: 6, corner: 24, drawing: '', pictures: '', footer: '',
  backgrounds: [{ name: 'A', use: '', layers: [{ type: 'solid', color: '$bg' }], ink: 'ink' }], closing: '', layouts: [{ name: 'a', use: '', sketch: '' }, { name: 'b', use: '', sketch: '' }], slides: [],
};
type Styled = Node & { style: Record<string, string>; attrs: Record<string, string>; children: Styled[] };
const text = (id: string, role: string | undefined, style: Record<string, string> = {}) => ({ id, tag: 'p', ...(role ? { role } : {}), style, runs: [{ text: 'Words' }] }) as unknown as Node;
const design = (roles: ('cover' | 'content' | 'closing')[], children: Node[]): Design =>
  ({ theme: 'night', tokens: {}, pages: roles.map((role, i) => ({ id: `p${i + 1}`, role, background: [], root: { id: `r${i}`, tag: 'div', name: 'Page', style: {}, children } })) }) as unknown as Design;
const applied = (role: 'cover' | 'content' | 'closing', ...nodes: Node[]) => { const r = applyStyleSheet(design([role], nodes), sheet); return { ...r, nodes: (r.design.pages[0]!.root as unknown as Styled).children }; };

describe('what code sets on every slide', () => {
  test('the size and font of a text follow its job; the cover title has its own size, a closing may choose', () => {
    const size = (role: 'cover' | 'content' | 'closing', n: Node) => applied(role, n).nodes[0]!.style['font-size'];
    expect(['cover', 'content', 'closing'].map((r) => size(r as 'cover', text('a', 'headline', { 'font-size': '130px' })))).toEqual(['140px', '90px', '140px']);
    expect(size('closing', text('a', 'headline', { 'font-size': '96px' }))).toBe('90px');
    expect(size('content', text('a', 'body', { 'font-size': '60px' }))).toBe('32px');
    expect(size('content', text('a', undefined, { 'font-size': '46px' }))).toBe('48px');
    const { nodes, changed } = applied('content', text('a', 'headline', { 'font-size': '96px', 'font-family': 'Comic Sans', 'font-weight': '900' }));
    expect(nodes[0]!.style).toMatchObject({ 'font-family': 'var(--font-heading)', 'font-weight': 'var(--weight-heading)' });
    expect(changed).toEqual([expect.stringContaining('96px is now 90px (title)')]);
  });

  test('a font of another job is kept only where it is allowed', () => {
    expect(applied('content', text('a', 'label', { 'font-family': 'var(--font-accent)' })).nodes[0]!.style['font-family']).toBe('var(--font-accent)');
    expect(applied('content', text('a', 'body', { 'font-family': 'var(--font-accent)' })).nodes[0]!.style['font-family']).toBe('var(--font-body)');
  });

  test('a size from the part around a text counts; decoration keeps its own', () => {
    const wrap = { id: 'w', tag: 'div', style: { 'font-size': '50px' }, children: [text('a', undefined)] } as unknown as Node;
    expect(applied('content', wrap).nodes[0]!.children[0]!.style['font-size']).toBe('48px');
    expect(applied('content', { ...text('a', 'decoration', { 'font-size': '700px' }) } as Node).nodes[0]!.style['font-size']).toBe('700px');
  });

  test('the lines of a title written as parts of one box are set as the title (paid run C2, look 3)', () => {
    const h1 = { id: 'h', tag: 'h1', role: 'headline', style: { 'font-size': '104px' }, children: [text('a', undefined), text('b', undefined)] } as unknown as Node;
    for (const line of applied('cover', h1).nodes[0]!.children) expect(line.style).toMatchObject({ 'font-size': '140px', 'font-family': 'var(--font-heading)', 'font-weight': 'var(--weight-heading)' });
    // A line with a job of its own keeps it.
    const mixed = { id: 'h', tag: 'div', role: 'headline', style: {}, children: [text('a', 'label')] } as unknown as Node;
    expect(applied('cover', mixed).nodes[0]!.children[0]!.style['font-size']).toBe('24px');
  });

  test('tones of the sheet stay, other colours become the nearest one, also in shadows and drawings', () => {
    expect(sheetTone('#FF8080', sheet.tokens)).toBe('#FF8080'); // the accent with white
    expect(sheetTone('#00FF00', sheet.tokens)).not.toBe('#00FF00');
    const { nodes, changed } = applied('content', { id: 's', tag: 'svg', style: { 'box-shadow': '0 0 8px rgba(0,255,0,0.4)' }, attrs: { fill: '#00FF00', stroke: 'var(--accent)' } } as unknown as Node);
    expect(nodes[0]!.attrs.fill).not.toBe('#00FF00');
    expect(nodes[0]!.attrs.stroke).toBe('var(--accent)');
    expect(nodes[0]!.style['box-shadow']).toMatch(/^0 0 8px rgba\(\d+,\d+,\d+,0\.4\)$/);
    expect(changed.join()).toContain('#00FF00 is not a colour of the sheet');
  });

  test('corners and lines: the sheet\'s value or a half; pills and thick shapes stay', () => {
    const { nodes } = applied('content', { id: 's', tag: 'div', style: { 'border-radius': '20px', border: '2px solid $ink' }, attrs: { 'stroke-width': '5' } } as unknown as Node, { id: 't', tag: 'div', style: { 'border-radius': '999px' }, attrs: { 'stroke-width': '80' } } as unknown as Node);
    expect(nodes[0]).toMatchObject({ style: { 'border-radius': '24px', border: '3px solid $ink' }, attrs: { 'stroke-width': '6' } });
    expect(nodes[1]).toMatchObject({ style: { 'border-radius': '999px' }, attrs: { 'stroke-width': '80' } });
  });

  test('applied twice it changes nothing more', () => {
    const once = applyStyleSheet(design(['content'], [text('a', 'headline', { 'font-size': '100px' }), text('b', 'body')]), sheet);
    const twice = applyStyleSheet(once.design, sheet);
    expect(twice).toEqual({ design: once.design, changed: [] });
    expect(once.design).toMatchObject({ theme: 'own-c1', fonts: { body: { family: 'Inter' } } });
  });
});

test('where the title stands: held on the slides between, free on the cover and the closing; a slide without one is named', () => {
  const head = (x: number, y: number) => ({ id: 'h', name: 'Title', kind: 'text', role: 'headline', box: { x, y, w: 600, h: 90 } }) as unknown as MeasuredNode;
  const m = (id: string, ...nodes: MeasuredNode[]) => ({ pageId: id, w: 1080, h: 1350, nodes, fontsReady: true }) as PageMeasurement;
  const d = design(['cover', 'content', 'content', 'content', 'closing'], []);
  const out = checkStyleSheet(d, { p1: m('p1', head(300, 700)), p2: m('p2', head(66, 100)), p3: m('p3', head(64, 130)), p4: m('p4', { ...head(64, 96), role: 'body' } as MeasuredNode), p5: m('p5', head(0, 0)) }, sheet);
  expect(out.map((i) => [i.pageId, i.check, i.severity])).toEqual([['p3', 'consistency', 'error'], ['p4', 'consistency', 'error']]);
  expect(out[0]!.message).toContain('The title stands at x 64, y 130');
  const centred = { ...sheet, title: { align: 'center' as const, top: 96 } };
  expect(checkStyleSheet(design(['cover', 'content'], []), { p2: m('p2', head(240, 96)) }, centred)).toEqual([]);
  expect(sheetTypeScale(sheet)).toMatchObject({ caption: 24, body: 32, h1: 90, hero: 140 });
});

test('labels in a drawing are large enough to read on a phone; the footer and source lines are smaller, whatever was asked', () => {
  const svg = (px: number) => ({ id: 'l', name: 'Causes', kind: 'text', inSvg: true, fontSizePx: px, box: { x: 100, y: 500, w: 90, h: 30 } }) as unknown as MeasuredNode;
  const measured = (n: MeasuredNode) => ({ p1: { pageId: 'p1', w: 1080, h: 1350, nodes: [n], fontsReady: true } as PageMeasurement });
  expect(checkStyleSheet(design(['cover'], []), measured(svg(18)), sheet)[0]!.message).toContain('come out at 18px; a label is at least 24px');
  expect(checkStyleSheet(design(['cover'], []), measured(svg(24)), sheet)).toEqual([]);
  const footer = { id: 'f', tag: 'div', name: 'Page footer', style: {}, children: [text('a', 'label', { 'font-size': '40px' }), text('b', 'number', { 'font-size': '42px' })] } as unknown as Node;
  expect(applied('content', footer).nodes[0]!.children.map((c) => c.style['font-size'])).toEqual(['26px', '26px']);
  expect(applied('content', text('s', 'source')).nodes[0]!.style['font-size']).toBe('26px');
});

describe('the same slides in a new style sheet', () => {
  const box = (style: Record<string, string>) => ({ id: 'b', tag: 'div', style, children: [] }) as unknown as Node;
  const restyled = (to: Partial<StyleSheet>, ...nodes: Node[]) => (restyleDesign(design(['content'], nodes), sheet, { ...sheet, ...to } as StyleSheet).pages[0]!.root as unknown as Styled).children;

  test('sizes, lines and corners that were the sheet\'s follow; what was drawn differently on purpose stays', () => {
    const [title, own, deco] = restyled({ sizes: { ...sheet.sizes, title: 70 } }, text('a', 'headline', { 'font-size': '90px' }), text('c', 'body', { 'font-size': '32px' }), text('d', 'decoration', { 'font-size': '700px' }));
    expect([title, own, deco].map((n) => n!.style['font-size'])).toEqual(['70px', '32px', '700px']);
    const boxes = restyled({ corner: 0, line: 2 }, box({ 'border-radius': '24px', 'border-top': '6px solid var(--ink)' }), box({ 'border-radius': '50%' }));
    expect(boxes.map((n) => n.style['border-radius'])).toEqual(['0px', '50%']);
    expect(boxes[0]!.style['border-top']).toBe('2px solid var(--ink)');
  });

  test('a mixed shade keeps its place between the colours; from dark to light, black and white change places', () => {
    const tokens = { ...sheet.tokens, bg: '#FFFFFF', ink: '#000000' } as StyleSheet['tokens'];
    expect(turnsOver(sheet.tokens, tokens)).toBe(true);
    expect(turnsOver(sheet.tokens, sheet.tokens)).toBe(false);
    const [accent, ground] = restyled({ tokens: { ...tokens, accent: '#00AA00' } }, box({ background: '#FF0000' }), box({ background: '#101010' }));
    expect(accent!.style.background!.toUpperCase()).toMatch(/00AA00|VAR\(--ACCENT\)/);
    expect(ground!.style.background!.toUpperCase()).toMatch(/FFFFFF|VAR\(--BG\)/);
  });
});
