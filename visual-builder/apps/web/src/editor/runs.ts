import type { Run } from '@vb/schema';

/** Text runs of a part and the DOM they are drawn as, in both directions, and changes to a stretch of characters. */

type Props = Omit<Run, 'text'>;
export type WordStyle = keyof Props;
/** What to change on words; `undefined` takes a property away. */
export type WordStyles = { [K in WordStyle]?: Run[K] | undefined };
/** In this order in every run, so that equal looks are equal data. */
const KEYS: WordStyle[] = ['mark', 'bold', 'italic', 'color', 'underline', 'strike', 'highlight'];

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

const inEm = (v: string | undefined) => (v?.endsWith('em') ? parseFloat(v) : 0);
const whole = (v: number) => Math.min(100, Math.max(0, Math.round(v)));

function propsOf(el: Element, inherited: Props): Props {
  const p: Props = { ...inherited };
  const mark = el.getAttribute('data-mark');
  if (mark === 'primary' || mark === 'accent') p.mark = mark;
  const all = declarations(el);
  const values = (name: string) => all.filter(([k]) => k === name).map(([, v]) => v);
  const colors = values('color');
  if (mark) colors.shift(); // a mark writes its own colour first
  if (colors.length) p.color = toColor(colors.at(-1)!) as Run['color'];
  for (const [k, v] of all) {
    if (k === 'font-weight') p.bold = v === 'bold' || Number.parseInt(v, 10) >= 600 ? true : undefined;
    else if (k === 'font-style') p.italic = v === 'italic' ? true : undefined;
    else if (k === 'text-decoration') { p.underline = v.includes('underline') || undefined; p.strike = v.includes('line-through') || undefined; }
  }
  // Only a highlight has round corners written down; a mark has none.
  const radius = values('border-radius').at(-1);
  const behind = values('background').at(-1);
  if (radius !== undefined && behind) {
    p.highlight = { color: toColor(behind) as `#${string}`, radius: whole(inEm(radius) / 0.006), spread: whole(inEm(values('padding').at(-1)?.split(' ')[1]) / 0.005) };
  }
  return p;
}

const made = (text: string, p: Props): Run => ({ text, ...Object.fromEntries(KEYS.filter((k) => p[k]).map((k) => [k, p[k]])) });
const equal = (a: unknown, b: unknown) => (a || undefined) === (b || undefined) || JSON.stringify(a) === JSON.stringify(b);
const alike = (a: Run, b: Run) => KEYS.every((k) => equal(a[k], b[k]));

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

/** An item of a list. The line breaks between items are not in the DOM, and the `<br>` of an empty item is no character. */
const isLine = (n: Node): n is Element => n.nodeType === 1 && (n as Element).hasAttribute('data-vb-line');
const isBreak = (n: Node) => n.nodeType === 1 && (n as Element).tagName.toUpperCase() === 'BR';

/** The edited element back to runs. Anything the renderer did not write gives its text only. `raw`: also what is empty at the end. */
export function domToRuns(el: Element, raw = false): Run[] {
  const runs: Run[] = [];
  const visit = (node: Node, p: Props, inLine: boolean) => {
    if (node.nodeType === 3) { runs.push(made((node.nodeValue ?? '').replace(/\u00A0/g, ' '), p)); return; }
    if (node.nodeType !== 1) return;
    if (isBreak(node)) { if (!inLine) runs.push(made('\n', p)); return; }
    const inner = propsOf(node as Element, p);
    node.childNodes.forEach((c) => visit(c, inner, inLine));
  };
  let first = true;
  el.childNodes.forEach((c) => {
    const line = isLine(c);
    if (line && !first) runs.push({ text: '\n' });
    first = false;
    if (line) c.childNodes.forEach((x) => visit(x, {}, true)); else visit(c, {}, false);
  });
  const out = normalizeRuns(runs);
  if (raw) return out;
  // The browser keeps a line break at the end that nobody sees.
  while (out.length && /\n$/.test(out.at(-1)!.text)) {
    const last = out.at(-1)!;
    last.text = last.text.replace(/\n+$/, '');
    if (last.text) break;
    out.pop();
  }
  return out;
}

