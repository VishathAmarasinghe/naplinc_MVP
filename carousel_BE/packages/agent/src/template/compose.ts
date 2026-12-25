import { findNode, isElement } from '@vb/ops';
import { walkNodes, type CheckItem, type Design, type ElementNode, type Node, type Page, type PageMeasurement, type Run } from '@vb/schema';
import type { Match, Piece } from '@vb/templates';
import { pictureAt, type SlideSource } from './slideWords.ts';

/** One slide made from a template's layout and somebody's words, and how it is made to fit. */

const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
/** Which texts a piece was made of: what the user is asked about. */
export const pieceId = (p: Piece): string => p.ids.join('+');

export type Composed = {
  page: Page; layout: string;
  /** Texts of the user on the new slide, by the id of the part they are in now. */
  where: Map<string, Piece[]>;
  /** Longer than their place, or put where no place was: they get smaller first. */
  first: Set<string>; extra: Piece[];
  picture: string | null;
};

const parents = (root: ElementNode, id: string): ElementNode[] => {
  for (const c of root.children ?? []) {
    if (c.id === id) return [root];
    if (isElement(c)) { const up = parents(c, id); if (up.length) return [...up, root]; }
  }
  return [];
};
const put = (list: Node[], after: Node, n: Node) => { list.splice(list.indexOf(after) + 1, 0, n); };

/** The words in the look of their new place: emphasis stays, colours and sizes are the template's. */
export function runsFor(text: string, pieces: Piece[], source: SlideSource, accent: boolean): Run[] | null {
  const from = pieces.length === 1 && pieces[0]!.ids.length === 1 ? source.texts.get(pieces[0]!.ids[0]!) : undefined;
  if (!from || from.text !== text || from.lines.length || from.runs.length < 2) return null;
  // Spaces and line ends as on one line, without losing where one run ends and the next begins.
  let open = true;
  const runs = from.runs.map((r): Run => {
    let t = r.text.replace(/\s+/g, ' ');
    if (open) t = t.trimStart();
    if (t) open = t.endsWith(' ');
    return { text: t, ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}), ...(r.underline ? { underline: true } : {}), ...(r.strike ? { strike: true } : {}), ...(accent && r.mark === 'accent' ? { mark: 'accent' as const } : {}) };
  }).filter((r) => r.text);
  const last = runs.at(-1);
  if (last) last.text = last.text.trimEnd();
  return flat(runs.map((r) => r.text).join('')) === text ? runs : null;
}

/** Whether words in the accent colour can be seen here: not on a button or a card in a strong colour. */
const showsAccent = (n: ElementNode, up: ElementNode[]): boolean => /ink(?:-muted)?\)?$/.test(n.style?.color ?? '') && !/on-accent/.test(n.style?.color ?? '') && !up.some((x) => /accent|ink/.test(`${x.style?.background ?? ''} ${x.style?.['background-color'] ?? ''}`));

