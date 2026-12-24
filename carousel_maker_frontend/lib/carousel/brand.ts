'use client';

import { create } from 'zustand';
import { brandParts, brandWordOps, copyNode, fontOps, isWords, knownWords, lookTrial, pageNumberFor, paletteOps, shownOps, textOf, type BrandPart, type KnownWords } from '@vb/ops';
import { walkNodes, type Asset, type BrandPartKind, type BrandPicture, type BrandWords, type Design, type ElementNode, type IconNode, type ImageNode, type Node, type Operation, type OwnBrand, type OwnBrandInput } from '@vb/schema';
import { inkHere, pictureFile } from './add';
import { api, ApiError } from './api';
import { boxOf, unionOf, type Box } from './geometry';
import { settleGestures } from './gestures';
import { newGroupId, newKey, newPartId } from './ids';
import { Mover } from './mover';
import { isElementNode, LivePart } from './part';
import { elementOf } from './pick';
import { askReading } from './reading';
import { findRoom, hits, inkBox, leaves, lineCount, outside, type Leaf, type Side } from './room';
import { docOf, redraw } from './slides';
import { closeEdit, design, edit, learn, learnIcons, nodeOf, notify, tokensNow, useCarousel } from './store';
import { stopTyping } from './typing';
import { change, endPreview } from './whole';

/**
 * The user's brand on the slides: the words and pictures of the lines that are there, new lines and signs where there are none,
 * and which slides show them. What can be decided from the design alone is in @vb/ops; what needs the drawn slide is here.
 * Every click is one undo step.
 */

export const useBrand = create<{ kit: OwnBrand | null; failed: boolean; busy: boolean }>()(() => ({ kit: null, failed: false, busy: false }));
/** One thing at a time: a second click while pictures are on their way would work on slides that are about to change. */
export function runBrand(job: () => Promise<unknown>): void {
  if (useBrand.getState().busy) return;
  useBrand.setState({ busy: true });
  void job().catch((e: unknown) => { console.error(e); notify('That did not work. Try again.'); }).finally(() => useBrand.setState({ busy: false }));
}
export async function loadBrand(): Promise<void> {
  try { useBrand.setState({ kit: await api.ownBrand(), failed: false }); } catch { useBrand.setState({ failed: true }); }
}

const knownFor = (kit: OwnBrand): KnownWords => { const { loaded } = useCarousel.getState(); return knownWords(kit, loaded?.signed ? [loaded.signed] : []); };
export const partsNow = (kit: OwnBrand, d: Design | null = design()): BrandPart[] => (d ? brandParts(d, knownFor(kit)) : []);

// ── One undo step of several looks at the slides ─────────────────────────────────────────────────────────────────

type Put = (ops: Operation[]) => void;
/** `step` may change, look at what was drawn, and change again. */
function work(label: string, step: (put: Put) => void): boolean {
  stopTyping();
  settleGestures();
  endPreview();
  const key = `brand:${newKey()}`;
  let done = false;
  const put: Put = (ops) => {
    if (!ops.length || !edit(ops, { label, key, idleMs: 600_000, raw: true })) return;
    done = true;
    for (const p of design()!.pages) redraw(p.id);
  };
  try { step(put); } finally { closeEdit(key); }
  if (done) askReading();
  return done;
}
const elOf = (pageId: string, id: string): Element | null => { const doc = docOf(pageId); return doc && elementOf(doc, id); };
const numberOf = (pageId: string): number => design()!.pages.findIndex((p) => p.id === pageId) + 1;
const say = (pages: string[], what: string): void => { if (pages.length) notify(`${what} Look at slide ${[...new Set(pages)].map(numberOf).sort((a, b) => a - b).join(', ')}.`); };
const set = (id: string, path: string, value: unknown): Operation => ({ op: 'set', id, path, value });
const margin = (): number => Math.min(100, Math.max(48, useCarousel.getState().loaded?.sheet?.margin ?? 64));

// ── Words ────────────────────────────────────────────────────────────────────────────────────────────────────────

const styleOf = (el: Element) => el.ownerDocument.defaultView!.getComputedStyle(el);
/** The box whose lines a text is in: words in a line are part of the line. */
function blockOf(el: Element): Element {
  let at = el;
  while (styleOf(at).display === 'inline' && at.tagName.toLowerCase() !== 'text' && at.parentElement?.closest('[data-vb-id]')) at = at.parentElement.closest('[data-vb-id]')!;
  return at;
}
type Before = { id: string; pageId: string; lines: number; on: Element[] };
const under = (el: Element, all: Leaf[]) => hits(inkBox(el), all, [el]).map((l) => l.el);
const MIN_PX = 20;

