import { apply, spread } from '@vb/ops';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { DECORATIONS, type BrandKit, type Design, type Node, type Operation, type SkippedOp } from '@vb/schema';
import { backToPlace, group, setHidden, setPinned, ungroup } from '../actions.ts';
import { align, spread as spreadOut } from '../align.ts';
import { putMyBrand, setForm, showOn, showSign } from '../brand.ts';
import { duplicate } from '../copies.ts';
import { addDecoration, addPair, linkTo, mirror, putAt, setFilling, setOver } from '../decorate.ts';
import { frameOf } from '../geometry.ts';
import { shiftLayer } from '../layers.ts';
import { morphPage } from '../morph.ts';
import { addEmoji, addIcon, addPicture, addShape, addText, replacePicture } from '../parts.ts';
import { placeAt, scaleBy, sizeTo, turnTo } from '../place.ts';
import { elementFor, nodeOf, setStage } from '../stage.ts';
import { paint, putStyle, setStrength, takeStyle } from '../style.ts';
import { NEW, type BenchInput, type BenchOutput, type BenchStep, type HandCommand } from './commands.ts';

/** Runs in the server's browser: every slide in a frame of its own, as in the editor, and a carousel that lives only here. */

const ready = async (doc: Document) => {
  await doc.fonts.ready;
  await Promise.all(Array.from(doc.images).map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
};

async function run(input: BenchInput): Promise<BenchOutput> {
  let now: Design = input.design;
  let ops: Operation[] = [];
  let opened: string[] = [];
  let skipped: SkippedOp[] = [];
  let open = now.pages[0]!.id;
  let chosen: string[] = [];
  let notices: string[] = [];
  const marks = new Map<string, { design: Design; ops: Operation[]; opened: string[]; skipped: SkippedOp[] }>();

  const { draw } = input;
  const ctx: RenderCtx = {
    brand: draw.brand as BrandKit, icon: (name) => draw.icons[name], assetUrl: (id) => draw.urls[id] ?? id, filesBaseUrl: draw.filesBaseUrl, mode: 'canvas',
    assets: Object.fromEntries(Object.entries(input.assets).map(([k, a]) => [k, { width: a.width, height: a.height, brightness: a.brightness }])),
  };
  const docs = new Map<string, Document>();
  const shown = new Map<string, string>();
  await Promise.all(now.pages.map((p) => new Promise<void>((done) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'display:block;border:0;width:1080px;height:1350px';
    frame.onload = () => { docs.set(p.id, frame.contentDocument!); void ready(frame.contentDocument!).then(() => done()); };
    const html = renderPage(now, p.id, ctx);
    shown.set(p.id, html);
    frame.srcdoc = html;
    document.body.append(frame);
  })));
  const redraw = (pageId: string, force = false) => {
    const doc = docs.get(pageId);
    if (!doc || !now.pages.some((p) => p.id === pageId)) return;
    const html = renderPage(now, pageId, ctx);
    if (!force && shown.get(pageId) === html) return;
    morphPage(doc, html);
    shown.set(pageId, html);
  };

  setStage({
    design: () => now, pageId: () => open, scope: () => scope, docOf: (id) => (id && docs.get(id)) || null, ctx: () => ctx,
    sheet: () => input.sheet, assets: () => input.assets, signed: () => input.signed,
    edit(list, opts = {}) {
      const key = opts.key;
      if (key && !marks.has(key)) marks.set(key, { design: now, ops, opened, skipped });
      const out = apply(now, opts.raw ? list : spread(now, list, () => input.here), { author: 'agent', ...(input.asked ? { asked: () => true } : {}) });
      skipped = [...skipped, ...out.skipped];
      if (!out.applied.length) return false;
      now = out.design;
      ops = [...ops, ...out.applied];
      opened = [...opened, ...out.opened.map((o) => o.message)];
      return true;
    },
    closeEdit(key) { if (key) marks.delete(key); else marks.clear(); },
    discardEdit(key) { const was = marks.get(key); if (was) ({ design: now, ops, opened, skipped } = was); marks.delete(key); },
    redraw, notify: (text) => { notices.push(text); }, choose: (ids) => { chosen = ids; },
    learnIcons: (names) => (names.every((n) => draw.icons[n] !== undefined) ? Promise.resolve() : Promise.reject(new Error('unknown icon'))),
    brandPictures: () => Promise.resolve(input.pictures),
  });
  let scope: 'all' | 'one' = 'one';

  let made: string[] = [];
  const steps: BenchStep[] = [];
  for (const c of input.commands) {
    const before = { ops: ops.length, ids: new Set(idsOf(now)) };
    notices = [];
    chosen = [];
    open = c.pageId;
    const ids = 'ids' in c ? c.ids.flatMap((id) => (id === NEW ? made : [id])).filter((id) => nodeOf(id)) : [];
    // A linked part has a copy on the slide it is changed on.
    if ('ids' in c && ids.length) open = pageOf(now, ids[0]!) ?? open;
    scope = c.do === 'decoration' && c.everywhere ? 'all' : 'one';
    await perform(c, ids, input);
    marks.clear();
    for (const p of now.pages) redraw(p.id);
    await Promise.all([...docs.values()].map(ready));
    const fresh = chosen.filter((id) => !before.ids.has(id));
    if (!('ids' in c) || c.do === 'duplicate' || c.do === 'pair') made = fresh;
    steps.push({ made: fresh, changed: ops.length > before.ops, notices });
  }
  return { steps, ops, opened: [...new Set(opened)], skipped };
}