/** Walks the characters of the DOM in order: stretches of text, and line breaks (`<br>`, or the step to the next item). */
function pieces(root: Node, see: (piece: { node: Node; at: number; length: number; kind: 'text' | 'break' | 'line' }) => void): void {
  let count = 0;
  const visit = (node: Node, inLine: boolean): void => {
    if (node.nodeType === 3) { const length = (node.nodeValue ?? '').length; see({ node, at: count, length, kind: 'text' }); count += length; return; }
    if (node.nodeType !== 1) return;
    if (isBreak(node)) { const length = inLine ? 0 : 1; see({ node, at: count, length, kind: 'break' }); count += length; return; }
    if (isLine(node)) { if (node.previousSibling) count += 1; see({ node, at: count, length: 0, kind: 'line' }); }
    node.childNodes.forEach((c) => visit(c, inLine || isLine(node)));
  };
  visit(root, false);
}

/** How many characters lie before a DOM position. */
export function charOffset(root: Node, container: Node, offset: number): number {
  // A position between elements is the start of what stands behind it, or the end of everything.
  const behind = container.nodeType === 3 ? null : container.childNodes[offset] ?? null;
  let found: number | null = null;
  let end = 0;
  let inside = 0;
  pieces(root, ({ node, at, length }) => {
    end = at + length;
    if (container.contains(node)) inside = end;
    if (found !== null) return;
    if (node === container && container.nodeType === 3) found = at + offset;
    else if (node === container && !behind && !container.hasChildNodes()) found = at;
    else if (behind && (behind === node || behind.contains(node))) found = at;
  });
  return found ?? (container === root ? end : inside);
}

/** The DOM position after `target` characters. */
export function domPosition(root: Node, target: number): { node: Node; offset: number } {
  let hit: { node: Node; offset: number } | null = null;
  pieces(root, ({ node, at, length, kind }) => {
    if (kind === 'text') { if (!hit && target >= at && target <= at + length) hit = { node, offset: target - at }; return; }
    if (hit || kind === 'line' || target !== at) return;
    hit = { node: node.parentNode!, offset: Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode) };
  });
  return hit ?? { node: root, offset: root.childNodes.length };
}

/** Puts text in the place of the characters [start, end); it looks like what stands before it. */
export function replaceIn(runs: Run[], start: number, end: number, text: string): Run[] {
  const out: Run[] = [];
  let pos = 0;
  let done = false;
  for (const r of runs) {
    const [a, b] = [pos, pos + r.text.length];
    pos = b;
    const [head, tail] = [r.text.slice(0, Math.max(0, start - a)), r.text.slice(Math.max(0, end - a))];
    const here = !done && start >= a && start <= b;
    if (here) done = true;
    out.push({ ...r, text: here ? head + text + tail : b <= start ? r.text : a >= end ? r.text : head + tail });
  }
  if (!done) out.push({ ...(out.at(-1) ?? {}), text });
  return normalizeRuns(out);
}

/** Sets properties on the characters [start, end), or removes them with `undefined`. */
export function styleRange(runs: Run[], start: number, end: number, values: WordStyles): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    pos += r.text.length;
    const s = Math.max(a, start);
    const e = Math.min(pos, end);
    if (s >= e) { out.push(r); continue; }
    const { text, ...look } = r;
    out.push({ ...look, text: text.slice(0, s - a) });
    out.push(made(text.slice(s - a, e - a), { ...look, ...values } as Props));
    out.push({ ...look, text: text.slice(e - a) });
  }
  return normalizeRuns(out);
}

/** The value all characters of [start, end) share, or undefined. */
export function commonIn<K extends WordStyle>(runs: Run[], start: number, end: number, key: K): Run[K] | undefined {
  let pos = 0;
  let value: Run[K] | undefined;
  let first = true;
  for (const r of runs) {
    const a = pos;
    pos += r.text.length;
    if (Math.max(a, start) >= Math.min(pos, end)) continue;
    if (first) { value = r[key]; first = false; } else if (!equal(r[key], value)) return undefined;
  }
  return value;
}
