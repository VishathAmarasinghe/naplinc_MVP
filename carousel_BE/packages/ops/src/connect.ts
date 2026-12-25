import {
  FONT_ROLES, hexToRgb, isHex, pageFonts, pageTokens, walkNodes,
  type BackgroundLayer, type Color, type Design, type ElementNode, type Filling, type Hex, type IconNode, type ImageNode, type Node, type Operation, type Page, type Run, type StyleSheet,
} from '@vb/schema';
import { deepEqual } from './inverse.ts';
import { sheetSizesAfter } from './same.ts';

/**
 * Colours and fonts written as fixed values that are exactly those of the palette get their name instead, so that the
 * slide follows the palette from now on. What has a colour of its own keeps it.
 */

type Tokens = Record<string, Hex>;
type Use = 'words' | 'ground' | 'line';
/** Several names can have the same colour (white text on the accent, and a white background): the use decides. */
const ORDER: Record<Use, string[]> = {
  words: ['ink', 'ink-muted', 'on-accent', 'on-accent2', 'accent', 'accent2', 'bg', 'panel'],
  ground: ['bg', 'panel', 'accent', 'accent2', 'ink', 'ink-muted', 'on-accent', 'on-accent2'],
  line: ['accent', 'accent2', 'ink', 'ink-muted', 'panel', 'bg', 'on-accent', 'on-accent2'],
};
function nameOf(hex: string, tokens: Tokens, use: Use): string | null {
  const want = hex.toUpperCase();
  return [...ORDER[use], ...Object.keys(tokens)].find((t) => tokens[t]?.toUpperCase() === want) ?? null;
}
const HEX = /#[0-9a-f]{6}\b/gi;
const useOf = (prop: string, words: boolean): Use => (prop === 'color' || (prop === 'fill' && words) ? 'words' : /^(background|fill|stop-color)/.test(prop) ? 'ground' : 'line');

/** How far, in RGB, the ground of a slide may be from a colour of the palette and still be meant as it: a shade lighter for one slide. */
const GROUND_NEAR = 26;
function groundName(hex: Hex, tokens: Tokens): string | null {
  const exact = nameOf(hex, tokens, 'ground');
  if (exact) return exact;
  const c = hexToRgb(hex);
  const far = (t: string) => { const o = hexToRgb(tokens[t]!); return Math.hypot(c.r - o.r, c.g - o.g, c.b - o.b); };
  const best = ['bg', 'panel'].filter((t) => tokens[t]).sort((a, b) => far(a) - far(b))[0];
  return best && far(best) <= GROUND_NEAR ? best : null;
}
const named = (color: Color, tokens: Tokens, use: Use): Color => { const t = isHex(color) ? nameOf(color, tokens, use) : null; return t ? `$${t}` : color; };

function layerNamed<T extends BackgroundLayer | Filling>(layer: T, tokens: Tokens, page: boolean): T {
  const color = (c: Color): Color => { const t = isHex(c) ? (page ? groundName(c, tokens) : nameOf(c, tokens, 'ground')) : null; return t ? `$${t}` : c; };
  if (layer.type === 'gradient') return { ...layer, from: color(layer.from), to: color(layer.to), ...(layer.via ? { via: layer.via.map((s) => ({ ...s, color: color(s.color) })) } : {}) };
  if (layer.type === 'image') return layer;
  return { ...layer, color: layer.type === 'solid' ? color(layer.color) : named(layer.color, tokens, 'line') };
}
export const connectLayers = (layers: BackgroundLayer[], tokens: Tokens): BackgroundLayer[] => layers.map((l) => layerNamed(l, tokens, true));

