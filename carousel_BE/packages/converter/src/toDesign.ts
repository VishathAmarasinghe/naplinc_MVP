import { NODE_ROLES, type Claim, type ElementNode, type LostItem, type Node, type NodeRole, type Run } from '@vb/schema';
import { prefixDefsIds } from './defsIds.ts';
import type { IdGen } from './ids.ts';
import { attr, isElement, isSvg, isText, parseHtml, type P5Element, type P5Node } from './parse.ts';
import { isPlaceholder, pageIcons, patternOf, placeholderToNode, placingStyle, tokenise, type IconSearch } from './placeholders.ts';
import { wherePath } from './sanitise.ts';
import { parseStyle } from './styleParse.ts';

export { createIdGen, type IdGen } from './ids.ts';

export type ToDesignOpts = {
  ids: IdGen; iconSearch: IconSearch; assetIds: Set<string>; pageId: string;
  /** Elements whose data-vb-id is listed keep it (first occurrence only); spec 05b edits pages through this. */
  keepIds?: Set<string>;
};

export type ToDesignPartOpts = Omit<ToDesignOpts, 'pageId'> & { inSvg?: boolean };

const INLINE_MARKS = new Set(['b', 'strong', 'em', 'i', 'br']);
const SIZE_OR_SURFACE = /^(width|height|min-width|min-height|flex|flex-basis|flex-grow|padding.*|background.*|border(?!-radius).*|box-shadow)$/;
const WS = /[ \t\n\r\f]+/g;

/** A span that only colours some words (`<span style="color:var(--accent2)">`) is a coloured run, like a data-mark span. */
const isColourSpan = (el: P5Element) => {
  if (el.tagName !== 'span' || el.attrs.some((a) => a.name !== 'style')) return false;
  const style = parseStyle(attr(el, 'style') ?? '');
  return style.length > 0 && style.every(([k]) => k === 'color');
};
const isMark = (el: P5Element) => !isSvg(el) && (INLINE_MARKS.has(el.tagName) || (el.tagName === 'span' && attr(el, 'data-mark') !== undefined) || isColourSpan(el));
/** Only text and inline marks (recursively): the element becomes runs. */
const allInline = (nodes: P5Node[]): boolean => nodes.every((n) => isText(n) || (isElement(n) && isMark(n) && allInline(n.childNodes)));
const someText = (nodes: P5Node[]): boolean => nodes.some((n) => (isText(n) && n.value.replace(WS, '') !== '') || (isElement(n) && (n.tagName === 'br' || someText(n.childNodes))));
const onlyInline = (nodes: P5Node[]) => allInline(nodes) && someText(nodes);
const hasText = (n: P5Node) => isText(n) && n.value.replace(WS, '') !== '';

type Flags = { bold?: boolean; italic?: boolean; mark?: 'accent' | 'primary'; color?: string };

