import { CANVAS, type BackgroundLayer, type DesignFonts, type Hex } from '@vb/schema';
import { fillingStyle, MARK_CSS, pageTextTone, renderBackground, renderNode, renderShell, toneVars, type NodeEnv, type RenderCtx } from '@vb/renderer';
import { attr, isElement, isSvg, parseHtml, replaceWith, serializeHtml, type P5Element, type P5Node, type P5Parent } from './parse.ts';
import { isPlaceholder, pageIcons, patternOf, placeholderToNode, placingStyle, type IconSearch } from './placeholders.ts';

const ROOT_LAYOUT = `position:absolute;left:0;top:0;width:${CANVAS.w}px;height:${CANVAS.h}px`;

function setStyle(el: P5Element, css: string, last = false): void {
  const own = attr(el, 'style');
  const value = !own ? css : last ? `${own};${css}` : `${css};${own}`;
  const a = el.attrs.find((x) => x.name === 'style');
  if (a) a.value = value;
  else el.attrs.push({ name: 'style', value });
}

/**
 * Round-trip baseline A: the sanitised model HTML as the browser would draw it, with image, icon and block placeholders
 * and highlight marks drawn by the same renderer code the design uses, inside the same page shell and background.
 */
export function hydrateBaseline(sanitisedHtml: string, args: {
  ctx: RenderCtx; tokens: Record<string, Hex>; background: BackgroundLayer[]; pageId: string;
  iconSearch: IconSearch; assetIds: Set<string>; fonts?: DesignFonts;
}): string {
  const frag = parseHtml(sanitisedHtml);
  const env: NodeEnv = { ctx: args.ctx, tokens: args.tokens, isRoot: false };
  const iconFor = pageIcons(args.iconSearch);
  let k = 0;
  const walk = (parent: P5Parent) => {
    for (const n of [...parent.childNodes]) {
      if (!isElement(n)) continue;
      if (isPlaceholder(n)) {
        const r = placeholderToNode(n, { id: `b${++k}`, iconSearch: iconFor, assetIds: args.assetIds, where: '' })!;
        const place = 'type' in r.node ? placingStyle(n, r.node) : null;
        const drawn = place ? { id: `b${++k}`, tag: 'div' as const, style: place, children: [r.node] } : r.node;
        replaceWith(n, parseHtml(renderNode(drawn, env)).childNodes as P5Node[]);
        continue;
      }
      const mark = attr(n, 'data-mark');
      if (n.tagName === 'span' && (mark === 'accent' || mark === 'primary')) setStyle(n, MARK_CSS[mark]);
      const pattern = patternOf(n, '');
      if (pattern && 'filling' in pattern && !isSvg(n)) setStyle(n, Object.entries(fillingStyle(pattern.filling, args.tokens)).map(([k, v]) => `${k}:${v}`).join(';'), true);
      walk(n);
    }
  };
  walk(frag);
  // the page root gets the layout the renderer forces on a design's root
  const tops = frag.childNodes.filter((n) => isElement(n) || (n.nodeName === '#text' && (n as { value: string }).value.trim() !== ''));
  let body: string;
  if (tops.length === 1 && isElement(tops[0]!)) {
    setStyle(tops[0] as P5Element, ROOT_LAYOUT);
    body = serializeHtml(frag);
  } else body = `<div style="${ROOT_LAYOUT}">${serializeHtml(frag)}</div>`;
  const page = { id: args.pageId, background: args.background, root: { id: 'n0', tag: 'div' } };
  return renderShell({
    ctx: args.ctx, tokens: args.tokens, ...(args.fonts ? { fonts: args.fonts } : {}), pageId: args.pageId,
    toneVars: toneVars(pageTextTone(page, args.ctx.assets, args.tokens), args.ctx.brand),
    backgroundHtml: renderBackground(args.background, env),
    bodyHtml: body,
  });
}
