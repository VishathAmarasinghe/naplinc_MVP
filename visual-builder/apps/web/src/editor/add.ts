import { getBlock } from '@vb/blocks';
import { collectIconNames } from '@vb/renderer';
import { copyNode, decorationNode, lineNode } from '@vb/ops';
import { CANVAS, ColorSchema, EMPTY_PICTURE, gridBoxes, walkNodes, type Asset, type BlockName, type BlockNode, type CURVES, type Design, type ElementNode, type IconNode, type ImageNode, type Node, type Operation, type PictureFrame, type PictureGrid, type ReadyLine, type Shape } from '@vb/schema';
import { api, ApiError } from './api.ts';
import { topLayer } from './copies.ts';
import { settleGestures } from './gestures.ts';
import { boxOf } from './geometry.ts';
import { newGroupId, newPartId } from './ids.ts';
import { said } from './look.ts';
import { blockName } from './names.ts';
import { idOf, isText } from './pick.ts';
import { groundOf, readsOnGround } from './room.ts';
import { activeDoc, elementFor, redraw } from './slides.ts';
import { edit, learn, learnIcons, choose, closeEdit, isPinned, nodeOf, notify, pageNow, select, useEditor } from './store.ts';
import type { TextGroup } from './text-groups.ts';
import { startTyping, stopTyping } from './typing.ts';

/** New parts, in the fonts, sizes and colours the post already has. They stand in the middle of the page, on top. */

export type TextKind = 'title' | 'subtitle' | 'body';
const FONT = { title: 'heading', subtitle: 'secondary', body: 'body' } as const;
/** Used when the post has no style sheet of its own. */
const SIZE = { title: 96, subtitle: 52, body: 36 };
const SHEET = { title: ['title', 'coverTitle'], subtitle: ['item', 'body'], body: ['body', 'item'] } as const;
const WORDS = { title: 'Add a title', subtitle: 'Add a subtitle', body: 'Add some text' };