const GAP = 28;
/** Puts what the layout has no place for below its words, in their look, and the picture below that. */
export function compose(page: Page, match: Match, source: SlideSource, opts: { picture: boolean; /** The accent colour reads on the ground of the template. */ accent: boolean; /** The start of the ids of what is added. */ as: string }): Composed {
  const nodes = () => [...walkNodes(page.root)] as ElementNode[];
  const at = (slot: string) => nodes().find((n) => n.name === slot && n.runs);
  // The drawing of the sample says something about the sample. One that lies behind the slide is the template's ground.
  const sample = nodes().find((n) => n.name === 'Drawing' && n.style?.position !== 'absolute');
  if (sample) { const up = parents(page.root, sample.id)[0]!; up.children = up.children!.filter((c) => c !== sample); }

  const out: Composed = { page, layout: match.slideId, where: new Map(), first: new Set(), extra: match.left, picture: null };
  let anchor: ElementNode | undefined;
  let body: ElementNode | undefined;
  for (const x of match.placed) {
    const node = at(x.slot);
    if (!node) continue;
    node.runs = runsFor(x.text, x.pieces, source, opts.accent && showsAccent(node, parents(page.root, node.id))) ?? (x.text.includes('\n') ? [{ text: x.text }] : node.runs!);
    if (x.pieces.length) out.where.set(node.id, x.pieces);
    if (x.pieces.some((p) => p.ids.some((id) => source.texts.get(id)?.locked))) node.locked = ['runs'];
    if (x.max) out.first.add(node.id);
    // A title over several boxes ends with the last of them.
    if ((node.role === 'headline' || node.role === 'title') && !body) anchor = node;
    if (node.role === 'body') { body = node; anchor = node; }
  }
  const root = page.root;
  const head = nodes().find((n) => n.role === 'headline');
  // Below the last words that stand one under the other; a box or a row around them stays closed.
  const place = (): { list: Node[]; after: Node | null } => {
    if (!anchor) { root.children ??= []; return { list: root.children, after: null }; }
    let after: Node = anchor;
    for (const up of parents(root, anchor.id)) {
      const column = up === root || (up.style?.['flex-direction'] === 'column' && (!!up.style.flex || /auto/.test(up.style.margin ?? '')));
      if (column) return { list: up.children!, after };
      after = up;
    }
    return { list: root.children!, after };
  };
  const spot = place();
  const add = (n: Node) => { if (spot.after) put(spot.list, spot.after, n); else spot.list.unshift(n); spot.after = n; };
  const like = body ?? head;
  match.left.forEach((p, i) => {
    const id = `${opts.as}e${i + 1}`;
    add({
      id, tag: 'p', name: 'Added text', role: 'body', runs: runsFor(p.text, [p], source, opts.accent && !!like && showsAccent(like, parents(root, like.id))) ?? [{ text: p.text }],
      style: {
        'font-family': 'var(--font-body)', 'font-weight': 'var(--weight-body)', color: like?.style?.color ?? '$ink', 'font-size': body?.style?.['font-size'] ?? '40px',
        'line-height': '1.4', 'margin-top': `${GAP}px`, position: 'relative', ...(like?.style?.['text-align'] ? { 'text-align': like.style['text-align'] } : {}),
      },
      ...(p.ids.some((x) => source.texts.get(x)?.locked) ? { locked: ['runs'] } : {}),
    });
    out.where.set(id, [p]);
    out.first.add(id);
  });
  if (opts.picture && source.picture) {
    const middle = [root, ...(head ? [head, ...parents(root, head.id)] : [])].some((n) => n.style?.['text-align'] === 'center' || n.style?.['align-items'] === 'center');
    const node = { ...pictureAt(source.picture, 1), id: `${opts.as}p` };
    node.style = { ...node.style, 'margin-top': `${GAP + 12}px`, 'align-self': middle ? 'center' : 'flex-start' };
    add(node);
    out.picture = node.id;
  }
  // What goes on over several slides goes on here too, behind the words as before.
  root.children = [...source.kept.map((n) => structuredClone(n)), ...(root.children ?? [])];
  return out;
}

// ── Making it fit ────────────────────────────────────────────────────────────────────────────────────────────────

const WATCHED = new Set<CheckItem['check']>(['overflow', 'margin', 'overlap', 'lineThrough', 'textSize']);
/** How small things may get: a picture, words that are too long for their place, all other words. */
export const LEAST = { picture: 0.5, first: 0.68, all: 0.8 } as const;
const STEP = { picture: 0.86, first: 0.93, all: 0.95 } as const;
export type Fit = { picture: number; first: number; all: number };
export const FULL: Fit = { picture: 1, first: 1, all: 1 };

