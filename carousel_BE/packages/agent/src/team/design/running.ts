import { createIdGen } from '@vb/converter';
import { decorationNode } from '@vb/ops';
import { CANVAS, DECORATIONS, RUNNING_LINK, RUNNING_SIZE, type Color, type Design, type ElementNode, type Node, type Page, type Running, type StyleSheet, type StyleLlm } from '@vb/schema';

/**
 * The part that runs through all slides (docs/carousel-frontend-plan.md 5.10 C). Three designers draw at once, so it is
 * planned once in the style sheet and put on every slide by code. To the user it is one part: its copies are linked.
 */

const NAME = 'Running part';
/** The half that comes in from the slide before, while a slide is drawn alone. In the carousel the renderer draws it. */
const GUEST = 'Running part from the slide before';
const isGuest = (n: Node) => n.name === GUEST;
const isRunning = (n: Node) => n.link === RUNNING_LINK || isGuest(n);

/** Under everything that stands on the slide. The root holds its parts together, or it would lie under the background too. */
const BEHIND = { 'z-index': '-1' };
const holding = (page: Page): Page => (page.root.style?.['z-index'] === undefined ? { ...page, root: { ...page.root, style: { ...page.root.style, 'z-index': '0' } } } : page);

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** What the designer planned as something that can be drawn, and what was wrong with it. */
export function runningOf(raw: StyleLlm['running'], problems: string[]): Running | undefined {
  if (!raw) return undefined;
  const d = raw.kind === 'edge' ? DECORATIONS.find((x) => x.slug === raw.decoration.trim().toLowerCase()) : undefined;
  if (raw.kind === 'edge' && !d) { problems.push(`running: there is no decoration "${raw.decoration}"`); return undefined; }
  const [lo, hi] = RUNNING_SIZE[raw.kind];
  if (raw.size < lo || raw.size > hi) problems.push(`running.size: ${raw.size} is outside ${lo} to ${hi} for "${raw.kind}"`);
  return { kind: raw.kind, decoration: d?.slug ?? '', color: raw.color, opacity: clamp(raw.opacity, 0.05, 1), y: Math.round(clamp(raw.y, 0, CANVAS.h)), size: Math.round(clamp(raw.size, lo, hi)) };
}

const WAVES = 3;
function band(r: Running, line: number, id: string): ElementNode {
  const color = `$${r.color}` as Color;
  const at = { position: 'absolute', left: '0px', top: `${Math.round(r.y - r.size / 2)}px`, width: `${CANVAS.w}px`, height: `${r.size}px`, opacity: String(r.opacity), ...BEHIND };
  const base = { id, name: NAME, role: 'decoration' as const, link: RUNNING_LINK };
  if (r.kind === 'line') return { ...base, tag: 'div', style: { ...at, background: color } };
  // Whole waves, begun one before the slide: it leaves a slide at the height and in the direction it enters the next.
  const [half, middle, width] = [CANVAS.w / WAVES / 2, r.size / 2, line * 2];
  const d = `M${-2 * half} ${middle}Q${-1.5 * half} ${width - middle} ${-half} ${middle}${Array.from({ length: 2 * WAVES + 3 }, (_, i) => `T${i * half} ${middle}`).join('')}`;
  return {
    ...base, tag: 'svg', attrs: { viewBox: `0 0 ${CANVAS.w} ${r.size}` }, style: { ...at, overflow: 'visible' },
    children: [{ id: `${id}n1`, tag: 'path', attrs: { d, fill: 'none', stroke: color, 'stroke-width': String(width) } }],
  };
}

function edge(r: Running, id: string, side: 'out' | 'in'): ElementNode {
  const d = DECORATIONS.find((x) => x.slug === r.decoration)!;
  const [w, h] = [r.size, Math.round((r.size * d.h) / d.w)];
  const n = decorationNode(d, id, { x: Math.round((side === 'out' ? CANVAS.w : 0) - w / 2), y: Math.round(r.y - h / 2), w, h });
  const paint = (v: string) => (v === '$accent' ? `$${r.color}` : v);
  return {
    ...n, name: side === 'out' ? NAME : GUEST, ...(side === 'out' ? { link: RUNNING_LINK } : {}), style: { ...n.style, opacity: String(r.opacity), ...BEHIND },
    children: n.children!.map((c) => ({ ...c, attrs: Object.fromEntries(Object.entries((c as ElementNode).attrs!).map(([k, v]) => [k, paint(v)])) }) as ElementNode),
  };
}

const withKids = (page: Page, children: Node[]): Page => ({ ...page, root: { ...page.root, children } });

export const withoutRunning = (page: Page): Page => ((page.root.children ?? []).some(isRunning) ? withKids(page, page.root.children!.filter((n) => !isRunning(n))) : page);
export const addRunning = (page: Page, parts: Node[]): Page => (parts.length ? withKids(holding(page), [...parts, ...(page.root.children ?? [])]) : page);

/** One slide, drawn alone, with the part under everything else. Whatever stood for it before is replaced. */
export function stampRunning(design: Design, sheet: StyleSheet, at: { index: number; total: number }): Design {
  const page = design.pages[0]!;
  const r = sheet.running;
  if (!r) return { ...design, pages: [withoutRunning(page)] };
  const ids = createIdGen(design.nextId);
  const own: Node[] = r.kind !== 'edge' ? [band(r, sheet.line, ids.next('n'))]
    : [...(at.index > 0 ? [edge(r, ids.next('n'), 'in')] : []), ...(at.index < at.total - 1 ? [edge(r, ids.next('n'), 'out')] : [])];
  return { ...design, nextId: ids.peek(), pages: [addRunning(withoutRunning(page), own)] };
}

/** The slides put together: a part that goes over the edge stands on one slide only, and the renderer draws the rest. */
export const joinRunning = (pages: Page[]): Page[] => pages.map((p) => {
  const kids = p.root.children ?? [];
  if (!kids.some(isRunning)) return p;
  return withKids(p, kids.filter((n) => !isGuest(n)).map((n) => (isRunning(n) && Number.parseFloat((n as ElementNode).style?.left ?? '0') > 0 ? { ...n, over: true } : n)));
});

/** What runs through a finished carousel, for one more slide between two others. */
export function runningFrom(page: Page | undefined, next: () => string): Node[] {
  return (page?.root.children ?? []).filter((n) => n.link === RUNNING_LINK).map((n) => {
    const id = next();
    return { ...n, id, ...((n as ElementNode).children ? { children: (n as ElementNode).children!.map((c, i) => ({ ...c, id: `${id}n${i + 1}` })) } : {}) } as Node;
  });
}

/** What the designers read about it. */
export function runningText(r: Running): string {
  const half = r.size / 2;
  const what = r.kind === 'edge' ? `the decoration "${r.decoration}", ${r.size}px wide, half on each slide and half on the next: on this slide it covers x ${Math.round(CANVAS.w - half)} to ${CANVAS.w}, and x 0 to ${Math.round(half)} for the one that comes in` : `a ${r.kind} from edge to edge, y ${Math.round(r.y - half)} to ${Math.round(r.y + half)}`;
  return `Runs through all slides: ${what}, its middle at y ${r.y}, in ${r.color}, opacity ${r.opacity}. Code puts it on every slide, under everything else: never draw it, and plan so that no words stand on it unless they read well there.`;
}