/** Longer words stay on as many lines as before, a little smaller if they must. Gives the slides where that is not enough. */
function fit(put: Put, before: Before[]): string[] {
  const seen = new Map<string, Leaf[]>();
  const around = (pageId: string) => { if (!seen.has(pageId)) seen.set(pageId, leaves(docOf(pageId)!)); return seen.get(pageId)!; };
  const crowded: string[] = [];
  const done = new Set<string>();
  const ops = before.flatMap(({ id, pageId, lines, on }): Operation[] => {
    const el = elOf(pageId, id);
    if (!el) return [];
    const block = blockOf(el) as HTMLElement;
    const blockId = block.getAttribute('data-vb-id')!;
    if (done.has(blockId)) return [];
    const bad = () => (lineCount(block) > Math.max(1, lines) || outside(inkBox(block)) || under(block, around(pageId)).some((x) => !on.includes(x)));
    if (!bad()) return [];
    done.add(blockId);
    const was = block.getAttribute('style');
    const own: Operation[] = [];
    if (lineCount(block) > Math.max(1, lines)) { block.style.whiteSpace = 'nowrap'; own.push(set(blockId, 'style.white-space', 'nowrap')); }
    if (bad()) {
      const size = parseFloat(styleOf(block).fontSize);
      let to = size;
      for (const k of [0.92, 0.85, 0.78, 0.7]) {
        if (!bad() || to <= MIN_PX) break;
        to = Math.max(Math.min(MIN_PX, size), Math.round(size * k));
        block.style.fontSize = `${to}px`;
      }
      if (to !== size) own.push(set(blockId, 'style.font-size', `${to}px`));
      if (bad()) crowded.push(pageId);
    }
    if (was === null) block.removeAttribute('style'); else block.setAttribute('style', was);
    return own;
  });
  put(ops);
  return crowded;
}

function newWords(put: Put, kit: OwnBrand, before: BrandWords): string[] {
  const parts = partsNow(kit);
  const ops = brandWordOps(parts, kit.words, before);
  const changed = new Set(ops.flatMap((o) => (o.op === 'setRuns' ? [o.id] : [])));
  const all = new Map(design()!.pages.map((p) => [p.id, docOf(p.id) ? leaves(docOf(p.id)!) : []]));
  const was = parts.filter((p) => changed.has(p.id) && !p.hidden).flatMap((p): Before[] => { const el = elOf(p.pageId, p.id); return el ? [{ id: p.id, pageId: p.pageId, lines: lineCount(blockOf(el)), on: under(blockOf(el), all.get(p.pageId)!) }] : []; });
  const seated = seats(kit);
  put(ops);
  const crowded = fit(put, was);
  // A photo beside a line that is centred or stands on the right goes with the first letter.
  put(seated.flatMap(({ pageId, photo, words }) => {
    const [now, line] = [nodeOf(photo) as ImageNode | null, lineBox(pageId, words)];
    return now?.position && line && Math.abs(line.x - GAP - now.position.w - now.position.x) > 1 ? [set(photo, 'position.x', Math.round(line.x - GAP - now.position.w))] : [];
  }));
  return crowded;
}

// ── Photo and logo ───────────────────────────────────────────────────────────────────────────────────────────────

const GAP = 14;
const LINE = { person: 'Name line', company: 'Company line' } as const;
type Who = keyof typeof LINE;
const KINDS: Record<Who, BrandPartKind[]> = { person: ['name', 'handle', 'person', 'photo'], company: ['company', 'website', 'firm', 'logo'] };
const PICTURE: Record<Who, BrandPicture> = { person: 'photo', company: 'logo' };
type Pictures = Partial<Record<BrandPicture, Asset>>;

/** The pictures of the brand as pictures of this carousel. */
async function pictures(kit: OwnBrand, which: BrandPicture[] = ['photo', 'logo']): Promise<Pictures | null> {
  const id = useCarousel.getState().loaded?.projectId;
  if (!id) return null;
  try {
    const got = await Promise.all(which.filter((w) => kit[w]).map(async (w) => [w, await api.brandAsset(id, w)] as const));
    if (useCarousel.getState().loaded?.projectId !== id) return null;
    learn({ assets: Object.fromEntries(got.map(([, a]) => [a.id, a])) });
    return Object.fromEntries(got);
  } catch (e) {
    notify(e instanceof ApiError && e.status ? `Your pictures could not be used: ${e.message}.` : 'Your pictures could not be used. Check the connection and try again.');
    return null;
  }
}

/** A photo is round; a logo keeps its proportions. */
const frameFor = (which: BrandPicture, a: Asset, h: number): ImageNode['frame'] => (which === 'photo' ? { w: h, h, shape: 'oval' } : { w: Math.round(Math.min(h * 4, (h * a.width) / a.height)), h: Math.round(Math.min(h, (h * 4 * a.height) / a.width)), shape: 'rect' });
const imageNode = (which: BrandPicture, a: Asset, h: number): ImageNode => ({ id: newPartId(), type: 'image', name: which === 'photo' ? 'Photo' : 'Logo', brand: which, asset: a.id, frame: frameFor(which, a, h), focus: { x: 0.5, y: 0.5 }, zoom: 1 });

const lineBox = (pageId: string, ids: string[]): Box | null => { const all = ids.map((id) => elOf(pageId, id)).filter((e) => !!e).map((e) => inkBox(e!)); return all.length ? unionOf(all) : null; };