/** Every change that connects one slide. As plain operations, so that they can be counted and taken back. */
export function connectOps(design: Design, page: Page): Operation[] {
  const tokens = pageTokens(design, page);
  const fonts = pageFonts(design, page);
  const ops: Operation[] = [];
  const set = (id: string, path: string, value: unknown) => ops.push({ op: 'set', id, path, value });
  const visit = (node: Node) => {
    const n = node as ElementNode;
    const words = !!n.runs?.length;
    for (const [group, values] of [['style', n.style], ['attrs', n.attrs]] as const) {
      for (const [prop, value] of Object.entries(values ?? {})) {
        if (prop === 'font-family') {
          const family = /^\s*['"]?([^'",]+)/.exec(value)?.[1]?.trim();
          const role = family && !value.includes('var(') ? FONT_ROLES.find((r) => fonts?.[r]?.family === family) : undefined;
          if (role) set(n.id, `${group}.${prop}`, `var(--font-${role})`);
          continue;
        }
        const next = value.replace(HEX, (m) => { const t = nameOf(m, tokens, useOf(prop, words)); return t ? `var(--${t})` : m; });
        if (next !== value) set(n.id, `${group}.${prop}`, next);
      }
    }
    if (n.filling) { const f = layerNamed(n.filling, tokens, false); if (!deepEqual(f, n.filling)) set(n.id, 'filling', f); }
    if (n.effect && 'color' in n.effect) { const c = named(n.effect.color, tokens, 'line'); if (c !== n.effect.color) set(n.id, 'effect', { ...n.effect, color: c }); }
    if (n.runs) {
      const runs = n.runs.map((r): Run => ({
        ...r, ...(r.color ? { color: named(r.color, tokens, 'words') } : {}), ...(r.highlight ? { highlight: { ...r.highlight, color: named(r.highlight.color, tokens, 'line') } } : {}),
      }));
      if (!deepEqual(runs, n.runs)) ops.push({ op: 'setRuns', id: n.id, runs, counted: true });
    }
    if (node.type === 'icon') { const c = named((node as IconNode).color, tokens, 'line'); if (c !== (node as IconNode).color) set(node.id, 'color', c); }
    if (node.type === 'image') {
      const { tint, fade } = node as ImageNode;
      if (tint) { const c = named(tint.color, tokens, 'line'); if (c !== tint.color) set(node.id, 'tint', { ...tint, color: c }); }
      if (fade) { const c = named(fade.to, tokens, 'ground'); if (c !== fade.to) set(node.id, 'fade', { ...fade, to: c }); }
    }
  };
  for (const n of walkNodes(page.root)) visit(n);
  const layers = connectLayers(page.background, tokens);
  if (!deepEqual(layers, page.background)) ops.push({ op: 'setBackground', pageId: page.id, layers });
  return ops;
}

/** Colours that still do not follow the palette, with the number of places that have them. */
export function fixedColors(design: Design): { color: Hex; count: number }[] {
  const count = new Map<Hex, number>();
  for (const page of design.pages) {
    const tokens = pageTokens(design, page);
    const text = JSON.stringify([page.background, [...walkNodes(page.root)].map((n) => { const e = n as ElementNode & { color?: string; tint?: unknown; fade?: unknown }; return [e.style, e.attrs, e.runs?.map((r) => [r.color, r.highlight?.color]), e.filling, e.effect, e.color, e.tint, e.fade]; })]);
    for (const [m] of text.matchAll(HEX)) { const c = m.toUpperCase() as Hex; if (!nameOf(c, tokens, 'ground')) count.set(c, (count.get(c) ?? 0) + 1); }
  }
  return [...count].map(([color, n]) => ({ color, count: n })).sort((a, b) => b.count - a.count);
}

/** One fixed colour everywhere in the carousel, replaced by another or by the name of one. */
export function recolorOps(design: Design, from: Hex, to: Color): Operation[] {
  const re = new RegExp(`${from}\\b`, 'gi');
  const css = to.startsWith('$') ? `var(--${to.slice(1)})` : to;
  const deep = <T>(v: T): T => (typeof v === 'string' ? (v.toUpperCase() === from.toUpperCase() ? to : v) as T : Array.isArray(v) ? v.map(deep) as T : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'text' ? x : deep(x)])) as T : v);
  return design.pages.flatMap((page): Operation[] => [
    ...[...walkNodes(page.root)].flatMap((node): Operation[] => {
      const n = node as ElementNode & Record<string, unknown>;
      const out: Operation[] = [];
      for (const group of ['style', 'attrs'] as const) for (const [k, v] of Object.entries(n[group] ?? {})) { const next = v.replace(re, css); if (next !== v) out.push({ op: 'set', id: n.id, path: `${group}.${k}`, value: next }); }
      for (const k of ['filling', 'effect', 'color', 'tint', 'fade']) if (n[k] !== undefined && !(node.type === 'block')) { const next = deep(n[k]); if (!deepEqual(next, n[k])) out.push({ op: 'set', id: n.id, path: k, value: next }); }
      if (n.runs) { const next = deep(n.runs); if (!deepEqual(next, n.runs)) out.push({ op: 'setRuns', id: n.id, runs: next, counted: true }); }
      return out;
    }),
    ...(deepEqual(deep(page.background), page.background) ? [] : [{ op: 'setBackground' as const, pageId: page.id, layers: deep(page.background) }]),
  ]);
}

/**
 * The style sheet after the user changed the look by hand, or null when nothing in it changes: its colours, its fonts, and
 * a background when every slide that had it now has the same other one. The agents read it before they draw.
 */
export function sheetAfter(sheet: StyleSheet, before: Design, after: Design): StyleSheet | null {
  const fonts = { ...sheet.fonts, ...after.fonts };
  const backgrounds = sheet.backgrounds.map((b) => {
    const now = before.pages.filter((p) => deepEqual(p.background, b.layers)).flatMap((p) => { const x = after.pages.find((q) => q.id === p.id); return x ? [x.background] : []; });
    const [first, ...rest] = now;
    // A picture belongs to one slide, not to the ground all of them share.
    return first?.length && !first.some((l) => l.type === 'image') && rest.every((l) => deepEqual(l, first)) ? { ...b, layers: first } : b;
  });
  const next: StyleSheet = { ...sheet, theme: after.theme, tokens: after.tokens, fonts, backgrounds, ...sheetSizesAfter(sheet, before, after) };
  return deepEqual(next, sheet) ? null : next;
}