/** A slide as it was measured. */
export type Seen = { m: PageMeasurement; items: CheckItem[] };
/** A text that now lies wholly on another one, which the layout check takes for a text in a text. */
export function swallowed({ m }: Seen, pageId: string, before?: Seen): CheckItem[] {
  const texts = m.nodes.filter((n) => n.kind === 'text' && !n.decoration && !n.inSvg);
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  const was = new Map(before?.m.nodes.map((n) => [n.id, n.box]));
  type B = (typeof texts)[number]['box'];
  const holds = (a: B, b: B) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
  const meet = (a?: B, b?: B) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const under = (n: (typeof texts)[number], id: string) => { for (let at = n.parentId ? byId.get(n.parentId) : undefined; at; at = at.parentId ? byId.get(at.parentId) : undefined) if (at.id === id) return true; return false; };
  return texts.flatMap((a) => texts.filter((b) => a !== b && b.box.w > 0 && b.box.h > 0 && holds(a.box, b.box) && !under(b, a.id) && !meet(was.get(a.id), was.get(b.id)))
    .map((b): CheckItem => ({ check: 'overlap', severity: 'error', pageId, nodeId: a.id, nodeName: a.name ?? 'Text', message: `${a.name ?? 'A text'} lies on ${b.name ?? 'another text'}`, measured: { px: Math.round(b.box.h) } })));
}

/** The problems of a slide that its making can have caused: not those a picture brought along from the old slide. */
export function troubles(design: Design, page: Page, { m, items }: Seen, picture: string | null, before?: Seen, /** The slide keeps its own layout: words in its drawings count too. */ own = false): CheckItem[] {
  const drawn = picture ? findNode(design, picture)?.node : null;
  const inPicture = new Set(drawn ? [...walkNodes(drawn)].map((n) => n.id).filter((id) => id !== picture) : []);
  const linked = new Set((page.root.children ?? []).filter((n) => n.link || n.over).flatMap((n) => [...walkNodes(n)].map((x) => x.id)));
  const inSvg = new Set(m.nodes.filter((n) => n.inSvg).map((n) => n.id));
  const known = new Set(before?.items.map((i) => `${i.check} ${i.nodeId}`));
  const lines = new Map(before?.m.nodes.map((n) => [n.id, n.lines ?? 0]));
  const wrapped = m.nodes.filter((n) => inPicture.has(n.id) && !n.inSvg && lines.has(n.id) && (n.lines ?? 0) > lines.get(n.id)!)
    .map((n): CheckItem => ({ check: 'overflow', severity: 'error', pageId: page.id, nodeId: n.id, nodeName: n.name ?? 'Text', message: `${n.name ?? 'A text'} has no room in the smaller picture` }));
  return [...wrapped, ...swallowed({ m, items }, page.id, before), ...items.filter((i) => WATCHED.has(i.check) && !(i.nodeId && (linked.has(i.nodeId) || (!own && inSvg.has(i.nodeId)) || (inPicture.has(i.nodeId) && known.has(`${i.check} ${i.nodeId}`)))))];
}

/** Every fit that may be tried, from the largest to the smallest. The picture gives way first, then what is too long, then all words. */
export function fits(has: { picture: boolean; first: boolean }): Fit[] {
  const out: Fit[] = [FULL];
  const down = (what: keyof Fit) => { for (let at = STEP[what]; at >= LEAST[what]; at *= STEP[what]) out.push({ ...out.at(-1)!, [what]: at }); };
  if (has.picture) down('picture');
  if (has.first) down('first');
  down('all');
  return out;
}

/** The slide as composed, with this fit. Signs of the template (author, swipe) keep their size. */
export function fitted(c: Composed, fit: Fit, source: SlideSource): Page {
  const page = structuredClone(c.page);
  for (const n of walkNodes(page.root) as Iterable<ElementNode>) {
    const size = /^([\d.]+)px$/.exec(n.style?.['font-size'] ?? '');
    if (!size || !c.where.has(n.id)) continue;
    const by = (c.first.has(n.id) ? fit.first : 1) * fit.all;
    if (by < 1) n.style = { ...n.style, 'font-size': `${Math.round(Number(size[1]) * by)}px` };
  }
  if (c.picture && source.picture && fit.picture < 1) {
    const now = findNode({ pages: [page] } as Design, c.picture)!;
    const next = pictureAt(source.picture, fit.picture);
    const { width, height } = next.style!;
    now.parent!.children![now.index] = { ...next, id: c.picture, style: { ...(now.node as ElementNode).style, width: width!, height: height! } };
  }
  return page;
}