/** So far the words of a line were moved to make room for its photo. It is in the name of their group, so that taking the photo away moves them back. */
const shiftOf = (group: string | undefined): number => Number(/^g[0-9a-f]+-(\d+)$/.exec(group ?? '')?.[1] ?? 0);

/** Photos that stand right beside the words they belong to. */
function seats(kit: OwnBrand): { pageId: string; photo: string; words: string[] }[] {
  const parts = partsNow(kit).filter((p) => !p.hidden);
  return parts.flatMap((p) => {
    const image = p.node as ImageNode;
    if ((p.kind !== 'photo' && p.kind !== 'logo') || image.type !== 'image' || !image.position || !p.node.group) return [];
    const words = parts.filter((x) => x.pageId === p.pageId && isWords(x.kind) && inGroup(x, p.node.group!)).map((x) => x.id);
    const line = lineBox(p.pageId, words);
    return line && Math.abs(line.x - GAP - image.position.w - image.position.x) < 3 ? [{ pageId: p.pageId, photo: p.id, words }] : [];
  });
}
const inGroup = (p: BrandPart, group: string): boolean => { const page = design()!.pages.find((x) => x.id === p.pageId)!; return [...walkNodes(page.root)].some((n) => n.group === group && [...walkNodes(n)].some((x) => x.id === p.id)); };

function moverOf(pageId: string, id: string): Mover | null {
  const [el, node, { loaded }] = [elOf(pageId, id), nodeOf(id), useCarousel.getState()];
  return el && node && loaded ? new Mover(new LivePart(el, node, loaded.ctx, tokensNow(id))) : null;
}
/** Everything of a line that has to move with it: one box when only the line is in it. */
function movable(pageId: string, words: string[]): string[] {
  const els = words.map((id) => elOf(pageId, id)).filter((e) => !!e) as Element[];
  const blocks = [...new Set(els.map(blockOf))];
  const box = blocks[0]?.parentElement?.closest('[data-vb-id]');
  const root = design()!.pages.find((p) => p.id === pageId)!.root.id;
  const whole = blocks.length > 1 && box && box.getAttribute('data-vb-id') !== root && Array.from(box.querySelectorAll('[data-vb-id]')).every((x) => blocks.some((b) => b === x || b.contains(x))) && blocks.every((b) => box.contains(b));
  return (whole ? [box] : blocks).map((b) => b.getAttribute('data-vb-id')!);
}

/** Swaps, adds and takes away the photo of a person or the logo of a company, beside the line it belongs to. */
function newPictures(put: Put, kit: OwnBrand, got: Pictures): string[] {
  const crowded: string[] = [];
  for (const who of ['person', 'company'] as const) {
    const which = PICTURE[who];
    const asset = got[which];
    const parts = partsNow(kit);
    const have = parts.filter((p) => p.kind === which && p.node.type === 'image');
    if (!kit[which]) {
      // A picture that came from somewhere else is none of ours to take away.
      put(have.filter((p) => useCarousel.getState().loaded?.assets[(p.node as ImageNode).asset]?.from).flatMap((p) => {
        const by = shiftOf(p.node.group);
        const page = design()!.pages.find((x) => x.id === p.pageId)!;
        const back = by ? [...walkNodes(page.root)].filter((n) => n.group === p.node.group && n.id !== p.id) : [];
        return [{ op: 'delete' as const, id: p.id }, ...back.flatMap((n) => { const m = moverOf(p.pageId, n.id); m?.to(-by, 0); return m?.ops() ?? []; }), ...back.map((n) => set(n.id, 'group', undefined))];
      }));
      continue;
    }
    if (!asset) continue;
    put(have.flatMap((p) => {
      const image = p.node as ImageNode;
      const mark = image.brand === which ? [] : [set(p.id, 'brand', which)];
      if (image.asset === asset.id) return mark;
      const frame = which === 'logo' ? { ...frameFor('logo', asset, image.frame.h), shape: image.frame.shape } : image.frame;
      return [...mark, set(p.id, 'asset', asset.id), set(p.id, 'focus', { x: 0.5, y: 0.5 }), set(p.id, 'zoom', 1), ...(frame.w !== image.frame.w || frame.h !== image.frame.h ? [set(p.id, 'frame', frame), ...(image.position ? [set(p.id, 'position.w', frame.w), set(p.id, 'position.h', frame.h)] : [])] : [])];
    }));

    const inserts = design()!.pages.flatMap((page): Operation[] => {
      const words = parts.filter((p) => p.pageId === page.id && !p.hidden && KINDS[who].includes(p.kind) && isWords(p.kind));
      if (!words.length || have.some((p) => p.pageId === page.id)) return [];
      const own = (page.root.children ?? []).find((c) => c.name === LINE[who] && isElementNode(c) && [...walkNodes(c)].some((n) => n.id === words[0]!.id));
      if (own) return [{ op: 'insert', parentId: own.id, afterId: null, node: imageNode(which, asset, PICTURE_H) }];
      const doc = docOf(page.id);
      if (!doc) return [];
      // Only what stands together is one line; a page may name the user twice.
      const first = inkBox(elOf(page.id, words[0]!.id)!);
      const near = words.filter((p) => { const b = inkBox(elOf(page.id, p.id)!); return Math.abs(b.y + b.h / 2 - first.y - first.h / 2) < 70 && b.x < first.x + first.w + 80 && first.x < b.x + b.w + 80; }).map((p) => p.id);
      const line = lineBox(page.id, near)!;
      const moving = movable(page.id, near);
      const mine = [...moving, ...near].map((id) => elOf(page.id, id)!);
      const others = leaves(doc);
      const size = Math.min(88, Math.max(44, Math.round(line.h * 1.1)));
      const frame = frameFor(which, asset, size);
      const by = frame.w + GAP;
      const y = Math.round(line.y + line.h / 2 - frame.h / 2);
      const isFree = (b: Box) => !outside(b) && !hits(b, others, mine, 4).length;
      const whole = (x: number): Box => ({ x, y: Math.min(y, line.y), w: by + line.w, h: Math.max(frame.h, line.h) });
      // Where the line begins; around its middle; before it. The line keeps the edge it is lined up with.
      const centred = Math.abs(line.x + line.w / 2 - 540) < 8;
      const ways = [...(centred ? [by / 2] : []), ...(line.x > 540 ? [0, by] : [by, 0])];
      const shift = ways.find((s) => isFree(whole(line.x + s - by)));
      if (shift === undefined) crowded.push(page.id);
      const to = Math.round(shift ?? ways[0]!);
      const group = `${newGroupId()}-${to}`;
      const z = Math.max(0, ...Array.from(elOf(page.id, page.root.id)!.children).map((c) => Number.parseInt(styleOf(c).zIndex, 10) || 0));
      const node: ImageNode = { ...imageNode(which, asset, size), group, position: { x: Math.round(line.x + to - by), y, w: frame.w, h: frame.h, z, home: { parentId: page.root.id, afterId: null } } };
      return [
        ...(to ? moving.flatMap((id) => { const m = moverOf(page.id, id); m?.to(to, 0); return m?.ops() ?? []; }) : []),
        ...moving.map((id) => set(id, 'group', group)),
        { op: 'insert', parentId: page.root.id, node },
      ];
    });
    put(inserts);
  }
  return crowded;
}
const PICTURE_H = 60;

