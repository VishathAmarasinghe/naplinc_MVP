import { createHash } from 'node:crypto';
import { autoFit, checkOverflow, checkTextSize, sheetTypeScale } from '@vb/checks';
import { apply, chainOf, findNode } from '@vb/ops';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { checkId, MIN_BODY_PX, StyleSheetSchema, type CheckItem, type Design, type ElementNode, type MeasuredNode, type Node, type Operation, type Page, type PageMeasurement } from '@vb/schema';
import { measureWith, serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { hardOnPage, type HardToRead } from './reading.ts';

/** `cut`: words are cut off or leave the slide. `hard`: too close in colour to what is behind them. */
export const PROBLEM_KINDS = ['cut', 'hard', 'small', 'overlap'] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];
export type Problem = {
  kind: ProblemKind; pageId: string; nodeId: string; name: string; message: string;
  /** What puts it right. Tried on the slide first: the problem is gone and no other one comes. Missing: only a person or an agent can. */
  fix?: Operation[];
  /** `hard` only: the colours that read there. Its repair is made of these, in one place for the button and the chat. */
  colours?: Pick<HardToRead, 'use' | 'words' | 'ratio'>;
};

/** Trying a repair draws the slide again: at most this often for one problem. */
const TRIES = 6;
const GAP = 12;
const px = Math.round;

type Found = Problem & { item?: CheckItem; other?: string };
const same = (p: Pick<Problem, 'kind' | 'nodeId'> & { other?: string }) => `${p.kind} ${p.nodeId} ${p.other ?? ''}`;

/** What can be seen from the places and sizes alone. */
function measuredProblems(m: PageMeasurement): Found[] {
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  const named = (i: CheckItem) => i.nodeName ?? 'Text';
  const cut = checkOverflow(m).filter((i) => {
    const n = byId.get(i.nodeId)!;
    // A panel or a picture may leave the slide on purpose. Words may not.
    return n.parentId !== undefined && (n.kind === 'text' || (i.message.includes('cut off') && hasWords(m, n)));
  }).map((i): Found => ({ kind: 'cut', pageId: m.pageId, nodeId: i.nodeId, name: named(i), message: i.message.includes('cut off') ? `${i.measured?.px ?? 0}px of the words are cut off` : `It leaves the slide by ${i.measured?.px ?? 0}px`, item: i }));
  const small = checkTextSize(m, {} as never).map((i): Found => ({ kind: 'small', pageId: m.pageId, nodeId: i.nodeId, name: named(i), message: `${i.measured?.px}px is hard to read on a phone; ${MIN_BODY_PX}px is the smallest`, item: i }));
  const overlap = overlaps(m).map(([a, b]): Found => ({ kind: 'overlap', pageId: m.pageId, nodeId: a.id, name: a.name ?? 'Text', message: `It lies over “${b.name ?? 'Text'}”`, other: b.id }));
  return [...cut, ...small, ...overlap];
}

function hasWords(m: PageMeasurement, box: MeasuredNode): boolean {
  const parents = new Map(m.nodes.map((n) => [n.id, n.parentId]));
  const inside = (id: string | undefined): boolean => id !== undefined && (id === box.id || inside(parents.get(id)));
  return m.nodes.some((n) => n.kind === 'text' && !n.decoration && inside(n.parentId));
}

/** Texts whose boxes cross. Unlike checkOverlap also when one lies wholly in the other: a title that was made larger covers small words so. */
function overlaps(m: PageMeasurement): [MeasuredNode, MeasuredNode][] {
  const texts = m.nodes.filter((n) => n.kind === 'text' && !n.decoration && n.box.w > 0 && n.box.h > 0);
  const parents = new Map(m.nodes.map((n) => [n.id, n.parentId]));
  const holds = (a: string, b: string) => { for (let p = parents.get(b); p; p = parents.get(p)) if (p === a) return true; return false; };
  const cross = (a: MeasuredNode['box'], b: MeasuredNode['box']) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 && w * h > 4;
  };
  return texts.flatMap((a, i) => texts.slice(i + 1).filter((b) => cross(a.box, b.box) && !holds(a.id, b.id) && !holds(b.id, a.id)).map((b): [MeasuredNode, MeasuredNode] => [a, b]));
}

