import { chainOf, findNode, findPage, linkedAround } from '@vb/ops';
import type { RenderCtx } from '@vb/renderer';
import { pageTokens, walkNodes, type Asset, type BrandPicture, type Design, type Node, type Operation, type Page } from '@vb/schema';
import { LivePart } from './part.ts';
import { elementOf } from './pick.ts';

/**
 * What the hand tools work on: a carousel, its drawn slides, and a way to change it. The editor gives them the canvas the user
 * sees; for the agent the server draws the slides in its own browser. The tools are the same code for both.
 */

export type EditOptions = { label?: string; /** Steps with the same key are one undo step. */ key?: string; idleMs?: number; /** The operations say themselves what happens to linked copies. */ raw?: boolean };
/** What the style sheet of the carousel says that new parts follow. */
export type Lines = { margin: number; sizes?: Record<string, number> };

export type Stage = {
  design(): Design | null;
  /** The open slide: where new parts go. */
  pageId(): string | null;
  /** New decorations go on every slide, or on the open one. */
  scope(): 'all' | 'one';
  /** A drawn slide. */
  docOf(pageId: string | null): Document | null;
  ctx(): RenderCtx | null;
  sheet(): Lines | null;
  assets(): Record<string, Asset>;
  /** The name the carousel was made with, when it is not the one of the brand. */
  signed(): { name: string; handle: string } | null;
  /** False when nothing was changed. */
  edit(ops: Operation[], opts?: EditOptions): boolean;
  closeEdit(key?: string): void;
  discardEdit(key: string): void;
  redraw(pageId: string, force?: boolean): void;
  /** Says something to whoever uses the tool. */
  notify(text: string): void;
  choose(ids: string[]): void;
  /** A part went over to another slide: whoever moves it goes along. */
  follow(pageId: string, id: string): void;
  /** Ends what is half done (typing, a drag, arrow keys, a look that is only shown) before something else begins. */
  settle(): void;
  /** The same for arrow keys only. */
  still(): void;
  /** Nothing is held any more: the slide may be drawn again. */
  release(): void;
  /** Colours or what lies behind words changed: they may be hard to read now. */
  lookChanged(): void;
  learnIcons(names: string[]): Promise<void>;
  /** The pictures of the brand, as pictures of this carousel. Null when that failed (and was said). */
  brandPictures(which: BrandPicture[]): Promise<Partial<Record<BrandPicture, Asset>> | null>;
};

const nothing = () => undefined;
let now: Stage = {
  design: () => null, pageId: () => null, scope: () => 'one', docOf: () => null, ctx: () => null, sheet: () => null, assets: () => ({}), signed: () => null,
  edit: () => false, closeEdit: nothing, discardEdit: nothing, redraw: nothing, notify: nothing, choose: nothing, follow: nothing, settle: nothing, still: nothing, release: nothing, lookChanged: nothing,
  learnIcons: () => Promise.resolve(), brandPictures: () => Promise.resolve(null),
};
/** Each part of the editor brings what it knows. */
export function setStage(part: Partial<Stage>): void { now = { ...now, ...part }; }
export const stage = (): Stage => now;

// ── What the tools ask most ──────────────────────────────────────────────────────────────────────────────────────

/** Short names for the tools in this package; the editor has its own. */
export const design = (): Design | null => now.design();
export const edit = (ops: Operation[], opts?: EditOptions): boolean => now.edit(ops, opts);
export const closeEdit = (key?: string): void => now.closeEdit(key);
export const discardEdit = (key: string): void => now.discardEdit(key);
export const docOf = (pageId: string | null): Document | null => now.docOf(pageId);
export const redraw = (pageId: string, force?: boolean): void => now.redraw(pageId, force);
export const notify = (text: string): void => now.notify(text);
export const choose = (ids: string[]): void => now.choose(ids);
export const select = (id: string): void => now.choose([id]);

export const nodeOf = (id: string | null): Node | null => { const d = design(); return (id && d && findNode(d, id)?.node) || null; };
export const pageNow = (): Page | null => { const [d, id] = [design(), now.pageId()]; return (d && id && findPage(d, id)?.page) || null; };
/** The slide a part stands on. Another one than the open slide when only its other half is seen here. */
export const homeOf = (id: string): Page | null => { const d = design(); return (d && findNode(d, id)?.page) || null; };
/** The part and everything around it on its slide, from the inside out. */
export const chainNow = (id: string): Node[] => { const page = homeOf(id); return page ? chainOf(page.root, id) : []; };
/** The colours the open slide is drawn with, or the slide of a part. */
export const tokensNow = (id?: string): Design['tokens'] => { const d = design(); return d ? pageTokens(d, (id ? homeOf(id) : null) ?? pageNow() ?? undefined) : {}; };
/** The linked part a part is or is in. */
export const linkOf = (id: string): Node | null => { const d = design(); return (d && linkedAround(d, id)?.root) || null; };
/** Locked by the user, by itself or with the group it is in. */
export const isPinned = (id: string | null): boolean => !!id && chainNow(id).some((n) => n.pinned);

/** The part with everything grouped with it. */
export function withGroup(id: string): string[] {
  const group = nodeOf(id)?.group;
  const page = pageNow();
  if (!group || !page) return [id];
  return [...walkNodes(page.root)].filter((n) => n.group === group).map((n) => n.id);
}

export const activeDoc = (): Document | null => now.docOf(now.pageId());
export const elementFor = (id: string | null): Element | null => { const doc = activeDoc(); return id && doc ? elementOf(doc, id) : null; };
/** A part to be changed live, or null when it is not on the open slide. */
export function livePart(id: string): LivePart | null {
  const [el, node, ctx] = [elementFor(id), nodeOf(id), now.ctx()];
  return el && node && ctx ? new LivePart(el, node, ctx, tokensNow(id)) : null;
}

export const nameOf = (id: string): string => {
  const node = nodeOf(id);
  if (!node) return '';
  const kind = 'type' in node && node.type && node.type !== 'element' ? node.type : 'tag' in node ? (node.runs ? 'text' : node.tag === 'svg' ? 'drawing' : 'part') : 'part';
  const label = node.name ?? node.role ?? kind;
  return label.charAt(0).toUpperCase() + label.slice(1);
};
/** “Title”, or “3 parts”. */
export const nameAll = (ids: string[]): string => (ids.length === 1 ? nameOf(ids[0]!) : `${ids.length} parts`);