// ── Lines and signs of our own ───────────────────────────────────────────────────────────────────────────────────

const TEXT = ['font-family', 'font-weight', 'font-size', 'letter-spacing', 'text-transform'];
/** How the carousel writes such words already, on whichever slide. */
function writtenLike(kit: OwnBrand, kinds: BrandPartKind[]): Record<string, string> {
  for (const p of partsNow(kit)) {
    const style = (p.node as ElementNode).style;
    const el = kinds.includes(p.kind) && style?.['font-size'] && elOf(p.pageId, p.id);
    if (!el || el.tagName.toLowerCase() === 'text') continue;
    return { ...Object.fromEntries(TEXT.filter((k) => style[k]).map((k) => [k, style[k]!])), 'font-size': `${Math.max(22, Math.round(parseFloat(styleOf(el).fontSize)))}px` };
  }
  return {};
}
const words = (kind: BrandPartKind, name: string, text: string, style: Record<string, string>): ElementNode => ({ id: newPartId(), tag: 'p', name, brand: kind, runs: [{ text }], style: { margin: '0', 'line-height': '1.2', ...style } });

function lineNode(who: Who, kit: OwnBrand, got: Pictures, ink: string): ElementNode {
  const [one, two] = who === 'person' ? (['name', 'handle'] as const) : (['company', 'website'] as const);
  const upper = { 'font-family': 'var(--font-secondary)', 'font-weight': 'var(--weight-secondary)', 'font-size': '30px', ...writtenLike(kit, ['name', 'company', 'person', 'firm']), color: ink };
  const lower = { 'font-family': 'var(--font-body)', 'font-weight': 'var(--weight-body)', 'font-size': '26px', ...writtenLike(kit, ['handle', 'website']), color: ink };
  const picture = got[PICTURE[who]];
  return {
    id: newPartId(), tag: 'div', name: LINE[who],
    style: { position: 'absolute', left: '64px', top: '1200px', display: 'flex', 'align-items': 'center', gap: `${GAP}px`, 'white-space': 'nowrap' },
    children: [
      ...(picture ? [imageNode(PICTURE[who], picture, PICTURE_H)] : []),
      { id: newPartId(), tag: 'div', name: who === 'person' ? 'Name and handle' : 'Company and website', style: { display: 'flex', 'flex-direction': 'column' }, children: [
        ...(kit.words[one] ? [words(one, who === 'person' ? 'Author' : 'Company', kit.words[one], upper)] : []),
        ...(kit.words[two] ? [words(two, who === 'person' ? 'Handle' : 'Website', kit.words[two], kit.words[one] ? lower : upper)] : []),
      ] },
    ],
  };
}