/** The colour most words on this page have, so that new ones can be read on its background. */
export function inkHere(doc: Document | null = activeDoc()): string {
  const count = new Map<string, number>();
  const ground = doc && groundOf(doc);
  for (const el of Array.from(doc?.querySelectorAll('[data-vb-id]') ?? [])) {
    if (!isText(el) || el.closest('svg') || !readsOnGround(el, ground)) continue;
    const color = said(idOf(el), 'color');
    if (color) count.set(color, (count.get(color) ?? 0) + (el.textContent?.length ?? 0));
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '$ink';
}

function insert(node: Node, label: string, key?: string): string | null {
  settleGestures();
  stopTyping();
  const page = pageNow();
  if (!page) return null;
  const op: Operation = { op: 'insert', parentId: page.root.id, node };
  if (!edit([op], { label, ...(key ? { key, idleMs: 60_000 } : {}) })) return null;
  redraw(page.id, true);
  select(node.id);
  return node.id;
}

const layer = (): Record<string, string> => { const z = topLayer(); return z ? { 'z-index': String(z) } : {}; };
const placed = (w: number, h: number): Record<string, string> => ({ position: 'absolute', left: `${(CANVAS.w - w) / 2}px`, top: `${Math.round((CANVAS.h - h) / 2)}px`, width: `${w}px`, ...layer() });

export function addText(kind: TextKind): void {
  const sizes = useEditor.getState().loaded?.sheet?.sizes ?? {};
  const size = SHEET[kind].map((k) => sizes[k]).find((v) => v) ?? SIZE[kind];
  const node: ElementNode = {
    id: newPartId(), tag: kind === 'title' ? 'h2' : 'p', name: kind === 'title' ? 'Title' : kind === 'subtitle' ? 'Subtitle' : 'Text',
    style: {
      ...placed(760, size * 1.3), margin: '0', 'font-family': `var(--font-${FONT[kind]})`, 'font-weight': `var(--weight-${FONT[kind]})`,
      'font-size': `${size}px`, 'line-height': kind === 'title' ? '1.1' : '1.35', color: inkHere(),
    },
    runs: [{ text: WORDS[kind] }],
  };
  const id = insert(node, `Add ${WORDS[kind].split(' ').at(-1)}`);
  if (id) startTyping(id, undefined, true);
}

/** Shapes that are boxes: they take a border and words like every box, and any size. */
const BOXES: Record<string, string | null> = { square: null, 'square-round': '40px', disc: '50%', ellipse: '50%', capsule: '999px' };

export function addShape(s: Shape): void {
  const id = newPartId();
  const k = Math.min(1, 360 / Math.max(s.w, s.h));
  const [w, h] = [Math.round(s.w * k), Math.round(s.h * k)];
  const place = { ...placed(w, h), height: `${h}px` };
  if (s.slug in BOXES) {
    const round = BOXES[s.slug];
    insert({ id, tag: 'div', name: s.name, style: { ...place, 'box-sizing': 'border-box', background: '$accent', ...(round ? { 'border-radius': round } : {}) } }, `Add ${s.name.toLowerCase()}`);
    return;
  }
  const node = decorationNode({ ...s, group: 'Marks' }, id, { x: 0, y: 0, w, h });
  delete node.role;
  // It may be made wider or higher on its own.
  insert({ ...node, attrs: { ...node.attrs, preserveAspectRatio: 'none' }, style: { ...place, overflow: 'visible' } }, `Add ${s.name.toLowerCase()}`);
}

export function addLine(l: ReadyLine): void {
  const node = lineNode(l.name, l.look, newPartId(), { x: (CANVAS.w - 480) / 2, y: (CANVAS.h - 40) / 2, w: 480 }, inkHere());
  insert({ ...node, style: { ...node.style, ...layer() } }, `Add ${l.name.toLowerCase()}`);
}
export function addCurve(c: (typeof CURVES)[number]): void {
  const node = decorationNode({ ...c, group: 'Marks' }, newPartId(), { x: (CANVAS.w - c.w) / 2, y: Math.round((CANVAS.h - c.h) / 2), w: c.w, h: c.h });
  delete node.role;
  const path = node.children![0] as ElementNode;
  path.attrs = { ...path.attrs, stroke: inkHere() };
  insert({ ...node, style: { ...node.style, ...layer() } }, `Add ${c.name.toLowerCase()}`);
}

/** Words that belong together, in the fonts and colours of the post. They are ordinary texts in a box. */
export function addTextGroup(g: TextGroup): void {
  const [id, ink] = [newPartId(), inkHere()];
  insert({
    id, tag: 'div', name: g.name, style: { ...placed(g.w, g.h), display: 'flex', 'flex-direction': 'column', gap: `${g.gap}px`, ...g.box },
    children: g.lines.map((x, i): ElementNode => ({
      id: `${id}n${i + 1}`, tag: 'p', name: x.name,
      style: { margin: '0', 'font-family': `var(--font-${x.font})`, 'font-weight': `var(--weight-${x.font})`, 'font-size': `${x.size}px`, 'line-height': x.size > 60 ? '1.08' : '1.35', color: x.color ?? ink, ...x.style },
      ...(x.list ? { list: x.list } : {}), runs: [{ text: x.text }],
    })),
  }, `Add ${g.name.toLowerCase()}`);
}

/** The icons a part shows. */
export const iconsOf = (node: Node): string[] => collectIconNames({ pages: [{ root: { id: 'x', tag: 'div', children: [node] } }] } as unknown as Design);

/** A chart or a table with its examples, in words that can be read on this page. */
export function addDrawn(block: 'chart' | 'table', design: string, name: string, data: Record<string, unknown>): void {
  const ink = ColorSchema.safeParse(inkHere());
  addBlock(block, { design, name, data: { ...data, ...(ink.success && ink.data !== '$ink' ? { ink: ink.data } : {}) } });
}

/** One of the blocks with words to replace. It stands free on the page. */
export function addBlock(block: BlockName, own?: { design: string; name: string; data: unknown }): void {
  const def = getBlock(block);
  const name = own?.name ?? blockName(block);
  const w = 860;
  const node = { id: newPartId(), type: 'block', name, block, design: own?.design ?? def.designs[0]!, data: structuredClone(own?.data ?? def.sample), position: { ...free(w, 420), w } } as BlockNode;
  const fresh = copyNode(node, node.id).node as BlockNode;
  const [label, key] = [`Add ${name.toLowerCase()}`, `add:${node.id}`];
  if (!insert({ ...fresh, position: node.position! }, label, key)) return;
  middle(node.id, label, key);
  closeEdit(key);
  // The panel has them already; whoever is faster than it sees them a moment later.
  const icons = iconsOf(fresh);
  if (icons.length) void learnIcons(icons).then(() => { const page = pageNow(); if (page) redraw(page.id, true); }, () => undefined);
}

/** In the middle of the page once its height is known. */
function middle(id: string, label: string, key: string): void {
  const [el, node] = [elementFor(id), nodeOf(id)];
  if (!el || !node?.position) return;
  const y = Math.max(24, Math.round((CANVAS.h - boxOf(el).h) / 2));
  if (y !== node.position.y) edit([{ op: 'set', id, path: 'position.y', value: y }], { label, key });
}

const free = (w: number, h: number) => ({ x: Math.round((CANVAS.w - w) / 2), y: Math.round((CANVAS.h - h) / 2), w, z: topLayer(), home: { parentId: pageNow()!.root.id, afterId: null } });

export async function addIcon(name: string): Promise<void> {
  await learnIcons([name]).catch(() => undefined);
  if (!pageNow()) return;
  const size = 160;
  insert({ id: newPartId(), type: 'icon', name: 'Icon', icon: name as IconNode['icon'], size, color: '$accent', position: free(size, size) } as IconNode, 'Add icon');
}

export function addPicture(asset: Asset): void {
  if (!pageNow()) return;
  const w = Math.min(640, asset.width);
  const k = Math.min(1, 760 / ((w * asset.height) / asset.width));
  const [fw, fh] = [Math.round(w * k), Math.round(((w * asset.height) / asset.width) * k)];
  insert({ id: newPartId(), type: 'image', name: 'Picture', asset: asset.id, frame: { w: fw, h: fh, shape: 'rect' }, focus: { x: 0.5, y: 0.5 }, zoom: 1, position: free(fw, fh) } as ImageNode, 'Add picture');
}

const emptyFrame = (shape: ImageNode['frame']['shape'], box: { x: number; y: number; w: number; h: number }, more: Partial<ImageNode> = {}): ImageNode => ({
  id: newPartId(), type: 'image', name: 'Photo frame', asset: EMPTY_PICTURE, frame: { w: box.w, h: box.h, shape }, focus: { x: 0.5, y: 0.5 }, zoom: 1, position: { ...free(box.w, box.h), ...box, h: undefined }, ...more,
} as ImageNode);
const withoutHeight = (n: ImageNode): ImageNode => { const { h: _h, ...position } = n.position!; return { ...n, position }; };

/** A frame that waits for its picture. */
export function addFrame(f: PictureFrame): void {
  if (pageNow()) insert(withoutHeight(emptyFrame(f.shape, { x: Math.round((CANVAS.w - f.w) / 2), y: Math.round((CANVAS.h - f.h) / 2), w: f.w, h: f.h })), `Add frame ${f.name.toLowerCase()}`);
}

/** Several frames that belong together. */
export function addGrid(g: PictureGrid): void {
  settleGestures();
  stopTyping();
  const page = pageNow();
  if (!page) return;
  const group = newGroupId();
  const nodes = gridBoxes(g, { x: 140, y: 275, w: 800, h: 800 }, 16).map((b) => withoutHeight(emptyFrame('rect', b, { group })));
  if (!edit(nodes.map((node): Operation => ({ op: 'insert', parentId: page.root.id, node })), { label: `Add grid of ${nodes.length} photos` })) return;
  redraw(page.id, true);
  choose(nodes.map((n) => n.id));
}

export const isWaiting = (id: string): boolean => (nodeOf(id) as ImageNode | null)?.asset === EMPTY_PICTURE;
/** The frame the next picture goes into: a chosen one, or with nothing chosen the first on the page. */
export function waitingFrame(): string | null {
  const { chosen } = useEditor.getState();
  const page = pageNow();
  const all = chosen.length ? chosen : page ? [...walkNodes(page.root)].filter((n) => !n.hidden).map((n) => n.id) : [];
  return all.find((id) => isWaiting(id) && !isPinned(id)) ?? null;
}
/** Into a frame that waits, else as a picture of its own. */
export function usePicture(asset: Asset): void {
  const id = waitingFrame();
  if (id) replacePicture(id, asset); else addPicture(asset);
}

/** Another picture in the same frame. */
export function replacePicture(id: string, asset: Asset): void {
  if (!nodeOf(id) || !elementFor(id)) return;
  edit([['asset', asset.id], ['focus', { x: 0.5, y: 0.5 }], ['zoom', 1]].map(([path, value]): Operation => ({ op: 'set', id, path: path as string, value })), { label: 'Replace picture' });
}

/** Sends a picture of the user to the post. Says what is wrong when it cannot be used. */
export async function uploadPicture(file: File): Promise<Asset | null> {
  const { loaded } = useEditor.getState();
  if (!loaded) return null;
  try {
    const asset = await api.upload(loaded.projectId, await pictureFile(file));
    if (useEditor.getState().loaded?.projectId !== loaded.projectId) return null;
    learn({ assets: { [asset.id]: asset } });
    return asset;
  } catch (e) {
    notify(e instanceof ApiError && e.status !== 0 ? e.message : `“${file.name}” could not be uploaded. Check the connection and try again.`);
    return null;
  }
}

/** What can be sent as a picture. */
export const pictureFile = async (file: File): Promise<File> => (file.type === 'image/svg+xml' ? painted(file) : file);

/** An SVG drawing as a picture: it can hold anything, so only what it shows is taken. Large enough to stay sharp. */
async function painted(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth || 512, img.naturalHeight || 512];
    const k = 1600 / Math.max(w, h);
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('empty');
    return new File([blob], file.name.replace(/\.svg$/i, '.png'), { type: 'image/png' });
  } catch {
    throw new ApiError(400, { message: `“${file.name}” could not be read as a drawing.` });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** An emoji as a part: a text, so it is sharp in any size. */
export function addEmoji(emoji: string): void {
  insert({ id: newPartId(), tag: 'p', name: 'Emoji', role: 'decoration', runs: [{ text: emoji }], style: { ...placed(220, 220), margin: '0', 'font-size': '180px', 'line-height': '1.2', 'text-align': 'center' } }, 'Add emoji');
}

/** Opens the file dialog of the computer; null when it is closed without a choice. */
export const chooseFile = (): Promise<File | null> => new Promise((done) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
  input.onchange = () => done(input.files?.[0] ?? null);
  input.oncancel = () => done(null);
  input.click();
});

/** Words from somewhere else, as a text of this post. */
export function addWords(text: string): void {
  const words = text.replace(/\r\n?/g, '\n').trim().slice(0, 2000);
  if (!words) return;
  const size = useEditor.getState().loaded?.sheet?.sizes?.body ?? SIZE.body;
  insert({
    id: newPartId(), tag: 'p', name: 'Text', runs: [{ text: words }],
    style: { ...placed(760, size * 3), margin: '0', 'font-family': 'var(--font-body)', 'font-weight': 'var(--weight-body)', 'font-size': `${size}px`, 'line-height': '1.35', color: inkHere() },
  }, 'Paste text');
}