// ── Repairs ──────────────────────────────────────────────────────────────────────────────────────────────────────

const isElement = (n: Node): n is ElementNode => 'tag' in n;
/** Behind a padlock, its own or that of a box around it. */
const pinned = (design: Design, id: string): boolean => !design.pages.some((p) => { const chain = chainOf(p.root, id); return chain.length && !chain.some((n) => n.pinned); });

function shift(node: Node, x: number, y: number): Operation[] {
  if (node.position) return [{ op: 'set', id: node.id, path: 'position', value: { ...node.position, x: px(node.position.x + x), y: px(node.position.y + y) } }];
  return [{ op: 'set', id: node.id, path: 'move', value: { x: px((node.move?.x ?? 0) + x), y: px((node.move?.y ?? 0) + y) } }];
}

/** Repairs worth a try, the smallest change first. */
function candidates(design: Design, m: PageMeasurement, p: Found, scale: number[]): Operation[][] {
  const node = findNode(design, p.nodeId)?.node;
  const at = m.nodes.find((n) => n.id === p.nodeId);
  if (!node || !at) return [];
  if (p.kind === 'small') {
    const seen = at.minFontSizePx ?? at.fontSizePx ?? MIN_BODY_PX;
    if (!isElement(node)) return [];
    const drawn = node.tag === 'text' || node.tag === 'tspan';
    const own = Number.parseFloat(String(node.style?.['font-size'] ?? node.attrs?.['font-size'] ?? ''));
    const next = Math.ceil(((own || at.fontSizePx || seen) * MIN_BODY_PX) / seen);
    const path = drawn && node.style?.['font-size'] === undefined ? 'attrs.font-size' : 'style.font-size';
    return [[{ op: 'set', id: node.id, path, value: path.startsWith('attrs') ? String(next) : `${next}px` }]];
  }
  if (p.kind === 'cut') {
    const held = (keys: string[]): Operation[] => (isElement(node) ? keys.filter((k) => node.style?.[k] !== undefined).map((k) => ({ op: 'set', id: node.id, path: `style.${k}`, value: undefined })) : []);
    const [heights, frame] = [held(['height', 'max-height']), held(['height', 'max-height', 'overflow'])];
    const { x, y, w, h } = at.box;
    const back = [Math.max(0, -x) || Math.min(0, m.w - (x + w)), Math.max(0, -y) || Math.min(0, m.h - (y + h))] as const;
    return [
      ...(heights.length ? [heights] : []), ...(at.kind === 'text' && frame.length > heights.length ? [frame] : []),
      ...((back[0] || back[1]) && w <= m.w && h <= m.h ? [shift(node, back[0] && back[0] + Math.sign(back[0]) * GAP, back[1] && back[1] + Math.sign(back[1]) * GAP)] : []),
    ];
  }
  const other = p.other && findNode(design, p.other)?.node;
  const beside = m.nodes.find((n) => n.id === p.other);
  if (!other || !beside) return [];
  const [up, down] = at.box.y <= beside.box.y ? [{ n: node, b: at.box }, { n: other, b: beside.box }] : [{ n: other, b: beside.box }, { n: node, b: at.box }];
  const by = up.b.y + up.b.h - down.b.y + GAP;
  const moves = [...(pinned(design, down.n.id) ? [] : [shift(down.n, 0, by)]), ...(pinned(design, up.n.id) ? [] : [shift(up.n, 0, -by)])];
  // A text that was made too large for its place: the sizes below it that this carousel uses.
  const large = (at.fontSizePx ?? 0) >= (beside.fontSizePx ?? 0) ? { n: node, now: at.fontSizePx ?? 0 } : { n: other, now: beside.fontSizePx ?? 0 };
  const smaller = isElement(large.n) && large.n.tag !== 'text' && large.n.tag !== 'tspan' && !pinned(design, large.n.id) ? scale.filter((s) => s < large.now && s >= MIN_BODY_PX) : [];
  return [...moves, ...smaller.map((s): Operation[] => [{ op: 'set', id: large.n.id, path: 'style.font-size', value: `${s}px` }])];
}