export const SIGNS = ['swipe', 'page', 'engage'] as const;
export type Sign = (typeof SIGNS)[number];
export const SIGN_NAME: Record<Sign, string> = { swipe: 'Swipe sign', page: 'Page number', engage: 'Engagement icons' };
const ENGAGE = ['tabler:thumb-up', 'tabler:message-circle', 'tabler:repeat', 'tabler:bookmark'] as const;
const ARROW = 'tabler:arrow-right';
export const SHAPES = ['plain', 'round', 'soft', 'sharp'] as const;
export type Form = { shape: (typeof SHAPES)[number]; fill: 'filled' | 'outline' };
const RADIUS = { round: '999px', soft: '14px', sharp: '0' } as const;

/** The style keys a form decides, and the colour of what is in it. */
function formStyle({ shape, fill }: Form, ink: string): { style: Record<string, string | undefined>; color: string } {
  if (shape === 'plain') return { style: { padding: undefined, 'border-radius': undefined, background: undefined, border: undefined }, color: ink };
  const color = fill === 'filled' ? '$on-accent' : ink;
  return { style: { padding: '14px 26px', 'border-radius': RADIUS[shape], background: fill === 'filled' ? '$accent' : undefined, border: `2px solid ${fill === 'filled' ? '$accent' : ink}` }, color };
}
export function formOf(n: Node): Form {
  const s = (n as ElementNode).style ?? {};
  return { shape: s.padding === undefined ? 'plain' : (['round', 'soft', 'sharp'] as const).find((k) => RADIUS[k] === s['border-radius']) ?? 'soft', fill: s.background ? 'filled' : 'outline' };
}
const isOwnSign = (p: BrandPart, sign: Sign): boolean => p.kind === sign && p.node.name === SIGN_NAME[sign] && !!(p.node as ElementNode).style && !!design()!.pages.find((x) => x.id === p.pageId)?.root.children?.some((c) => c.id === p.id);

function signNode(sign: Sign, text: string, form: Form, ink: string, like: Record<string, string>): ElementNode {
  const { style, color } = formStyle(form, ink);
  const font = { 'font-family': 'var(--font-body)', 'font-weight': 'var(--weight-body)', 'font-size': '26px', ...like, 'line-height': '1.2' };
  const base: Record<string, string> = { position: 'absolute', left: '64px', top: '1200px', 'white-space': 'nowrap', margin: '0', color, ...Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined)) as Record<string, string> };
  const icon = (name: string, size: number): IconNode => ({ id: newPartId(), type: 'icon', icon: name as IconNode['icon'], size, color: color as IconNode['color'] });
  if (sign === 'page') return { id: newPartId(), tag: 'p', name: SIGN_NAME.page, brand: 'page', runs: [{ text }], style: { ...font, ...base } };
  const children: Node[] = sign === 'swipe' ? [{ id: newPartId(), tag: 'p', name: 'Text', runs: [{ text: 'Swipe' }], style: { ...font, margin: '0', color } }, icon(ARROW, 30)] : ENGAGE.map((n) => icon(n, 38));
  return { id: newPartId(), tag: 'div', name: SIGN_NAME[sign], brand: sign, style: { ...base, display: 'flex', 'align-items': 'center', gap: sign === 'swipe' ? '10px' : '26px' }, children };
}

type New = { pageId: string; node: ElementNode; like?: Box };
/** Draws new parts, looks for room, and puts each in its place. Those with the same place on several slides become one linked part. */
function settle(put: Put, all: New[], first: Side): string[] {
  const made = all.filter((n) => docOf(n.pageId));
  if (!made.length) return [];
  const pages = design()!.pages;
  put(made.map(({ pageId, node }): Operation => {
    const root = elOf(pageId, pages.find((p) => p.id === pageId)!.root.id)!;
    const z = Math.max(0, ...Array.from(root.children).map((c) => Number.parseInt(styleOf(c).zIndex, 10) || 0));
    return { op: 'insert', parentId: root.getAttribute('data-vb-id')!, node: z ? { ...node, style: { ...node.style, 'z-index': String(z) } } : node };
  }));
  const drawn = made.filter((n) => elOf(n.pageId, n.node.id));
  if (!drawn.length) return [];
  return moveToRoom(put, drawn, first);
}
/** Drawn parts to where there is room. Gives the slides where there is none. */
function moveToRoom(put: Put, drawn: New[], first: Side): string[] {
  const spots = findRoom(drawn.map((n) => ({ el: elOf(n.pageId, n.node.id)!, doc: docOf(n.pageId)!, like: n.like })), first, margin());
  const at = (i: number): [string, string] => { const { side, box } = spots[i]!; return side === 'right' ? ['right', `${Math.round(1080 - box.x - box.w)}px`] : ['left', `${Math.round(box.x)}px`]; };
  // What stands on the right keeps its right edge when its words get longer.
  const where = drawn.map((_, i) => `${at(i).join()} ${Math.round(spots[i]!.box.y)}`);
  const links = new Map([...new Set(where)].filter((w) => where.filter((x) => x === w).length > 1).map((w) => [w, newPartId()]));
  put(drawn.flatMap(({ node }, i) => {
    const [edge, value] = at(i);
    return [set(node.id, `style.${edge}`, value), set(node.id, `style.${edge === 'right' ? 'left' : 'right'}`, undefined), set(node.id, 'style.top', `${Math.round(spots[i]!.box.y)}px`), ...(links.has(where[i]!) ? [set(node.id, 'link', links.get(where[i]!))] : node.link ? [set(node.id, 'link', undefined)] : [])];
  }));
  return drawn.filter((_, i) => !spots[i]!.free).map((n) => n.pageId);
}

