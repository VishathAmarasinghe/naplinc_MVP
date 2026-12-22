import { ALLOW, isAllowedStyle, MAX_ELEMENTS_PER_PAGE, MAX_HTML_BYTES, MAX_NAME, type LostItem } from '@vb/schema';
import { attr, isElement, isSvg, parseHtml, serializeHtml, type P5Element, type P5Node, type P5Parent } from './parse.ts';
import { parseStyle, styleString } from './styleParse.ts';

export { parseStyle } from './styleParse.ts';

const FORBIDDEN = new Set(['style', 'link', 'script', 'img', 'iframe', 'object', 'foreignobject', 'use', 'tspan']);
const HTML_TAGS = new Set<string>(ALLOW.htmlTags);
const SVG_TAGS = new Set<string>(ALLOW.svgTags);
const DATA_ATTRS = new Set<string>(ALLOW.dataAttrs);
const SVG_ATTRS = new Set<string>([...ALLOW.svgPresentationAttrs, ...ALLOW.svgGeometryAttrs].filter((a) => a !== 'id'));
const URL_ATTRS = new Set(['fill', 'stroke', 'clip-path', 'marker-start', 'marker-mid', 'marker-end']);
/** Namespace declarations carry no design; dropped without a note. */
const SILENT_ATTRS = new Set(['xmlns', 'xmlns:xlink', 'version']);

/**
 * Gradient text (`background: gradient; background-clip: text; color: transparent`) cannot be kept: without the clip its
 * colour would stay transparent and the words would vanish (two-agent plan A11.7). The words get the accent colour and
 * the gradient goes, or it would become a bar behind them.
 */
function withoutGradientText(decls: [string, string][], onLost: (what: string) => void): [string, string][] {
  const clip = decls.find(([p, v]) => /^(-webkit-)?background-clip$/.test(p) && /\btext\b/i.test(v));
  const clear = (v: string) => /^transparent$/i.test(v.trim()) || /^rgba\(.*[,/]\s*0(\.0+)?%?\s*\)$/i.test(v.trim());
  const fill = decls.find(([p, v]) => p === '-webkit-text-fill-color' && clear(v));
  if (!clip && !fill) return decls;
  onLost(`${(clip ?? fill)!.join(':')}`);
  const rest = decls.filter(([p, v]) => !/^(-webkit-)?background-clip$|^-webkit-text-fill-color$/.test(p) && !(clip && /^background(-image)?$/.test(p)) && !(p === 'color' && clear(v)));
  return rest.some(([p]) => p === 'color') ? rest : [...rest, ['color', 'var(--accent)']];
}

/** `Page > Headline`: data-names from the outermost to `el`, else the tag path. */
export function wherePath(el: P5Element | null): string {
  const names: string[] = [];
  const tags: string[] = [];
  for (let n: P5Parent | null = el; n && isElement(n); n = n.parentNode as P5Parent | null) {
    const name = attr(n, 'data-name');
    if (name) names.unshift(name);
    tags.unshift(n.tagName);
  }
  return names.length ? names.join(' > ') : tags.join(' > ') || '(page)';
}

