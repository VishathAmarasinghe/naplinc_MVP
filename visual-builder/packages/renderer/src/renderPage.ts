import { getBlock } from '@vb/blocks';
import { catalogFont, EMPTY_PICTURE, pageFonts, pageTokens, walkNodes, type Design, type ElementNode, type Node } from '@vb/schema';
import { renderBackground } from './background.ts';
import type { RenderCtx } from './context.ts';
import { renderNode, type NodeEnv } from './nodes/index.ts';
import { partsFromBeside, renderFromBeside } from './over.ts';
import { renderShell } from './shell.ts';
import { pageTextTone, toneVars } from './tone.ts';

export class RenderError extends Error {}

/** Hosted fonts that single parts of a page name in their own style, beside the fonts of the four jobs. Sorted. */
export function partFamilies(root: Node): string[] {
  const out = new Set<string>();
  for (const n of walkNodes(root)) {
    const { style, attrs } = n as ElementNode;
    for (const value of [style?.['font-family'], attrs?.['font-family']]) {
      const family = /^\s*['"]?([A-Za-z0-9][A-Za-z0-9 ]*)/.exec(value ?? '')?.[1]?.trim();
      if (family && catalogFont(family)) out.add(family);
    }
  }
  return sorted(out);
}

/** One page of a design as a complete HTML document. Pure: the same input gives the same string. */
export function renderPage(design: Design, pageId: string, ctx: RenderCtx): string {
  const page = design.pages.find((p) => p.id === pageId);
  if (!page) throw new RenderError(`unknown page ${pageId}`);
  const tokens = pageTokens(design, page);
  const fonts = pageFonts(design, page);
  const beside = partsFromBeside(design, pageId);
  const around = beside.length ? { before: renderFromBeside(design, beside, 'behind', ctx), after: renderFromBeside(design, beside, 'front', ctx) } : undefined;
  const env: NodeEnv = { ctx, tokens, isRoot: true, ...(around ? { around } : {}) };
  return renderShell({
    ctx,
    tokens,
    ...(fonts ? { fonts } : {}),
    families: sorted(new Set([page.root, ...beside.flatMap((b) => [...b.behind, ...b.front])].flatMap(partFamilies))),
    pageId,
    toneVars: toneVars(pageTextTone(page, ctx.assets, tokens), ctx.brand),
    backgroundHtml: renderBackground(page.background, env),
    bodyHtml: renderNode(page.root, env),
  });
}

/** Without the parts the user hid. */
function shown<T extends Node>(node: T): T {
  const { children } = node as ElementNode;
  return children ? { ...node, children: children.filter((c) => !c.hidden).map(shown) } : node;
}

/** Only the parts of a page as HTML, without the document around them: how a designer reads a slide that exists as a design. */
export const renderPageBody = (design: Design, page: Design['pages'][number], ctx: RenderCtx): string => renderNode(shown(page.root), { ctx, tokens: pageTokens(design, page), isRoot: true });

export function renderAllPages(design: Design, ctx: RenderCtx): { pageId: string; html: string }[] {
  return design.pages.map((p) => ({ pageId: p.id, html: renderPage(design, p.id, ctx) }));
}

const allNodes = (design: Design): Node[] => design.pages.flatMap((p) => [...walkNodes(p.root)]);
const sorted = (set: Set<string>) => [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/** Values of every `icon` field anywhere inside block data. */
function dataIcons(data: unknown, out: Set<string>): void {
  if (Array.isArray(data)) data.forEach((v) => dataIcons(v, out));
  else if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      if (k === 'icon' && typeof v === 'string') out.add(v);
      else dataIcons(v, out);
    }
  }
}

/** Icons used by icon nodes and blocks (data and fixed design icons), for the browser to prefetch. Sorted. */
export function collectIconNames(design: Design): string[] {
  const out = new Set<string>();
  for (const node of allNodes(design)) {
    if (node.type === 'icon') out.add(node.icon);
    if (node.type === 'block') {
      dataIcons(node.data, out);
      try {
        for (const name of getBlock(node.block).fixedIcons ?? []) out.add(name);
      } catch { /* an unknown block renders an error box and draws no icons */ }
    }
  }
  return sorted(out);
}

/** Assets used by image nodes and background image layers. Sorted. */
export function collectAssetIds(design: Design): string[] {
  const out = new Set<string>();
  for (const node of allNodes(design)) if (node.type === 'image' && node.asset !== EMPTY_PICTURE) out.add(node.asset);
  for (const page of design.pages) for (const l of page.background) if (l.type === 'image') out.add(l.asset);
  return sorted(out);
}