// ── What the user can ask for ────────────────────────────────────────────────────────────────────────────────────

const CROWDED = 'There was no free place for everything.';

/** Name, handle and pictures of the brand on the open carousel. When no slide shows whose it is, every slide gets a line. */
export async function putMyBrand(kit: OwnBrand, before: BrandWords = kit.words): Promise<void> {
  const got = await pictures(kit);
  if (!got || !design()) return;
  work('Your brand', (put) => {
    const crowded = [...newWords(put, kit, before), ...newPictures(put, kit, got)];
    const some = partsNow(kit).some((p) => [...KINDS.person, ...KINDS.company].includes(p.kind));
    if (!some) crowded.push(...show(put, kit, got, design()!.pages.map((p) => p.id), kit.words.name || kit.words.handle ? 'person' : 'company'));
    say(newLines(put, kit, got, [...new Set(crowded)]), CROWDED);
  });
}

/** Where the words have no room in the place they were drawn, a line of our own takes over in a free place. Gives the slides without one. */
function newLines(put: Put, kit: OwnBrand, got: Pictures, pageIds: string[]): string[] {
  const without = new Set(pageIds);
  for (const who of ['person', 'company'] as const) {
    const parts = partsNow(kit).filter((p) => !p.hidden && KINDS[who].includes(p.kind) && without.has(p.pageId));
    const news: New[] = [];
    const ops: Operation[] = [];
    for (const pageId of without) {
      const here = parts.filter((p) => p.pageId === pageId);
      const drawn = here.filter((p) => isWords(p.kind));
      const page = design()!.pages.find((p) => p.id === pageId)!;
      const all = docOf(pageId) ? leaves(docOf(pageId)!) : [];
      const own = drawn.some((p) => (page.root.children ?? []).some((c) => c.name === LINE[who] && [...walkNodes(c)].some((n) => n.id === p.id)));
      const els = drawn.map((p) => elOf(pageId, p.id)).filter((e) => !!e) as Element[];
      if (own || !els.some((el) => outside(inkBox(el)) || hits(inkBox(el), all, els).length)) continue;
      news.push({ pageId, node: lineNode(who, kit, got, inkHere(docOf(pageId))) });
      ops.push(...here.flatMap((p): Operation[] => (isWords(p.kind) ? [set(p.id, 'brand', 'replaced'), set(p.id, 'hidden', true)] : p.kind === PICTURE[who] && p.node.position && p.node.group ? [{ op: 'delete', id: p.id }] : [])));
    }
    if (!news.length) continue;
    put(ops);
    const still = settle(put, news, 'left');
    for (const { pageId } of news) if (!still.includes(pageId)) without.delete(pageId);
  }
  return [...without];
}

export type Shown = 'person' | 'company' | 'both' | 'none';
const has = (kit: OwnBrand, who: Who) => (who === 'person' ? !!(kit.words.name || kit.words.handle) : !!(kit.words.company || kit.words.website));

function show(put: Put, kit: OwnBrand, got: Pictures, pageIds: string[], what: Shown): string[] {
  const crowded: string[] = [];
  const on = (who: Who) => what === 'both' || what === who;
  const box = new Map<string, Box>();
  // Where the line stood that goes now: the other one may take its place.
  for (const p of partsNow(kit)) if (!p.hidden && isWords(p.kind) && pageIds.includes(p.pageId)) { const el = elOf(p.pageId, p.id); if (el && !box.has(p.pageId)) box.set(p.pageId, inkBox(el)); }
  put((['person', 'company'] as const).flatMap((who) => {
    const parts = partsNow(kit).filter((p) => pageIds.includes(p.pageId) && KINDS[who].includes(p.kind));
    return shownOps(design()!, on(who) ? parts.filter((p) => (isWords(p.kind) ? textOf(p.node).trim() && partHasWords(p.kind, kit.words) : true)) : parts, on(who));
  }));
  put(brandWordOps(partsNow(kit), kit.words));
  for (const who of ['person', 'company'] as const) {
    if (!on(who) || !has(kit, who)) continue;
    const parts = partsNow(kit).filter((p) => !p.hidden && KINDS[who].includes(p.kind) && isWords(p.kind));
    const missing = pageIds.filter((id) => !parts.some((p) => p.pageId === id));
    if (!missing.length) continue;
    const model = design()!.pages.flatMap((p) => (p.root.children ?? []).filter((c) => c.name === LINE[who] && !c.hidden && isElementNode(c)).map((c) => ({ pageId: p.id, node: c as ElementNode })))[0];
    const like = model && elOf(model.pageId, model.node.id);
    crowded.push(...settle(put, missing.map((pageId): New => ({
      pageId, node: model ? freshCopy(model, pageId) : lineNode(who, kit, got, inkHere(docOf(pageId))),
      like: like ? boxOf(like) : what !== 'both' ? box.get(pageId) : undefined,
    })), 'left'));
  }
  return [...crowded, ...newPictures(put, kit, got)];
}
const partHasWords = (kind: BrandPartKind, w: BrandWords): boolean => (kind === 'person' ? !!(w.name || w.handle) : kind === 'firm' ? !!(w.company || w.website) : !!w[kind as keyof BrandWords]);
/** The line of another slide. On a slide of another colour its words take the colour of the words there. */
function freshCopy({ pageId, node }: { pageId: string; node: ElementNode }, to: string): ElementNode {
  const copy = copyNode(node, newPartId()).node as ElementNode;
  const ink = inkHere(docOf(to));
  if (ink !== inkHere(docOf(pageId))) for (const n of walkNodes(copy)) if (isElementNode(n) && n.runs) n.style = { ...n.style, color: ink };
  return copy;
}