const visit = (n: Node, each: (n: Node) => void): void => { each(n); for (const c of ('children' in n && n.children) || []) visit(c, each); };
function idsOf(d: Design): string[] { const out: string[] = []; for (const p of d.pages) visit(p.root, (n) => out.push(n.id)); return out; }
function pageOf(d: Design, id: string): string | null { for (const p of d.pages) { let hit = false; visit(p.root, (n) => { hit ||= n.id === id; }); if (hit) return p.id; } return null; }

async function perform(c: HandCommand, ids: string[], { assets, kit }: BenchInput): Promise<void> {
  const [id] = ids;
  if ('ids' in c && !id) return;
  switch (c.do) {
    case 'decoration': { const d = DECORATIONS.find((x) => x.slug === c.slug); if (d) addDecoration(d); return; }
    case 'text': addText(c.kind, c.words); return;
    case 'shape': addShape(c.kind); return;
    case 'icon': await addIcon(c.icon); return;
    case 'picture': if (assets[c.asset]) addPicture(assets[c.asset]!); return;
    case 'emoji': addEmoji(c.emoji); return;
    case 'place': placeAt(ids, { x: c.x, y: c.y }); return;
    case 'spot': ids.forEach((x) => putAt(x, c.spot)); return;
    case 'size': if (c.w !== undefined) sizeTo(ids, { w: c.w }); if (c.h !== undefined) sizeTo(ids, { h: c.h }); return;
    case 'scale': scaleBy(ids, c.by); return;
    case 'turn': ids.forEach((x) => { const el = elementFor(x); if (el) turnTo(x, c.angle + (c.more ? frameOf(el).angle : 0)); }); return;
    case 'align': align(ids, c.edge, c.toSlide ?? ids.length === 1); return;
    case 'spread': spreadOut(ids, c.axis); return;
    case 'layer': ids.forEach((x) => shiftLayer(x, c.step)); return;
    case 'group': group(ids); return;
    case 'ungroup': ungroup(ids); return;
    case 'hide': case 'show': setHidden(ids, c.do === 'hide'); return;
    case 'lock': setPinned(ids, true); return;
    case 'duplicate': duplicate(ids); return;
    case 'back_to_place': ids.forEach(backToPlace); return;
    case 'mirror': ids.forEach(mirror); return;
    case 'pair': addPair(id!); return;
    case 'slides': ids.forEach((x) => linkTo(x, c.pageIds)); return;
    case 'over': ids.forEach((x) => setOver(x, c.on)); return;
    case 'fill': ids.forEach((x) => setFilling(x, c.filling)); return;
    case 'paint': ids.forEach((x) => paint(x, c.color)); return;
    case 'strength': ids.forEach((x) => setStrength(x, c.opacity)); return;
    case 'style': { const look = takeStyle(c.from); if (look) putStyle(ids, look); return; }
    case 'replace': if (assets[c.asset]) ids.forEach((x) => replacePicture(x, assets[c.asset]!)); return;
    case 'brand': if (kit) await putMyBrand(kit); return;
    case 'who': if (kit) await showOn(kit, c.pageIds, c.what); return;
    case 'sign': if (kit) await showSign(kit, c.sign, c.pageIds, c.on); return;
    case 'form': if (kit) await setForm(kit, c.form); return;
  }
}

(globalThis as unknown as { benchRun: typeof run }).benchRun = run;