const parentEl = (n: P5Node): P5Element | null => {
  const p = n.parentNode as P5Parent | null;
  return p && isElement(p) ? p : null;
};

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) return name;
  for (let k = 2; ; k++) {
    const suffix = ` ${k}`;
    const candidate = name.slice(0, MAX_NAME - suffix.length) + suffix;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * Enforce the allow-list on model HTML for one page: forbidden tags go with their content, other unknown tags are
 * unwrapped, attributes and style declarations outside the lists are removed, data-names are shortened and made
 * unique. Every removal is listed. Idempotent.
 */
export function sanitise(html: string, opts: { inSvg?: boolean } = {}): { html: string; lost: LostItem[]; overLimit: boolean } {
  const root = parseHtml(html, opts.inSvg);
  const lost: LostItem[] = [];
  const names = new Set<string>();
  let elements = 0;

  const cleanAttrs = (el: P5Element, inDefs: boolean) => {
    const svg = isSvg(el);
    const keep: P5Element['attrs'] = [];
    for (const a of el.attrs) {
      const name = a.prefix ? `${a.prefix}:${a.name}` : a.name;
      const where = () => wherePath(el);
      if (SILENT_ATTRS.has(name)) continue;
      if (name === 'style') {
        const kept: [string, string][] = [];
        const decls = withoutGradientText(parseStyle(a.value), (what) => lost.push({ kind: 'style', what, where: where(), reason: 'gradient text is not possible; the words were given one solid colour (the accent, unless they had their own)' }));
        for (const [prop, value] of decls) {
          const r = isAllowedStyle(prop, value);
          if (r.ok) kept.push([prop, value]);
          else lost.push({ kind: Object.prototype.hasOwnProperty.call(ALLOW.cssProps, prop) ? 'value' : 'style', what: `${prop}:${value}`, where: where(), reason: r.reason });
        }
        if (kept.length) keep.push({ ...a, value: styleString(kept) });
        continue;
      }
      const allowed = DATA_ATTRS.has(name) || (svg && (SVG_ATTRS.has(name) || (name === 'id' && (inDefs || el.tagName === 'marker'))));
      if (!allowed) {
        lost.push({ kind: 'attr', what: name, where: where(), reason: name === 'id' ? 'id is allowed only inside SVG defs (and on a marker)' : 'attribute not allowed' });
        continue;
      }
      const v = a.value;
      const lower = v.toLowerCase();
      if (/javascript:|expression\(|@import/.test(lower) || (/url\(/.test(lower) && !(URL_ATTRS.has(name) && /^url\(#[\w-]+\)$/i.test(v.trim())))) {
        lost.push({ kind: 'value', what: `${name}="${v}"`, where: where(), reason: 'url() is allowed only as url(#id) in fill, stroke, clip-path and marker-*' });
        continue;
      }
      if (name === 'data-name') {
        let n = v.trim();
        if (n.length > MAX_NAME) {
          lost.push({ kind: 'value', what: `data-name="${n}"`, where: where(), reason: `data-name longer than ${MAX_NAME} characters was shortened` });
          n = n.slice(0, MAX_NAME).trimEnd();
        }
        const unique = uniqueName(n, names);
        if (unique !== n) lost.push({ kind: 'value', what: `data-name="${n}"`, where: where(), reason: `duplicate data-name renamed to "${unique}"` });
        names.add(unique);
        keep.push({ ...a, value: unique });
        continue;
      }
      keep.push(a);
    }
    el.attrs = keep;
  };

  /** The nodes that replace `node`: none (removed), its cleaned children (unwrapped) or itself (cleaned). */
  const clean = (node: P5Node, inDefs: boolean): P5Node[] => {
    if (node.nodeName === '#comment' || node.nodeName === '#documentType') return [];
    if (!isElement(node)) return [node];
    const tag = node.tagName;
    const up = parentEl(node);
    const where = up ? wherePath(up) : tag;
    if (FORBIDDEN.has(tag.toLowerCase())) {
      lost.push({ kind: 'tag', what: `<${tag}>`, where, reason: 'forbidden tag removed with its content' });
      return [];
    }
    if (!(isSvg(node) ? SVG_TAGS.has(tag) : HTML_TAGS.has(tag))) {
      lost.push({ kind: 'tag', what: `<${tag}>`, where, reason: 'tag not allowed; its content was kept' });
      const content = 'content' in node && node.content ? (node.content as P5Parent).childNodes : node.childNodes;
      return [...content].flatMap((c) => clean(c, inDefs));
    }
    cleanAttrs(node, inDefs);
    elements++;
    setChildren(node, node.childNodes.flatMap((c) => clean(c, inDefs || tag === 'defs')));
    return [node];
  };
  const setChildren = (parent: P5Parent, kids: P5Node[]) => {
    for (const k of kids) (k as { parentNode: P5Parent | null }).parentNode = parent;
    parent.childNodes = kids;
  };

  setChildren(root, root.childNodes.flatMap((c) => clean(c, false)));
  const out = serializeHtml(root);
  let overLimit = false;
  const top = root.childNodes.find(isElement) ?? null;
  const where = top ? wherePath(top) : '(page)';
  if (elements > MAX_ELEMENTS_PER_PAGE) {
    overLimit = true;
    lost.push({ kind: 'limit', what: `${elements} elements`, where, reason: `more than ${MAX_ELEMENTS_PER_PAGE} elements on the page` });
  }
  const bytes = Buffer.byteLength(out);
  if (bytes > MAX_HTML_BYTES) {
    overLimit = true;
    lost.push({ kind: 'limit', what: `${Math.round(bytes / 1024)} KB`, where, reason: `more than ${MAX_HTML_BYTES / 1024} KB of HTML on the page` });
  }
  return { html: out, lost, overLimit };
}