export async function showOn(kit: OwnBrand, pageIds: string[], what: Shown): Promise<void> {
  const missing = (['person', 'company'] as const).filter((who) => (what === 'both' || what === who) && !has(kit, who));
  if (missing.length) { notify(missing[0] === 'company' ? 'Enter your company first.' : 'Enter your name first.'); if (missing.length > 1 || what !== 'both') return; }
  const got = await pictures(kit);
  if (!got || !design()) return;
  work(what === 'none' ? 'Hide the name line' : 'Show the name line', (put) => say(show(put, kit, got, pageIds, what), CROWDED));
}

/** What the slides show now; null when they differ. */
export function shownOn(parts: BrandPart[], pageIds: string[]): Shown | null {
  const each = pageIds.map((id): Shown => {
    const on = (who: Who) => parts.some((p) => p.pageId === id && !p.hidden && isWords(p.kind) && KINDS[who].includes(p.kind));
    const [person, company] = [on('person'), on('company')];
    return person && company ? 'both' : person ? 'person' : company ? 'company' : 'none';
  });
  return each.every((x) => x === each[0]) ? each[0] ?? null : null;
}
export const signOn = (parts: BrandPart[], pageIds: string[], sign: Sign): boolean => pageIds.length > 0 && pageIds.every((id) => parts.some((p) => p.pageId === id && p.kind === sign && !p.hidden));
/** The form of the signs, when they are ours; null when they are as they were drawn. */
export function formNow(parts: BrandPart[]): Form | null {
  for (const sign of SIGNS) { const p = parts.find((x) => !x.hidden && isOwnSign(x, sign)); if (p) return formOf(p.node); }
  return null;
}

/** "3/7" the way the other slides write it. */
function numberText(kit: OwnBrand, pageId: string): string {
  const [n, total] = [numberOf(pageId), design()!.pages.length];
  const like = partsNow(kit).find((p) => p.kind === 'page');
  return like ? pageNumberFor(textOf(like.node), n, total).trim() : `${n}/${total}`;
}
const FIRST: Record<Sign, Side> = { swipe: 'right', page: 'right', engage: 'middle' };

export async function showSign(kit: OwnBrand, sign: Sign, pageIds: string[], on: boolean): Promise<void> {
  if (on && !(await iconsFor(sign))) return;
  if (!design()) return;
  work(`${on ? 'Show' : 'Hide'} ${SIGN_NAME[sign].toLowerCase()}`, (put) => {
    const parts = partsNow(kit).filter((p) => p.kind === sign);
    const here = parts.filter((p) => pageIds.includes(p.pageId));
    // They are ours to find from now on, also when the slides move.
    put([...here.filter((p) => !p.node.brand).map((p) => set(p.id, 'brand', sign)), ...shownOps(design()!, here, on)]);
    if (!on) return;
    const model = parts.find((p) => isOwnSign(p, sign));
    const like = parts.find((p) => !p.hidden && !pageIds.includes(p.pageId)) ?? model;
    const box = like && elOf(like.pageId, like.id);
    const form = model ? formOf(model.node) : formNow(partsNow(kit)) ?? { shape: 'plain', fill: 'filled' };
    const crowded = settle(put, pageIds.filter((id) => !here.some((p) => p.pageId === id)).map((pageId): New => ({
      pageId, node: signNode(sign, sign === 'page' ? numberText(kit, pageId) : '', form, inkHere(docOf(pageId)), writtenLike(kit, ['page', 'handle', 'website'])),
      like: box ? inkBox(box) : undefined,
    })), FIRST[sign]);
    say(crowded, CROWDED);
  });
}
async function iconsFor(sign: Sign): Promise<boolean> {
  if (sign === 'page') return true;
  try { await learnIcons(sign === 'swipe' ? [ARROW] : [...ENGAGE]); return true; } catch { notify('The icons could not be loaded. Check the connection and try again.'); return false; }
}

