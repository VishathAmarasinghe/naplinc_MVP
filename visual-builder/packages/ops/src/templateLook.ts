import { alternateTokens, isGroundDrawing, paletteTokens, placeAt, type Design, type ElementNode, type Operation, type TemplateLook } from '@vb/schema';
import { copyNode } from './copy.ts';
import { backgroundOps, paletteOps, type Scope } from './look.ts';

/** Behind everything on the slide. The slide gets an order of its own, so that this is not behind the slide itself. */
const BEHIND = { 'z-index': '-1' };

export type TemplateLookOptions = {
  /** Makes the id of a new part. */
  newId: () => string;
  /** Slides that take no drawing behind them, because words on it could not be read. */
  plain?: ReadonlySet<string>;
};

/**
 * The look of a template on a carousel or on one slide: colours, fonts, ground and the drawings behind it. The words and
 * their places stay. What another template or an agent had drawn behind the whole slide gives way.
 */
export function templateLookOps(design: Design, look: TemplateLook, scope: Scope, { newId, plain }: TemplateLookOptions): Operation[] {
  const tokens = paletteTokens(look.colors);
  const all = scope === 'all';
  // A slide's own colours give way to those of the template's ground, set below.
  const colours = paletteOps(design, look.slug, look.colors, scope).filter((o) => !all || o.op !== 'setPage');
  const fonts: Operation[] = all ? (Object.keys(look.fonts) as (keyof TemplateLook['fonts'])[]).map((role) => ({ op: 'setFont', role, font: look.fonts[role] })) : [{ op: 'setPage', pageId: scope.pageId, fonts: look.fonts }];
  const grounds = backgroundOps(design, () => [{ type: 'solid', color: '$bg' }], scope);
  const pages = design.pages.flatMap((page, i): Operation[] => {
    if (!all && page.id !== scope.pageId) return [];
    const place = placeAt(i, design.pages.length);
    const ground = look.grounds[place][place === 'middle' ? (i - 1) % look.grounds.middle.length : 0]!;
    const drawings = plain?.has(page.id) ? [] : ground.decorations;
    const own = ground.color === 'accent' ? alternateTokens(tokens, 'accent') : null;
    return [
      ...(own || (all && page.tokens) ? [{ op: 'setPage' as const, pageId: page.id, tokens: own }] : []),
      ...(all && page.fonts ? [{ op: 'setPage' as const, pageId: page.id, fonts: null }] : []),
      ...(page.root.children ?? []).filter(isGroundDrawing).map((n): Operation => ({ op: 'delete', id: n.id })),
      ...(drawings.length && page.root.style?.['z-index'] === undefined ? [{ op: 'set' as const, id: page.root.id, path: 'style.z-index', value: '0' }] : []),
      // Each goes to the very back, so the last one is put there first.
      ...[...drawings].reverse().map((n): Operation => { const { node } = copyNode(n, newId()); return { op: 'insert', parentId: page.root.id, afterId: null, node: { ...(node as ElementNode), style: { ...(node as ElementNode).style, ...BEHIND } } }; }),
    ];
  });
  return [...colours, ...fonts, ...grounds, ...pages];
}
