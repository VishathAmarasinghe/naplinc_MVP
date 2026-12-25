import { apply, backgroundOps, fontOps, groundLayers, lookTrial, paletteOps, recolorOps, withGradient, withPattern, withPicture } from '@vb/ops';
import {
  contrastRatio, MIN_CONTRAST, paletteTokens, surprise, themeTokens,
  type Asset, type BackgroundLayer, type BrandKit, type Color, type Design, type FontChoice, type FontPair, type FontRole, type Gradient, type Hex, type Operation, type PaletteColors, type PatternLayer,
} from '@vb/schema';
import { settleGestures } from './gestures.ts';
import { askReading } from './reading.ts';
import { redraw, showTrial } from './slides.ts';
import { design, edit, pageNow, tokensNow, useEditor } from './store.ts';
import { stopTyping } from './typing.ts';

/** The look of the whole post: colours, fonts, and the background of the open page. One click is one undo step. */

type Make = (d: Design) => Operation[];
const PALETTE = (name: string, colors: PaletteColors): Make => (d) => paletteOps(d, name, colors, 'all');
const FONTS = (pair: Pick<FontPair, 'heading' | 'body'>): Make => (d) => fontOps(d, pair, 'all');
const GROUND = (next: (layers: BackgroundLayer[]) => BackgroundLayer[]): Make => (d) => { const { pageId } = useEditor.getState(); return pageId ? backgroundOps(d, next, { pageId }) : []; };
/** Colours of single pages give way to those of the whole post. */
const samePages = (d: Design): Operation[] => d.pages.flatMap((p): Operation[] => (p.tokens ? [{ op: 'setPage', pageId: p.id, tokens: null }] : []));
export const looks = {
  palette: PALETTE, fonts: FONTS, ground: GROUND,
  gradient: (g: Gradient | null) => GROUND((l) => withGradient(l, g)),
  pattern: (p: PatternLayer | null) => GROUND((l) => withPattern(l, p)),
  /** The brand's own colours. What a theme leaves out is made from its main ones, so no part loses its colour. */
  theme: (brand: BrandKit, theme: string): Make => (d) => {
    const own = themeTokens(brand, theme);
    return [{ op: 'connect' }, { op: 'setTheme', theme, tokens: { ...d.tokens, ...paletteTokens(mainColors(own)), ...own } }, ...samePages(d)];
  },
};

export const mainColors = (t: Record<string, Hex>): PaletteColors => ({ bg: t.bg!, ink: t.ink!, accent: t.accent!, ...(t.accent2 ? { accent2: t.accent2 } : {}) });

/** What is half done goes into the queue before something else begins. */
function settleAll(): void {
  stopTyping();
  settleGestures();
  endPreview();
}

/** `key`: a slider, whose steps are one undo step. */
export function change(make: Make, label: string, key?: string): void {
  settleAll();
  const d = design();
  if (!d) return;
  const ops = make(d);
  if (ops.length && edit(ops, { label, ...(key ? { key } : {}) })) askReading();
}

// ── Pointing at something shows it on the page ───────────────────────────────────────────────────────────────────

/** The open design with its fixed codes connected: the slow part of a trial, the same for everything that is pointed at. */
const connected = new WeakMap<Design, Design>();
function ready(d: Design): Design {
  const known = connected.get(d) ?? lookTrial(d, [{ op: 'connect' }]);
  connected.set(d, known);
  return known;
}
let trial = 0;
let shows = false;
export function preview(make: Make): void {
  cancelAnimationFrame(trial);
  trial = requestAnimationFrame(() => {
    const [d, { pageId, editing }] = [design(), useEditor.getState()];
    if (!d || !pageId || editing) return;
    shows = true;
    const from = make(d).some((o) => o.op === 'connect') ? ready(d) : d;
    showTrial(pageId, lookTrial(from, make(from)));
  });
}
export function endPreview(): void {
  cancelAnimationFrame(trial);
  const { pageId } = useEditor.getState();
  if (shows && pageId) redraw(pageId, true);
  shows = false;
}
export const pointing = (make: Make) => ({ onPointerEnter: () => preview(make), onPointerLeave: endPreview, onFocus: () => preview(make), onBlur: endPreview });