/** All signs in one form. A drawn one gives its place to one of ours; "plain" leaves it as it was drawn. */
export async function setForm(kit: OwnBrand, form: Form): Promise<void> {
  if (!(await iconsFor('swipe')) || !design()) return;
  work('Form of the signs', (put) => {
    const parts = partsNow(kit).filter((p) => !p.hidden);
    const [news, ops, ours]: [New[], Operation[], New[]] = [[], [], []];
    for (const sign of SIGNS) for (const page of design()!.pages) {
      const here = parts.filter((p) => p.kind === sign && p.pageId === page.id);
      const doc = docOf(page.id);
      if (!here.length || !doc) continue;
      const ink = inkHere(doc);
      const own = here.find((p) => isOwnSign(p, sign));
      if (own) {
        const { style, color } = formStyle(form, ink);
        const node = own.node as ElementNode;
        ops.push(...Object.entries({ ...style, color }).filter(([k, v]) => node.style?.[k] !== v).map(([k, v]) => set(own.id, `style.${k}`, v)));
        ours.push({ pageId: page.id, node });
        for (const c of node.children ?? []) ops.push(set(c.id, isElementNode(c) ? 'style.color' : 'color', color));
      } else if (form.shape !== 'plain') {
        const box = unionOf(here.map((p) => inkBox(elOf(page.id, p.id)!)));
        news.push({ pageId: page.id, node: signNode(sign, sign === 'page' ? textOf(here[0]!.node).trim() : '', form, ink, writtenLike(kit, [sign])), like: { ...box, y: box.y + box.h / 2 - 31, h: 62 } });
        ops.push(...here.flatMap((p) => [set(p.id, 'brand', 'replaced'), ...(p.node.hidden ? [] : [set(p.id, 'hidden', true)])]));
      }
    }
    put(ops);
    const crowded = SIGNS.flatMap((s) => {
      // A form takes more room than plain words: what lies on something now moves to the nearest free place.
      const tight = ours.filter((n) => { const el = n.node.brand === s && elOf(n.pageId, n.node.id); return el && (outside(boxOf(el)) || hits(boxOf(el), leaves(docOf(n.pageId)!), [el], 6).length > 0); });
      return [...(tight.length ? moveToRoom(put, tight, FIRST[s]) : []), ...settle(put, news.filter((n) => n.node.brand === s), FIRST[s])];
    });
    say(crowded, CROWDED);
  });
}

/** Whether the open carousel still shows another name or picture than the brand. */
export function isBehind(kit: OwnBrand, d: Design, assets: Record<string, Asset>): boolean {
  const parts = partsNow(kit, d).filter((p) => !p.hidden);
  if (!parts.some((p) => isWords(p.kind))) return false;
  if (brandWordOps(parts, kit.words).some((o) => o.op !== 'set' || o.path === 'hidden')) return true;
  if (parts.some((p) => p.node.type === 'image' && (p.kind === 'photo' || p.kind === 'logo') && (kit[p.kind] ? assets[p.node.asset]?.from !== kit[p.kind]!.file : !!assets[p.node.asset]?.from))) return true;
  return !!kit.photo && d.pages.some((page) => parts.some((p) => p.pageId === page.id && isWords(p.kind) && KINDS.person.includes(p.kind)) && !parts.some((p) => p.pageId === page.id && p.kind === 'photo'));
}

/** Colours and fonts of the brand, in one step. */
export function takeMyLook({ colors, fonts }: Pick<OwnBrand, 'colors' | 'fonts'>): void {
  change((d, scope) => {
    const ops = colors ? paletteOps(d, 'own', colors, scope) : [];
    return fonts ? [...ops, ...fontOps(ops.length ? lookTrial(d, ops) : d, fonts, scope)] : ops;
  }, 'Your colours and fonts');
}

// ── The kit on the server ────────────────────────────────────────────────────────────────────────────────────────

/** Another tab may have changed it: then the newest state is shown and nothing is written over it. */
export async function saveKit(input: Omit<OwnBrandInput, 'revision'>): Promise<OwnBrand | null> {
  const { kit } = useBrand.getState();
  if (!kit) return null;
  try {
    const next = await api.saveOwnBrand({ revision: kit.revision, ...input });
    useBrand.setState({ kit: next });
    return next;
  } catch (e) {
    const latest = e instanceof ApiError && e.status === 409 ? (e.body as { latest?: OwnBrand }).latest : undefined;
    if (latest) { useBrand.setState({ kit: latest }); notify('Your brand was changed in another tab. Its newest state is shown; enter your change again.'); }
    else notify(e instanceof ApiError && e.status === 400 ? 'Your brand could not be saved: something in it is not allowed.' : 'Your brand could not be saved. Check the connection and try again.');
    return null;
  }
}
export async function setKitPicture(which: BrandPicture, file: File | null): Promise<OwnBrand | null> {
  try {
    const kit = file ? await api.uploadBrandPicture(which, await pictureFile(file)) : await api.removeBrandPicture(which);
    useBrand.setState({ kit });
    return kit;
  } catch (e) {
    notify(e instanceof ApiError && e.status !== 0 ? `${e.message}.` : 'The picture could not be saved. Check the connection and try again.');
    return null;
  }
}