type Look = { rt: Pick<Runtime, 'measurer' | 'brand'>; ctx: RenderCtx; scale?: Record<string, number> };

async function repair({ rt, ctx, scale }: Look, design: Design, page: Page, m: PageMeasurement, before: Found[], p: Found): Promise<Operation[] | undefined> {
  if (pinned(design, p.nodeId)) return undefined;
  const known = new Set(before.map(same));
  const measure = async (d: Design) => (await measureWith(rt, ctx, d, [page.id]))[page.id]!.m;
  const clears = async (ops: Operation[]) => {
    const r = apply(design, ops, { author: 'user' });
    if (r.skipped.length) return false;
    const after = measuredProblems(await measure(r.design)).map(same);
    return !after.includes(same(p)) && after.every((k) => known.has(k));
  };
  const sizes = [...new Set(Object.values(scale ?? rt.brand.typeScale))].sort((a, b) => b - a);
  for (const ops of candidates(design, m, p, sizes).slice(0, TRIES)) if (await clears(ops)) return ops;
  if (p.kind !== 'cut' || !p.item) return undefined;
  const fit = await autoFit({ design, pageId: page.id, brand: { ...rt.brand, ...(scale ? { typeScale: scale as typeof rt.brand.typeScale } : {}) }, measure, target: checkId(p.item), maxSteps: TRIES });
  return fit.result === 'fixed' && !fit.ops.some((o) => 'id' in o && pinned(design, o.id)) && await clears(fit.ops) ? fit.ops : undefined;
}

// ── Looking ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Answers for slides that did not change, by what is drawn: opening a carousel again costs nothing. */
const seen = new Map<string, Problem[]>();
const KEEP = 400;

async function lookAt(look: Look, design: Design, page: Page, drawn: { html: string; m: PageMeasurement }): Promise<Problem[]> {
  const [found, hard] = [measuredProblems(drawn.m), await hardOnPage(look.rt, design, page, drawn)];
  const out: Problem[] = [];
  for (const p of found) {
    const fix = await repair(look, design, page, drawn.m, found, p);
    const { item: _item, other: _other, ...plain } = p;
    out.push({ ...plain, ...(fix ? { fix } : {}) });
  }
  return [...out, ...hard.map((h): Problem => ({
    kind: 'hard', pageId: h.pageId, nodeId: h.nodeId, name: h.name, message: h.message, colours: { use: h.use, ...(h.words ? { words: h.words } : {}), ...(h.ratio !== undefined ? { ratio: h.ratio } : {}) },
  }))];
}

/** What a person would want to know about the slides before they post them, with a repair wherever code has one. */
export async function lookOver(rt: Runtime, projectId: string, design: Design, pageIds?: string[]): Promise<Problem[]> {
  const [ctx, buf] = await Promise.all([serverRenderCtx(rt, projectId, 'export'), rt.store.readSide(projectId, 'styles')]);
  const sheet = buf ? StyleSheetSchema.safeParse(JSON.parse(buf.toString('utf8'))) : null;
  const look: Look = { rt, ctx, ...(sheet?.success ? { scale: sheetTypeScale(sheet.data) } : {}) };
  const all = await Promise.all(design.pages.filter((p) => !pageIds?.length || pageIds.includes(p.id)).map(async (page) => {
    // A padlock changes nothing that is drawn, but whether a repair is offered.
    const key = createHash('sha256').update(renderPage(design, page.id, ctx)).update(JSON.stringify([look.scale, page])).digest('base64');
    const known = seen.get(key) ?? await lookAt(look, design, page, (await measureWith(rt, ctx, design, [page.id]))[page.id]!);
    seen.delete(key);
    seen.set(key, known);
    if (seen.size > KEEP) seen.delete(seen.keys().next().value!);
    return known;
  }));
  return all.flat();
}