// ── Colours ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** What must stay readable on what. */
const PAIRS = [['on-accent', 'accent'], ['on-accent2', 'accent2'], ['ink-muted', 'bg'], ['ink-muted', 'panel'], ['panel', 'ink']] as const;

/**
 * One main colour chosen by hand. The colours made from it follow; one that was set apart stays, as long as it can be read.
 * It counts as the user's own: the agents leave it.
 */
export function ownColor(role: keyof PaletteColors, value: Hex): Make {
  return (d) => {
    const now = { ...d.tokens, ...tokensNow() } as Record<string, Hex>;
    const was = paletteTokens(mainColors(now));
    const next = paletteTokens({ ...mainColors(now), [role]: value });
    const tokens: Record<string, Hex> = { ...now };
    for (const [k, v] of Object.entries(next)) if (k === role || k.startsWith(`${role}-`) || tokens[k] === undefined || tokens[k] === was[k]) tokens[k] = v;
    for (const [k, on] of PAIRS) if (contrastRatio(tokens[k]!, tokens[on]!) < MIN_CONTRAST) tokens[k] = next[k]!;
    return [{ op: 'connect' }, { op: 'setTheme', theme: 'own', tokens }, { op: 'setToken', name: role, value }, ...samePages(d)];
  };
}
export const recolor = (from: Hex, to: Color): void => change((d) => recolorOps(d, from, to), 'Change colour', 'recolor');

export function setRoleFont(role: FontRole, font: FontChoice): void {
  change((d) => [{ op: 'connect' }, { op: 'setFont', role, font }, ...d.pages.flatMap((p): Operation[] => (p.fonts?.[role] ? [{ op: 'setPage', pageId: p.id, fonts: Object.fromEntries(Object.entries(p.fonts).filter(([k]) => k !== role)) }] : []))], 'Change font');
}

// ── Layers behind the page ───────────────────────────────────────────────────────────────────────────────────────

export const layersNow = (): BackgroundLayer[] => { const page = pageNow(); return page ? groundLayers(page) : []; };
export const changeLayer = (index: number, next: BackgroundLayer, label: string, key?: string): void => change(GROUND((l) => l.map((x, i) => (i === index ? next : x))), label, key);
export const moveLayer = (index: number, by: 1 | -1): void => change(GROUND((l) => { const out = [...l]; const [x] = out.splice(index, 1); out.splice(index + by, 0, x!); return out; }), 'Move background layer');
export const removeLayer = (index: number): void => change(GROUND((l) => l.filter((_, i) => i !== index)), 'Remove background layer');
export const addLayer = (layer: BackgroundLayer): void => change(GROUND((l) => [...l, layer]), 'Add background layer');
/** The picture with a colour over it, so that the words can still be read. */
export const addPictureBehind = (asset: Asset): void => change(GROUND((l) => withPicture(l, asset.id)), 'Picture behind the post');

// ── Surprise me ──────────────────────────────────────────────────────────────────────────────────────────────────

export function surpriseMe(): void {
  const d = design();
  if (!d) return;
  const s = surprise(Math.random, { palette: d.theme });
  change((now) => {
    const ops: Operation[] = [];
    let at = now;
    // Each step is made on what the one before leaves.
    for (const make of [PALETTE(s.palette.slug, s.palette.colors), FONTS(s.fonts), GROUND((l) => withPattern(withGradient(l, s.gradient), s.pattern ? { type: 'pattern', pattern: s.pattern.slug, color: s.pattern.color, opacity: 0.12, fade: s.pattern.fade } : null))]) {
      const next = make(at);
      ops.push(...next);
      at = apply(at, next, { author: 'user' }).design;
    }
    return ops;
  }, 'Surprise me');
}