function flatten(nodes: P5Node[], flags: Flags, lost: LostItem[], where: string): Run[] {
  const out: Run[] = [];
  for (const n of nodes) {
    if (isText(n)) {
      const text = n.value.replace(WS, ' ');
      if (text) out.push({ text, ...flags } as Run);
      continue;
    }
    if (!isElement(n)) continue;
    if (n.tagName === 'br') { out.push({ text: '\n', ...flags } as Run); continue; }
    const next: Flags = { ...flags };
    if (n.tagName === 'b' || n.tagName === 'strong') next.bold = true;
    if (n.tagName === 'em' || n.tagName === 'i') next.italic = true;
    const mark = attr(n, 'data-mark');
    if (mark === 'accent' || mark === 'primary') next.mark = mark;
    for (const [prop, value] of parseStyle(attr(n, 'style') ?? '')) {
      const c = tokenise(value.trim());
      if (prop === 'color' && (/^#[0-9a-fA-F]{6}$/.test(c) || /^\$[a-z][a-z0-9-]*$/.test(c))) next.color = c;
      else lost.push({ kind: 'style', what: `${prop}:${value}`, where, reason: 'style on highlighted words is not kept (only colour)' });
    }
    out.push(...flatten(n.childNodes, next, lost, where));
  }
  // merge neighbours with the same formatting
  const merged: Run[] = [];
  for (const r of out) {
    const prev = merged[merged.length - 1];
    if (prev && prev.mark === r.mark && prev.bold === r.bold && prev.italic === r.italic && prev.color === r.color) prev.text += r.text;
    else merged.push({ ...r });
  }
  return merged.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as Run);
}

const runsText = (runs: Run[]) => runs.map((r) => r.text).join('');

/**
 * Sanitised model HTML for one page → the page's root node, the claims its data-fact tags make and what could not be
 * kept as it was. Ids come from `ids`; ids in the HTML are never trusted (except keepIds).
 */
function makeConverter(opts: Omit<ToDesignOpts, 'pageId'>) {
  const lost: LostItem[] = [];
  const claims: Claim[] = [];
  const used = new Set<string>();
  const names = new Set<string>();
  const iconFor = pageIcons(opts.iconSearch);
  const nameOf = (base: string) => {
    let n = base;
    for (let k = 2; names.has(n); k++) n = `${base} ${k}`;
    names.add(n);
    return n;
  };
  /** Model names are kept as written, so a name made up here (loose text) must avoid every one of them, seen yet or not. */
  const reserve = (n: unknown) => {
    const el = n as P5Element & { childNodes?: unknown[] };
    if (isElement(el as never)) { const name = attr(el, 'data-name'); if (name) names.add(name); }
    for (const c of el.childNodes ?? []) reserve(c);
  };
  const idFor = (el: P5Element | null) => {
    const keep = el ? attr(el, 'data-vb-id') : undefined;
    if (keep && opts.keepIds?.has(keep) && !used.has(keep)) { used.add(keep); return keep; }
    return opts.ids.next('n');
  };

  const textNode = (tag: string, runs: Run[], where: string, extra: Partial<ElementNode> = {}, factIds: string[] = [], role?: NodeRole): ElementNode => {
    const node: ElementNode = { id: opts.ids.next('n'), tag, ...extra, runs };
    claim(node, runs, factIds, role);
    void where;
    return node;
  };
  const claim = (node: ElementNode, runs: Run[], factIds: string[], role: NodeRole | undefined) => {
    const sentence = runsText(runs).replace(/\s+/g, ' ').trim();
    if (factIds.length) claims.push({ nodeId: node.id, factIds, sentence, kind: 'factual', status: 'unchecked' });
    else if (/\d/.test(sentence) && role !== 'source') claims.push({ nodeId: node.id, factIds: [], sentence, kind: 'factual', status: 'unchecked' });
  };

  const convert = (el: P5Element, inheritedFacts: string[], isRoot: boolean): Node | null => {
    const where = wherePath(el);
    const ph = isPlaceholder(el) ? placeholderToNode(el, { id: idFor(el), iconSearch: iconFor, assetIds: opts.assetIds, where }) : null;
    if (ph) {
      if (ph.lost) lost.push(ph.lost);
      if (ph.node.name) names.add(ph.node.name);
      // A panel standing in for an unknown picture keeps its own CSS; typed nodes are placed by a box around them.
      const place = 'type' in ph.node && ph.node.type !== 'element' ? placingStyle(el, ph.node) : null;
      if (place) return { id: opts.ids.next('n'), tag: 'div', name: `${ph.node.name ?? ph.node.type} box`, style: place, children: [ph.node] } satisfies ElementNode;
      return ph.node;
    }
    const svg = isSvg(el);
    const node: ElementNode = { id: idFor(el), tag: el.tagName };
    const name = attr(el, 'data-name');
    if (name) { node.name = name; names.add(name); }
    const role = attr(el, 'data-role');
    if (role !== undefined) {
      if ((NODE_ROLES as readonly string[]).includes(role)) node.role = role as NodeRole;
      else lost.push({ kind: 'value', what: `data-role="${role}"`, where, reason: 'unknown role' });
    }
    const facts = (attr(el, 'data-fact') ?? '').split(',').map((f) => f.trim()).filter(Boolean);
    const factIds = facts.length ? facts : inheritedFacts;
    const style = parseStyle(attr(el, 'style') ?? '');
    if (style.length) node.style = Object.fromEntries(style.map(([k, v]) => [k, tokenise(v)]));
    if (svg) {
      const attrs = el.attrs.filter((a) => !a.name.startsWith('data-') && a.name !== 'style');
      if (attrs.length) node.attrs = Object.fromEntries(attrs.map((a) => [a.name, tokenise(a.value)]));
    }

    const pattern = patternOf(el, where);
    if (pattern && 'filling' in pattern) node.filling = pattern.filling;
    else if (pattern) lost.push(pattern.lost);

    const kids = el.childNodes;
    if (svg) {
      if (el.tagName === 'text') {
        const text = kids.filter(isText).map((t) => t.value).join('').replace(WS, ' ');
        node.runs = [{ text }];
        claim(node, node.runs, factIds, node.role);
      } else {
        const children = kids.filter(isElement).map((c) => convert(c, factIds, false)).filter((c): c is Node => c !== null);
        if (children.length) node.children = children;
      }
      if (el.tagName === 'svg' && !(el.parentNode && isElement(el.parentNode as P5Node) && isSvg(el.parentNode as P5Element))) {
        for (const id of prefixDefsIds(node)) {
          lost.push({ kind: 'value', what: `url(#${id})`, where, reason: `"${id}" is not defined in this drawing, so what uses it is not painted. A gradient, clip path or arrow head works only inside the svg whose defs hold it: write it in this svg's own defs too` });
        }
      }
      return node;
    }
    if (el.tagName === 'br') return node;
    if (onlyInline(kids)) {
      node.runs = flatten(kids, {}, lost, where);
      claim(node, node.runs, factIds, node.role);
      return node;
    }
    const children: Node[] = [];
    for (const c of kids) {
      if (isElement(c)) {
        const n = convert(c, factIds, false);
        if (n) children.push(n);
      } else if (hasText(c)) {
        const runs = flatten([c], {}, lost, where);
        lost.push({ kind: 'wrapped', what: `text "${runsText(runs).trim().slice(0, 40)}"`, where, reason: isRoot ? 'loose text in the page was put in a paragraph' : 'loose text beside other parts was put in a span' });
        children.push(isRoot ? textNode('p', runs, where, { name: nameOf('Text') }, factIds) : textNode('span', runs, where, {}, factIds));
      }
    }
    if (children.length) node.children = children;
    else if (!isRoot && !style.some(([k]) => SIZE_OR_SURFACE.test(k))) {
      lost.push({ kind: 'wrapped', what: `empty <${el.tagName}>`, where, reason: 'an element with no content, size or background was dropped' });
      return null;
    }
    return node;
  };

  return { convert, lost, claims, names, reserve };
}

export function toDesignPage(html: string, opts: ToDesignOpts): { root: ElementNode; claims: Claim[]; lost: LostItem[] } {
  const frag = parseHtml(html);
  const { convert, lost, claims, names, reserve } = makeConverter(opts);
  reserve(frag);
  const tops = frag.childNodes.filter((n) => isElement(n) || hasText(n));
  const only = tops.length === 1 && isElement(tops[0]!) ? (tops[0] as P5Element) : null;
  let root: ElementNode;
  if (only && !isSvg(only) && !isPlaceholder(only)) {
    root = convert(only, [], true) as ElementNode;
    if (!root.name) { root.name = 'Page'; names.add('Page'); }
  } else {
    // several top-level parts (or a lone svg, placeholder or text): wrap them in a Page root
    const wrapper = { nodeName: 'div', tagName: 'div', attrs: [{ name: 'data-name', value: 'Page' }], namespaceURI: 'http://www.w3.org/1999/xhtml', childNodes: frag.childNodes, parentNode: null } as unknown as P5Element;
    for (const c of frag.childNodes) (c as { parentNode: unknown }).parentNode = wrapper;
    lost.push({ kind: 'wrapped', what: `${tops.length} top-level elements`, where: 'Page', reason: 'the page needs one root element; the parts were wrapped in a Page group' });
    root = convert(wrapper, [], true) as ElementNode;
  }
  return { root, claims, lost };
}


/**
 * Sanitised HTML for one part (the chat agent's "regenerate this part") → one node, or null when nothing is left.
 * With `inSvg` the HTML is read as SVG content (a <g> group). Several top-level parts are wrapped in one group.
 */
export function toDesignPart(html: string, opts: ToDesignPartOpts): { node: Node | null; claims: Claim[]; lost: LostItem[] } {
  const frag = parseHtml(html, opts.inSvg);
  const { convert, lost, claims } = makeConverter(opts);
  const tops = frag.childNodes.filter(isElement);
  if (!tops.length) return { node: null, claims, lost };
  if (tops.length === 1) return { node: convert(tops[0]!, [], false), claims, lost };
  const wrapper = { nodeName: opts.inSvg ? 'g' : 'div', tagName: opts.inSvg ? 'g' : 'div', attrs: [], namespaceURI: opts.inSvg ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', childNodes: tops, parentNode: null } as unknown as P5Element;
  for (const c of tops) (c as { parentNode: unknown }).parentNode = wrapper;
  lost.push({ kind: 'wrapped', what: `${tops.length} top-level elements`, where: '(part)', reason: 'a part needs one root element; the parts were grouped' });
  return { node: convert(wrapper, [], false), claims, lost };
}
