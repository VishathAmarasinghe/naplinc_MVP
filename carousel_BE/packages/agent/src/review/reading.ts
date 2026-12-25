import { checkWordPixels, readableOn } from '@vb/checks';
import type { RenderCtx } from '@vb/renderer';
import { mix, pageTokens, walkNodes, type Design, type ElementNode, type Hex, type Page, type PageMeasurement } from '@vb/schema';
import { pictureShots } from '../nodes/check.ts';
import { measureWith, serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

/** `use`: a colour of the palette (or black or white) that reads there; null when only a calmer ground helps. */
export type HardToRead = { pageId: string; nodeId: string; name: string; message: string; ratio?: number; use: string | null; /** Only the words in the accent colour are hard to read: a shade of it that reads. The others stay. */ words?: Hex };

/** The colours to try, the slide's own text colours first. */
const TRY = ['ink', 'on-accent', 'on-accent2', 'bg'];

/** Shades of a colour from the nearest to the farthest, lighter and darker in turn. */
const shadesOf = (hex: Hex): Hex[] => Array.from({ length: 18 }, (_, i) => mix(hex, i % 2 ? '#FFFFFF' : '#000000', (Math.floor(i / 2) + 1) * 0.1));

/** Every text that is hard to read, read from the pixels: patterns, gradients, pictures and decorations count as they look. */
export async function readingCheck(rt: Runtime, projectId: string, design: Design, pageIds?: string[]): Promise<HardToRead[]> {
  return hardToRead(rt, await serverRenderCtx(rt, projectId, 'export'), design, pageIds);
}

/** The same for slides that belong to no project yet. */
export async function hardToRead(rt: Pick<Runtime, 'measurer'>, ctx: RenderCtx, design: Design, pageIds?: string[]): Promise<HardToRead[]> {
  const measured = await measureWith(rt, ctx, design, pageIds);
  return (await Promise.all(design.pages.filter((p) => measured[p.id]).map((page) => hardOnPage(rt, design, page, measured[page.id]!)))).flat();
}

/** The same for one slide that is measured already. */
export async function hardOnPage(rt: Pick<Runtime, 'measurer'>, design: Design, page: Page, { html, m }: { html: string; m: PageMeasurement }): Promise<HardToRead[]> {
  if (!m.nodes.some((n) => n.kind === 'text')) return [];
  const shots = await pictureShots(rt, html);
  const tokens = pageTokens(design, page);
  const ownWords = new Set([...walkNodes(page.root)].filter((n) => (n as ElementNode).runs?.some((r) => r.color || r.mark === 'accent')).map((n) => n.id));
  const names = TRY.filter((t) => tokens[t]);
  return checkWordPixels(m, shots).flatMap((item): HardToRead[] => {
    const node = m.nodes.find((n) => n.id === item.nodeId);
    if (!node) return [];
    const own = node.color?.toUpperCase();
    const family = [tokens.accent, tokens.accent2].find((c) => c && c.toUpperCase() === own) ?? (own && [tokens['accent-dark'], tokens['accent-light']].some((c) => c?.toUpperCase() === own) ? tokens.accent : undefined);
    // The accent stays the accent: a shade of it that reads comes before any other colour.
    const shade = family ? readableOn(node, shots, shadesOf(family as Hex)) : null;
    const plain = ownWords.has(node.id) && !shade && tokens.accent && own && readableOn(node, shots, [own as Hex]);
    const words = plain ? readableOn(node, shots, shadesOf(tokens.accent as Hex)) : null;
    const hex = shade ?? readableOn(node, shots, [...names.map((t) => tokens[t]!), '#FFFFFF' as Hex, '#111111' as Hex]
      // In its own colour it is hard to read already, for example because it is see-through; unless only some words have another.
      .filter((x) => ownWords.has(node.id) || x.toUpperCase() !== node.color?.toUpperCase()));
    const name = names.find((t) => tokens[t] === hex);
    return [{ pageId: page.id, nodeId: node.id, name: node.name ?? 'Text', message: item.message, ...(item.measured?.ratio !== undefined ? { ratio: item.measured.ratio } : {}), use: hex ? (name && !shade ? `$${name}` : hex) : null, ...(words ? { words } : {}) }];
  });
}
