'use client';

import { CANVAS, type Asset, type ElementNode, type IconNode, type ImageNode, type Node, type Operation } from '@vb/schema';
import { api, ApiError } from './api';
import { topLayer } from './copies';
import { settleGestures } from './gestures';
import { newPartId } from './ids';
import { said } from './look';
import { idOf, isText } from './pick';
import { groundOf, readsOnGround } from './room';
import { activeDoc, elementFor, redraw } from './slides';
import { edit, learn, learnIcons, nodeOf, notify, pageNow, select, useCarousel } from './store';
import { startTyping, stopTyping } from './typing';
import { useUi } from './ui';

/** New parts, in the fonts, sizes and colours the carousel already has. They stand in the middle of the slide, on top. */

export type TextKind = 'title' | 'subtitle' | 'body';
export type ShapeKind = 'box' | 'rounded' | 'circle' | 'line' | 'arrow';
const FONT = { title: 'heading', subtitle: 'secondary', body: 'body' } as const;
/** Used when the carousel has no style sheet of its own. */
const SIZE = { title: 96, subtitle: 52, body: 36 };
const SHEET = { title: ['title', 'coverTitle'], subtitle: ['item', 'body'], body: ['body', 'item'] } as const;
const WORDS = { title: 'Add a title', subtitle: 'Add a subtitle', body: 'Add some text' };

/** The colour most words on this slide have, so that new ones can be read on its background. */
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

function insert(node: Node, label: string): string | null {
  settleGestures();
  stopTyping();
  const page = pageNow();
  if (!page) return null;
  const op: Operation = { op: 'insert', parentId: page.root.id, node };
  if (!edit([op], { label })) return null;
  redraw(page.id, true);
  select(node.id);
  // Whoever adds one part often adds another.
  if (useUi.getState().tab?.tab === 'add') useUi.setState({ tab: { tab: 'add', for: node.id } });
  return node.id;
}

const layer = (): Record<string, string> => { const z = topLayer(); return z ? { 'z-index': String(z) } : {}; };
const placed = (w: number, h: number): Record<string, string> => ({ position: 'absolute', left: `${(CANVAS.w - w) / 2}px`, top: `${Math.round((CANVAS.h - h) / 2)}px`, width: `${w}px`, ...layer() });

export function addText(kind: TextKind): void {
  const sizes = useCarousel.getState().loaded?.sheet?.sizes ?? {};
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

export function addShape(kind: ShapeKind): void {
  const id = newPartId();
  if (kind === 'line' || kind === 'arrow') {
    const ink = inkHere();
    const child = (n: number, tag: string, attrs: Record<string, string>): ElementNode => ({ id: `${id}n${n}`, tag, attrs: { stroke: ink, 'stroke-width': '6', 'stroke-linecap': 'round', fill: 'none', ...attrs } });
    insert({
      id, tag: 'svg', name: kind === 'line' ? 'Line' : 'Arrow', attrs: { viewBox: '0 0 480 40' }, style: { ...placed(480, 40), height: '40px', overflow: 'visible' },
      children: [child(1, 'line', { x1: '4', y1: '20', x2: '476', y2: '20' }), ...(kind === 'arrow' ? [child(2, 'polyline', { points: '456,4 476,20 456,36', 'stroke-linejoin': 'round' })] : [])],
    }, `Add ${kind}`);
    return;
  }
  const [w, h] = kind === 'circle' ? [320, 320] : [480, 320];
  insert({
    id, tag: 'div', name: kind === 'circle' ? 'Circle' : 'Box',
    style: { ...placed(w, h), height: `${h}px`, 'box-sizing': 'border-box', background: '$accent', ...(kind === 'box' ? {} : { 'border-radius': kind === 'circle' ? '50%' : '32px' }) },
  }, 'Add shape');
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

/** Another picture in the same frame. */
export function replacePicture(id: string, asset: Asset): void {
  if (!nodeOf(id) || !elementFor(id)) return;
  edit([['asset', asset.id], ['focus', { x: 0.5, y: 0.5 }], ['zoom', 1]].map(([path, value]): Operation => ({ op: 'set', id, path: path as string, value })), { label: 'Replace picture' });
}

/** Sends a picture of the user to the carousel. Says what is wrong when it cannot be used. */
export async function uploadPicture(file: File): Promise<Asset | null> {
  const { loaded } = useCarousel.getState();
  if (!loaded) return null;
  try {
    const asset = await api.upload(loaded.projectId, await pictureFile(file));
    if (useCarousel.getState().loaded?.projectId !== loaded.projectId) return null;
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

/** Words from somewhere else, as a text of this carousel. */
export function addWords(text: string): void {
  const words = text.replace(/\r\n?/g, '\n').trim().slice(0, 2000);
  if (!words) return;
  const size = useCarousel.getState().loaded?.sheet?.sizes?.body ?? SIZE.body;
  insert({
    id: newPartId(), tag: 'p', name: 'Text', runs: [{ text: words }],
    style: { ...placed(760, size * 3), margin: '0', 'font-family': 'var(--font-body)', 'font-weight': 'var(--weight-body)', 'font-size': `${size}px`, 'line-height': '1.35', color: inkHere() },
  }, 'Paste text');
}
