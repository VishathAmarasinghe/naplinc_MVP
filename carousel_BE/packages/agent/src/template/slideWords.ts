import { isPageNumber, isStepNumber, scaleNode, scaleProblem, type Step } from '@vb/ops';
import { CANVAS, isGroundDrawing, MIN_BODY_PX, PAGE_FOOTER_NAME, walkNodes, type ElementNode, type MeasuredNode, type Node, type Page, type PageMeasurement, type Run, type SlidePlace } from '@vb/schema';
import type { Piece, SlideWords, Unit } from '@vb/templates';

/** A slide that exists, read as what it says and what it shows, so that both can go into another layout. */

type Box = MeasuredNode['box'];
export type SourceText = { id: string; name: string; role: string | undefined; text: string; runs: Run[]; lines: string[]; locked: boolean };
/** Drawings, pictures and charts with the words that stand on them, as one part of its own size. */
export type Picture = { node: ElementNode; w: number; h: number; textIds: string[] };
export type SlideSource = {
  words: SlideWords; texts: Map<string, SourceText>;
  picture: Picture | null;
  /** Why the slide cannot be taken apart: it keeps its layout. */
  whole?: string;
  /** Parts that go on over several slides: they stay as they are. */
  kept: ElementNode[];
  /** So many small drawings of the old layout go with it. */
  dropped: number;
};

/** Smaller than this (in px²), a drawing is a sign beside words and not a picture. Decorations count only when they are large. */
const PICTURE = { drawing: 25_000, decoration: 60_000 } as const;
/** So near to a drawing (in px), a label belongs to it. */
const NEAR = 90;
const element = (n: Node) => n as unknown as ElementNode;
const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
const area = (b: Box) => b.w * b.h;
const union = (a: Box, b: Box): Box => { const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]; return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const kids = (n: Node): Node[] => (element(n).children ?? []);
const isSvg = (n: Node) => element(n).tag === 'svg';

export type SlideAt = {
  /** Made from a template: its boxes hold words in their places. On a slide drawn by an agent a box with words is a part of the drawing. */
  filled: boolean;
  index: number; total: number; place: SlidePlace; step: Step | null; /** Parts that show whose carousel it is. */ brand: ReadonlySet<string>;
};

export function readSlide(page: Page, measured: PageMeasurement, at: SlideAt): SlideSource {
  const boxes = new Map(measured.nodes.map((n) => [n.id, n.box]));
  const texts: (SourceText & { box: Box })[] = [];
  const pictures: { node: Node; box: Box }[] = [];
  let dropped = 0;
  const skip = (n: Node) => !!n.hidden || !!n.brand || at.brand.has(n.id) || n.role === 'brand' || n.name === PAGE_FOOTER_NAME || n.name === 'Footer';
  const read = (n: ElementNode, parts: ElementNode[]) => {
    const runs = parts.flatMap((p, i) => [...(i ? [{ text: ' ' }] : []), ...(p.runs ?? [])]);
    const raw = runs.map((r) => r.text).join('');
    if (!flat(raw)) return;
    texts.push({ id: n.id, name: n.name ?? '', role: n.role, text: flat(raw), runs, lines: n.list ? raw.split(/\r?\n/).map(flat).filter(Boolean) : [], locked: parts.some((p) => !!p.locked?.includes('runs')), box: boxes.get(n.id) ?? { x: 0, y: 0, w: 0, h: 0 } });
  };
  const visit = (n: Node): void => {
    if (skip(n)) return;
    const box = boxes.get(n.id);
    const picture = isSvg(n) || n.type === 'image' || n.type === 'icon' || n.type === 'block';
    if (picture) {
      if (isGroundDrawing(n) || n.link || !box) return;
      const large = n.type === 'block' || area(box) >= (n.role === 'decoration' ? PICTURE.decoration : PICTURE.drawing);
      if (large) pictures.push({ node: n, box });
      else if (n.role !== 'decoration') { if (kids(n).some(hasWords)) pictures.push({ node: n, box }); else dropped++; }
      return;
    }
    const el = n as ElementNode;
    if (el.role === 'decoration') return;
    if (!at.filled && box && isCard(el, box, page) && hasWords(el)) pictures.push({ node: el, box });
    if (el.runs) { read(el, [el]); return; }
    // A title in several parts is one text.
    if (el.role === 'headline' && el.children?.length) { read(el, leavesOf(el)); return; }
    kids(el).forEach(visit);
  };
  kids(page.root).forEach(visit);

  const kept = kids(page.root).filter((n): n is ElementNode => (!!n.link || !!n.over) && !n.brand && !(n as ElementNode).runs);
  const out: SlideSource = { words: { labels: [], units: [] }, texts: new Map(texts.map(({ box: _box, ...t }) => [t.id, t])), picture: null, kept, dropped };
  let loose = texts;
  if (pictures.length) {
    let box = pictures.map((p) => p.box).reduce(union);
    const head = texts.find((t) => t.role === 'headline');
    // Small words close to a drawing name its parts; the title and what is above it do not.
    const near = (t: (typeof texts)[number]) => SMALL.has(t.role ?? '') && t.text.length <= LABEL_MAX && (!head || t.box.y >= head.box.y + head.box.h - 4)
      && !(at.step && isStepNumber(t.text, at.step)) && shared(t.box, { x: box.x - NEAR, y: box.y - NEAR, w: box.w + 2 * NEAR, h: box.h + 2 * NEAR }) >= area(t.box) * 0.6;
    const on = texts.filter((t) => area(t.box) > 0 && (shared(t.box, box) >= area(t.box) * 0.6 || near(t)));
    if (on.some((t) => t.role === 'headline')) out.whole = 'its words stand on its drawing';
    else {
      box = [box, ...on.map((t) => t.box)].reduce(union);
      const node = pictureNode(page.root, new Set([...pictures.map((p) => p.node.id), ...on.map((t) => t.id)]), boxes, box);
      if (typeof node === 'string') out.whole = node;
      else { out.picture = { node, w: box.w, h: box.h, textIds: on.map((t) => t.id) }; loose = texts.filter((t) => !on.includes(t)); }
    }
  }
  out.words = wordsOf(loose, at);
  return out;
}

