import { alternateTokens, ALTERNATES, paletteProblem, paletteTokens, type Alternate, type BackgroundLayer, type Design, type DesignFonts, type FontPair, type Hex, type Operation, type Page, type PaletteColors } from '@vb/schema';
import { apply } from './apply.ts';
import { cssGradient } from './cssGradient.ts';
import { deepEqual } from './inverse.ts';

/** A change of the look as operations: for all slides, or for the one given. The canvas and the agents make it the same way. */

export type Scope = { pageId: string } | 'all';

/** Whether a slide has the colours that "every second slide" gave it. */
export const alternateOf = (design: Pick<Design, 'tokens'>, page: Pick<Page, 'tokens'>): Alternate | null =>
  (page.tokens ? ALTERNATES.find((k) => deepEqual(page.tokens, alternateTokens(design.tokens, k))) ?? null : null);

/** New colours. Slides that alternate go on alternating, in the new colours; other colours of single slides give way. */
export function paletteOps(design: Design, name: string, colors: PaletteColors, scope: Scope): Operation[] {
  const made = paletteTokens(colors);
  if (scope !== 'all') return [{ op: 'connect' }, { op: 'setPage', pageId: scope.pageId, tokens: made }];
  const tokens: Record<string, Hex> = { ...design.tokens, ...made };
  return [
    { op: 'connect' },
    // Hard to read, and still what the user wants: it is said, not refused.
    paletteProblem(colors) ? { op: 'setTheme', theme: name, tokens } : { op: 'setPalette', palette: name, colors },
    ...design.pages.flatMap((p): Operation[] => { const kind = alternateOf(design, p); return p.tokens ? [{ op: 'setPage', pageId: p.id, tokens: kind ? alternateTokens(tokens, kind) : null }] : []; }),
  ];
}

export function fontOps(design: Design, pair: Pick<FontPair, 'heading' | 'body'>, scope: Scope): Operation[] {
  const fonts: DesignFonts = { heading: pair.heading, secondary: pair.heading, body: pair.body, accent: pair.heading };
  if (scope !== 'all') return [{ op: 'connect' }, { op: 'setPage', pageId: scope.pageId, fonts }];
  return [
    { op: 'connect' },
    ...(Object.keys(fonts) as (keyof DesignFonts)[]).map((role): Operation => ({ op: 'setFont', role, font: fonts[role]! })),
    ...design.pages.flatMap((p): Operation[] => (p.fonts ? [{ op: 'setPage', pageId: p.id, fonts: null }] : [])),
  ];
}

/** Every second slide in other colours, or all in the same again. */
export function alternateOps(design: Design, kind: Alternate | null): Operation[] {
  return [{ op: 'connect' }, ...design.pages.flatMap((p, i): Operation[] => {
    const tokens = kind && i % 2 ? alternateTokens(design.tokens, kind) : null;
    return deepEqual(p.tokens ?? null, tokens) ? [] : [{ op: 'setPage', pageId: p.id, tokens }];
  })];
}

/** New layers behind the slides. A colour drawn on the slide's own box would hide them: it goes. */
export function backgroundOps(design: Design, change: (layers: BackgroundLayer[], page: Page) => BackgroundLayer[], scope: Scope): Operation[] {
  return design.pages.filter((p) => scope === 'all' || p.id === scope.pageId).flatMap((p): Operation[] => {
    const own = ownGround(p);
    const layers = change(own ? own.layers : p.background, p);
    if (deepEqual(layers, p.background) && !own) return [];
    return [{ op: 'setBackground', pageId: p.id, layers }, ...(own?.ops ?? [])];
  });
}

/** The layers behind a page as they are seen: a ground drawn on the page's own box counts as one. */
export const groundLayers = (p: Page): BackgroundLayer[] => ownGround(p)?.layers ?? p.background;

/** The ground a slide draws on its own box instead of behind it, as a layer. */
function ownGround(p: Page): { layers: BackgroundLayer[]; ops: Operation[] } | null {
  const style = p.root.style ?? {};
  const keys = (['background', 'background-image', 'background-color'] as const).filter((k) => style[k] !== undefined);
  if (!keys.length) return null;
  const ops = keys.map((k): Operation => ({ op: 'set', id: p.root.id, path: `style.${k}`, value: undefined }));
  const gradient = cssGradient(style[keys[0]!]!);
  if (gradient) return { layers: [gradient], ops };
  const m = /^(?:\$([a-z][\w-]*)|var\(--([a-z][\w-]*)\)|(#[0-9a-f]{6}))$/i.exec(style[keys[0]!]!.trim());
  if (!m) return null;
  const color = (m[3] ? m[3].toUpperCase() : `$${m[1] ?? m[2]}`) as Hex;
  return { layers: [{ type: 'solid', color }], ops };
}

/** The design as it would be, to show it before anything is changed. */
export const lookTrial = (design: Design, ops: Operation[]): Design => apply(design, ops, { author: 'user' }).design;
