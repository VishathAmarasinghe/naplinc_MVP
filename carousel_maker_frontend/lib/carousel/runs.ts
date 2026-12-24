import type { Run } from '@vb/schema';

/** Text runs of a part and the DOM they are drawn as, in both directions, and changes to a stretch of characters. */

type Props = Omit<Run, 'text'>;
export type WordStyle = 'mark' | 'bold' | 'italic' | 'color';

/** `prop: value` pairs of the style attribute, in order (the renderer writes it; computed styles would lose the order). */
function declarations(el: Element): [string, string][] {
  return (el.getAttribute('style') ?? '').split(';').flatMap((d): [string, string][] => {
    const i = d.indexOf(':');
    return i < 0 ? [] : [[d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()]];
  });
}

const toColor = (v: string): string => {
  const token = /^var\(--([\w-]+)\)$/.exec(v);
  if (token) return `$${token[1]}`;
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(v);
  return rgb ? `#${rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()}` : v;
};

function propsOf(el: Element, inherited: Props): Props {
  const p: Props = { ...inherited };
  const mark = el.getAttribute('data-mark');
  if (mark === 'primary' || mark === 'accent') p.mark = mark;
  const colors: string[] = [];
  for (const [k, v] of declarations(el)) {
    if (k === 'font-weight') p.bold = v === 'bold' || Number.parseInt(v, 10) >= 600 ? true : undefined;
    else if (k === 'font-style') p.italic = v === 'italic' ? true : undefined;
    else if (k === 'color') colors.push(v);
  }
  if (mark) colors.shift(); // a mark writes its own colour first
  if (colors.length) p.color = toColor(colors.at(-1)!) as Run['color'];
  return p;
}

function made(text: string, p: Props): Run {
  return { text, ...(p.mark ? { mark: p.mark } : {}), ...(p.bold ? { bold: true } : {}), ...(p.italic ? { italic: true } : {}), ...(p.color ? { color: p.color } : {}) };
}

const alike = (a: Run, b: Run) => a.mark === b.mark && !!a.bold === !!b.bold && !!a.italic === !!b.italic && a.color === b.color;

/** Joins neighbours that look the same and drops empty ones. */
export function normalizeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (r.text === '') continue;
    const last = out.at(-1);
    if (last && alike(last, r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

/** The edited element back to runs. Anything the renderer did not write gives its text only. */
export function domToRuns(el: Element): Run[] {
  const runs: Run[] = [];
  const visit = (node: Node, p: Props) => {
    if (node.nodeType === 3) { runs.push(made((node.nodeValue ?? '').replace(/\u00A0/g, ' '), p)); return; }
    if (node.nodeType !== 1) return;
    const e = node as Element;
    if (e.tagName.toUpperCase() === 'BR') { runs.push(made('\n', p)); return; }
    const inner = propsOf(e, p);
    e.childNodes.forEach((c) => visit(c, inner));
  };
  el.childNodes.forEach((c) => visit(c, {}));
  // The browser keeps a line break at the end that nobody sees.
  const out = normalizeRuns(runs);
  while (out.length && /\n$/.test(out.at(-1)!.text)) {
    const last = out.at(-1)!;
    last.text = last.text.replace(/\n+$/, '');
    if (last.text) break;
    out.pop();
  }
  return out;
}

/** How many characters lie before a DOM position; a `<br>` is one, as in domToRuns. */
export function charOffset(root: Node, container: Node, offset: number): number {
  let count = 0;
  let found: number | null = null;
  const visit = (node: Node): void => {
    if (found !== null) return;
    if (node.nodeType === 3) {
      if (node === container) found = count + offset;
      else count += (node.nodeValue ?? '').length;
      return;
    }
    if (node.nodeType !== 1) return;
    if ((node as Element).tagName.toUpperCase() === 'BR') { if (node === container) found = count; count += 1; return; }
    const kids = Array.from(node.childNodes);
    kids.forEach((c, i) => { if (found === null && node === container && i === offset) found = count; visit(c); });
    if (found === null && node === container) found = count;
  };
  visit(root);
  return found ?? count;
}

/** The DOM position after `target` characters. */
export function domPosition(root: Node, target: number): { node: Node; offset: number } {
  let count = 0;
  let hit: { node: Node; offset: number } | null = null;
  const visit = (node: Node): void => {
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

/** Sets one property on the characters [start, end), or removes it with `undefined`. */
export function styleRange(runs: Run[], start: number, end: number, key: WordStyle, value: Run[WordStyle] | undefined): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    pos += r.text.length;
    const s = Math.max(a, start);
    const e = Math.min(pos, end);
    if (s >= e) { out.push(r); continue; }
    const rest = { ...r };
    delete rest[key];
    out.push({ ...r, text: r.text.slice(0, s - a) });
    out.push({ ...rest, ...(value === undefined ? {} : { [key]: value }), text: r.text.slice(s - a, e - a) } as Run);
    out.push({ ...r, text: r.text.slice(e - a) });
  }
  return normalizeRuns(out);
}

/** The value all characters of [start, end) share, or undefined. */
export function commonIn(runs: Run[], start: number, end: number, key: WordStyle): Run[WordStyle] | undefined {
  let pos = 0;
  let value: Run[WordStyle] | undefined;
  let first = true;
  for (const r of runs) {
    const a = pos;
    pos += r.text.length;
    if (Math.max(a, start) >= Math.min(pos, end)) continue;
    if (first) { value = r[key]; first = false; } else if (r[key] !== value) return undefined;
  }
  return value;
}