/** A box that can be seen, with room for words in it, and not the ground of the whole slide. */
function isCard(n: ElementNode, box: Box, page: Page): boolean {
  const { style = {} } = n;
  const seen = [style.background, style['background-color'], style.border].some((v) => v && !/^(?:none|transparent)$/.test(v)) || !!n.filling;
  return seen && !!n.children?.length && area(box) >= PICTURE.drawing && area(box) < CANVAS.w * CANVAS.h * 0.7 && n.id !== page.root.id;
}
const hasWords = (n: Node): boolean => !!(n as ElementNode).runs?.some((r) => r.text.trim()) || kids(n).some(hasWords);
const leavesOf = (n: ElementNode): ElementNode[] => (n.runs ? [n] : kids(n).flatMap((c) => leavesOf(c as ElementNode)));

// ── The words by their job ───────────────────────────────────────────────────────────────────────────────────────

const SMALL = new Set(['label', 'caption', 'number']);
const LABEL_MAX = 32;
const ACTION = /\bcta\b|call to action|^action text$|button|^next .*action$/i;
const piece = (t: Pick<SourceText, 'id' | 'text'>): Piece => ({ ids: [t.id], text: t.text });

function wordsOf(texts: SourceText[], at: SlideAt): SlideWords {
  const out: SlideWords = { labels: [], units: [] };
  const step = at.step;
  const rest = texts.filter((t) => {
    if (step && isStepNumber(t.text, step)) { (out.step ??= { ...step, said: [] }).said.push(piece(t)); return false; }
    // The number of the slide itself is no word: code counts it.
    return !(SMALL.has(t.role ?? '') && isPageNumber(t.text, { index: at.index, total: at.total }));
  });
  if (step) out.step ??= { ...step, said: [] };
  const heads = rest.filter((t) => t.role === 'headline');
  const head = heads.length ? heads : rest.filter((t) => t.role === 'title').slice(0, 1);
  if (head.length) out.head = { ids: head.map((t) => t.id), text: head.map((t) => t.text).join(' ') };
  const from = head.length ? rest.indexOf(head[0]!) : -1;
  const small = (t: SourceText) => (SMALL.has(t.role ?? '') || !t.role) && t.text.length <= LABEL_MAX;
  const others = rest.filter((t) => !head.includes(t));
  for (let i = 0; i < others.length; i++) {
    const [t, next] = [others[i]!, others[i + 1]];
    if (t.role === 'source') { if (out.source) out.units.push({ text: piece(t) }); else out.source = piece(t); continue; }
    if (at.place === 'end' && !out.action && ACTION.test(t.name)) { out.action = piece(t); continue; }
    if (t.lines.length > 1) { out.units.push(...t.lines.map((text, k): Unit => ({ text: { ids: [`${t.id}#${k}`], text } }))); continue; }
    if (small(t) && rest.indexOf(t) < from) { out.labels.push(piece(t)); continue; }
    // A short line over a longer one names it.
    const names = (small(t) || t.role === 'title' || t.role === 'subtitle') && next && !small(next) && next.role !== 'title' && next.role !== 'subtitle' && next.role !== 'source' && next.lines.length < 2;
    if (names) { out.units.push({ title: piece(t), text: piece(next) }); i++; } else out.units.push({ text: piece(t) });
  }
  return out;
}

// ── The picture as one part ──────────────────────────────────────────────────────────────────────────────────────

/** What a part takes over from the boxes around it: it has to bring it along. */
const INHERITED = ['color', 'font-size', 'font-family', 'font-weight', 'line-height', 'text-align', 'letter-spacing', 'text-transform', 'font-style', 'white-space'];
const px = (v: string | undefined) => (v && /^-?[\d.]+(?:px)?$/.test(v) ? Number.parseFloat(v) : null);

