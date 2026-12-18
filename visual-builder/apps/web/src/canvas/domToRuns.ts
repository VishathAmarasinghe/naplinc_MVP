import type { Run } from '@vb/schema';

type Props = Omit<Run, 'text'>;

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']);

/** `prop: value` pairs from the element's style attribute, in order (the renderer writes it; computed styles would lose the order). */
function declarations(el: Element): [string, string][] {
  const raw = el.getAttribute('style') ?? '';
  return raw.split(';').map((d) => {
    const i = d.indexOf(':');
    return i < 0 ? null : ([d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()] as [string, string]);
  }).filter((d): d is [string, string] => d !== null && d[0] !== '');
}

const weight = (v: string) => (v === 'bold' || v === 'bolder' ? 700 : Number.parseInt(v, 10));
const toColor = (v: string): string => {
  const m = /^var\(--([\w-]+)\)$/.exec(v);
  return m ? `$${m[1]}` : v;
};

/** Run properties an element adds on top of its parent's. Unknown elements add nothing. */
function propsOf(el: Element, inherited: Props): Props {
  const p: Props = { ...inherited };
  const tag = el.tagName.toUpperCase();
  const mark = el.getAttribute('data-mark');
  if (mark === 'primary' || mark === 'accent') p.mark = mark;
  if (tag === 'B' || tag === 'STRONG') p.bold = true;
  if (tag === 'I' || tag === 'EM') p.italic = true;
  const colors: string[] = [];
  for (const [k, v] of declarations(el)) {
    if (k === 'font-weight') p.bold = weight(v) >= 600 ? true : undefined;
    else if (k === 'font-style') p.italic = v === 'italic' ? true : undefined;
    else if (k === 'color') colors.push(v);
  }
  // A mark span writes its own colour first; a run colour follows it.
  if (mark) colors.shift();
  if (colors.length) p.color = toColor(colors[colors.length - 1]!) as Run['color'];
  return p;
}

function clean(text: string, p: Props): Run {
  const r: Run = { text };
  if (p.mark) r.mark = p.mark;
  if (p.bold) r.bold = true;
  if (p.italic) r.italic = true;
  if (p.color) r.color = p.color;
  return r;
}

const sameProps = (a: Run, b: Run) => a.mark === b.mark && !!a.bold === !!b.bold && !!a.italic === !!b.italic && a.color === b.color;

/** Merges adjacent runs with equal properties and drops empty ones. */
export function normalizeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (r.text === '') continue;
    const last = out[out.length - 1];
    if (last && sameProps(last, r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

/** The edited element's DOM back to runs: text, marks, bold, italic, colour and line breaks; anything else gives its text only. */
export function domToRuns(el: HTMLElement): Run[] {
  const runs: Run[] = [];
  const visit = (node: globalThis.Node, p: Props) => {
    if (node.nodeType === 3) {
      runs.push(clean((node.nodeValue ?? '').replace(/\u00A0/g, ' '), p));
      return;
    }
    if (node.nodeType !== 1) return;
    const e = node as Element;
    const tag = e.tagName.toUpperCase();
    if (SKIP.has(tag)) return;
    if (tag === 'BR') {
      runs.push(clean('\n', p));
      return;
    }
    const inner = propsOf(e, p);
    e.childNodes.forEach((c) => visit(c, inner));
  };
  el.childNodes.forEach((c) => visit(c, {}));
  return normalizeRuns(runs);
}

/** Character offset of a DOM position inside `root`, counting text and one character per `<br>` (as domToRuns does). */
export function charOffset(root: globalThis.Node, container: globalThis.Node, offset: number): number {
  let count = 0;
  let found: number | null = null;
  const visit = (node: globalThis.Node): void => {
    if (found !== null) return;
    if (node === container && node.nodeType === 3) {
      found = count + offset;
      return;
    }
    if (node.nodeType === 3) {
      count += (node.nodeValue ?? '').length;
      return;
    }
    if (node.nodeType !== 1 || SKIP.has((node as Element).tagName.toUpperCase())) return;
    if ((node as Element).tagName.toUpperCase() === 'BR') {
      count += 1;
      return;
    }
    const kids = Array.from(node.childNodes);
    kids.forEach((c, i) => {
      if (found === null && node === container && i === offset) found = count;
      visit(c);
    });
    if (found === null && node === container && offset >= kids.length) found = count;
  };
  visit(root);
  return found ?? count;
}

/** The DOM position at a character offset inside `root` (inverse of charOffset). */
export function domPosition(root: globalThis.Node, target: number): { node: globalThis.Node; offset: number } {
  let count = 0;
  let hit: { node: globalThis.Node; offset: number } | null = null;
  const visit = (node: globalThis.Node): void => {
    if (hit) return;
    if (node.nodeType === 3) {
      const len = (node.nodeValue ?? '').length;
      if (target <= count + len) hit = { node, offset: target - count };
      count += len;
      return;
    }
    if (node.nodeType !== 1) return;
    if ((node as Element).tagName.toUpperCase() === 'BR') {
      if (target === count) hit = { node: node.parentNode!, offset: Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode) };
      count += 1;
      return;
    }
    node.childNodes.forEach(visit);
  };
  visit(root);
  return hit ?? { node: root, offset: root.childNodes.length };
}
