import { alternateOf } from '@vb/ops';
import { footerOf, walkNodes, type Design, type Node, type Page } from '@vb/schema';
import { layerText } from '../prompts/layerText.ts';

const TEXT_MAX = 120;

const clip = (s: string) => (s.length > TEXT_MAX ? s.slice(0, TEXT_MAX - 1) + '…' : s);
const runsText = (runs: { text: string }[]) => runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();

/** What the user can see of a part in the panels and not on the slide. `copies`: on how many slides each linked part is. */
function flags(n: Node, copies: Map<string, number>): string {
  const linked = n.link ? copies.get(n.link) ?? 1 : 1;
  return [
    n.pinned ? 'locked as a whole by the user' : '', n.locked?.length ? `locked: ${n.locked.join(', ')}` : '',
    linked > 1 ? `the same part on ${linked} slides` : '', n.brand ? `the user's ${n.brand}` : '', n.mine ? 'put here by the user' : '',
    n.hidden ? 'hidden' : '', n.group ? `group ${n.group}` : '', n.over ? 'goes on on the next slide' : '',
  ].filter(Boolean).map((f) => ` (${f})`).join('');
}

/** A slide in its own right: what is behind it, and what it has that the others do not. */
function pageLine(design: Design, page: Page, i: number): string {
  const kind = alternateOf(design, page);
  return [
    `page ${page.id} (${i + 1} of ${design.pages.length})${page.footerNote ? ` footerNote "${page.footerNote}"` : ''}`,
    `background: ${page.background.map(layerText).join(' + ') || 'none'}`,
    page.tokens ? `colours of its own${kind ? ` (every second slide: ${kind})` : ''}: ${['bg', 'ink', 'accent'].map((t) => `${t} ${page.tokens![t] ?? '-'}`).join(', ')}` : '',
    page.fonts ? `fonts of its own: ${Object.entries(page.fonts).map(([r, f]) => `${r} ${f.family} ${f.weight}`).join(', ')}` : '',
    page.locked?.length ? `chosen by hand: ${page.locked.map((k) => (k === 'tokens' ? 'colours' : k)).join(', ')}` : '',
  ].filter(Boolean).join('; ');
}

function line(n: Node, said: string): string | null {
  const parts: string[] = [n.id];
  if (n.role) parts.push(`[${n.role}]`);
  if (n.name) parts.push(`"${n.name}"`);
  let text: string | null = null;
  if (n.type === 'block') {
    const items = (n.data as { items?: unknown } | null)?.items;
    parts.push(`block ${n.block}/${n.design}${Array.isArray(items) ? ` ${items.length} items` : ''}`);
  } else if (n.type === 'image') {
    if (!n.name && !said) return null;
    parts.push(`image ${n.asset}`);
  } else if (n.type === 'icon') {
    if (!n.name && !said) return null;
    parts.push(`icon ${n.icon} ${n.size}px ${n.color}`);
  } else if (n.type === 'spacer') {
    return null;
  } else {
    const hasText = !!n.runs?.length;
    if (!hasText && !n.name && !said) return null;
    parts.push(n.tag);
    if (n.style?.['font-size']) parts.push(n.style['font-size']);
    if (n.style?.color) parts.push(n.style.color);
    if (hasText) text = clip(runsText(n.runs!));
  }
  let out = parts.join(' ');
  if (text !== null) out += ` — "${text}"`;
  return out + said;
}

/** One line per block item: its id, the path to set its fields, and its text fields (icons left out). */
function itemLines(n: Node): string[] {
  if (n.type !== 'block') return [];
  const items = (n.data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((it, i) => {
    if (!it || typeof it !== 'object') return [];
    const { id, ...rest } = it as Record<string, unknown>;
    const fields = Object.entries(rest)
      .filter(([k, v]) => typeof v === 'string' && k !== 'icon' && v.trim())
      .map(([k, v]) => `${k} "${clip(String(v).replace(/\s+/g, ' ').trim())}"`);
    return [`item ${String(id)} at data.items.${i}${fields.length ? ` — ${fields.join(', ')}` : ''}`];
  });
}

/**
 * A compact outline of the design for the agent: one line per named or text-bearing part, indented by depth. `note` adds
 * something to a part's line (the design agent reads where each part is).
 */
export function outlineDesign(design: Design, note?: (id: string) => string | null): string {
  const out: string[] = [];
  const copies = new Map<string, number>();
  for (const p of design.pages) for (const n of walkNodes(p.root)) if (n.link) copies.set(n.link, (copies.get(n.link) ?? 0) + 1);
  design.pages.forEach((page, i) => {
    out.push(pageLine(design, page, i));
    const visit = (n: Node, depth: number) => {
      if (n === footerOf(page.root)) {
        // drawn by code from the brand kit, the sources and footerNote: listed so its area never looks empty, never edited
        out.push(`${'  '.repeat(depth)}${n.id} "Footer (code)" locked: brand, source line and call to action, drawn by code in y 1206–1286`);
        return;
      }
      const l = line(n, flags(n, copies));
      if (l) out.push('  '.repeat(depth) + l + (note?.(n.id) ?? ''));
      for (const it of itemLines(n)) out.push('  '.repeat(depth + 1) + it);
      if (n.type === undefined || n.type === 'element') for (const c of n.children ?? []) visit(c, l ? depth + 1 : depth);
    };
    visit(page.root, 0);
  });
  return out.join('\n');
}

export const partLabel = (n: Node | null | undefined, id: string) => n?.name ?? (n?.role ? n.role.charAt(0).toUpperCase() + n.role.slice(1) : id);