/** The size of a turned part without its turning. */
function straight(box: Box, n: ElementNode): { w: number; h: number } | null {
  const [w, h] = [px(n.style?.width ?? n.attrs?.width), px(n.style?.height ?? n.attrs?.height)];
  if (w && h) return { w, h };
  const turn = /^\s*rotate\((-?[\d.]+)deg\)\s*$/.exec(n.style?.transform ?? 'rotate(0deg)');
  if (!turn) return null;
  const by = ((Number(turn[1]) + (n.angle ?? 0)) * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(by)), Math.abs(Math.sin(by))];
  // Near 45° many sizes have the same box.
  return c * c - s * s < 0.3 ? null : { w: (box.w * c - box.h * s) / (c * c - s * s), h: (box.h * c - box.w * s) / (c * c - s * s) };
}
const near = (v: number) => Math.round(v * 10) / 10 + 0;

/** Everything of the picture in a box of its size, each part where it stood; or why that cannot be done. */
function pictureNode(root: ElementNode, ids: ReadonlySet<string>, boxes: Map<string, Box>, around: Box): ElementNode | string {
  /** Its drawings and words belong to the picture, all of them. */
  const inside = (n: Node): 'all' | 'some' | 'none' | 'empty' => {
    if (ids.has(n.id)) return 'all';
    if (n.hidden || isSvg(n) || n.type === 'spacer') return 'empty';
    if ((n as ElementNode).runs || n.type) return hasWords(n) || n.type ? 'none' : 'empty';
    const all = kids(n).map(inside).filter((x) => x !== 'empty');
    return !all.length ? 'empty' : all.every((x) => x === 'all') ? 'all' : all.every((x) => x === 'none') ? 'none' : 'some';
  };
  const found: { node: Node; up: ElementNode[] }[] = [];
  const visit = (n: Node, up: ElementNode[]): void => {
    const how = inside(n);
    if (how === 'all') found.push({ node: n, up }); // with the card it lies on
    else if (how === 'some') kids(n).forEach((c) => visit(c, [n as ElementNode, ...up]));
  };
  kids(root).forEach((c) => visit(c, [root]));
  const children: Node[] = [];
  for (const { node, up } of found) {
    const box = boxes.get(node.id);
    if (!box) return 'its drawing could not be measured';
    if (scaleProblem(node)) return 'its chart has a size of its own';
    const el = element(structuredClone(node));
    const { style = {} } = el;
    const turned = !!el.angle || /rotate|matrix|skew/.test(style.transform ?? '');
    // Turned, the box around it is larger than the part itself.
    const size = turned ? straight(box, el) : box;
    if (!size) return 'its drawing is turned';
    const { w, h } = size;
    const inherited = Object.fromEntries(INHERITED.flatMap((k) => { const v = style[k] === undefined ? up.find((u) => u.style?.[k] !== undefined)?.style?.[k] : undefined; return v === undefined ? [] : [[k, v]]; }));
    const left = near(box.x + box.w / 2 - w / 2 - around.x);
    const top = near(box.y + box.h / 2 - h / 2 - around.y);
    delete el.move; delete el.position; delete el.link; delete el.group; delete el.over;
    if (node.type === 'image' || node.type === 'icon') {
      children.push({ id: `${node.id}box`, tag: 'div', style: { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${near(w)}px`, height: `${near(h)}px` }, children: [el] });
      continue;
    }
    const { margin: _m, 'margin-top': _t, 'margin-left': _l, 'margin-right': _r, 'margin-bottom': _b, right: _right, bottom: _bottom, inset: _i, flex: _f, transform, ...rest } = { ...inherited, ...style };
    el.style = {
      ...rest, ...(turned && transform ? { transform } : {}), position: 'absolute', left: `${left}px`, top: `${top}px`,
      // A text keeps its lines: a hair more room than it took, and its height by itself.
      width: `${Math.ceil(w) + (el.runs ? 2 : 0)}px`, ...(el.runs ? {} : { height: `${near(h)}px` }), 'max-width': 'none',
    };
    children.push(el);
  }
  return { id: 'picture', tag: 'div', name: 'Picture', style: { position: 'relative', width: `${near(around.w)}px`, height: `${near(around.h)}px`, 'flex-shrink': '0' }, children };
}

/** The picture at another size. Words in it that would get too small to read stop at the smallest size that is allowed. */
export function pictureAt(p: Picture, by: number): ElementNode {
  const node = scaleNode(structuredClone(p.node), by);
  if (by >= 1) return node;
  const [was, now] = [[...walkNodes(p.node)], [...walkNodes(node)]].map((all) => all.map(element)) as [ElementNode[], ElementNode[]];
  now.forEach((n, i) => {
    const [from, to] = [px(was[i]!.style?.['font-size']), px(n.style?.['font-size'])];
    if (from && to && n.tag !== 'text' && n.tag !== 'tspan') n.style = { ...n.style, 'font-size': `${near(Math.max(to, Math.min(from, MIN_BODY_PX)))}px` };
  });
  return node;
}
