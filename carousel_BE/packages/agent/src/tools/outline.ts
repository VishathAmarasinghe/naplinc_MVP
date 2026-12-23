import { footerOf, type Design, type Node } from '@vb/schema';

const TEXT_MAX = 120;

const clip = (s: string) => (s.length > TEXT_MAX ? s.slice(0, TEXT_MAX - 1) + '…' : s);
const runsText = (runs: { text: string }[]) => runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();

function line(n: Node): string | null {
  const parts: string[] = [n.id];
  if (n.role) parts.push(`[${n.role}]`);
  if (n.name) parts.push(`"${n.name}"`);
  let text: string | null = null;
  if (n.type === 'block') {
    const items = (n.data as { items?: unknown } | null)?.items;
    parts.push(`block ${n.block}/${n.design}${Array.isArray(items) ? ` ${items.length} items` : ''}`);
  } else if (n.type === 'image') {
    if (!n.name) return null;
    parts.push('image');
  } else if (n.type === 'icon') {
    if (!n.name) return null;
    parts.push(`icon ${n.icon} ${n.size}px ${n.color}`);
  } else if (n.type === 'spacer') {
    return null;
  } else {
    const hasText = !!n.runs?.length;
    if (!hasText && !n.name) return null;
    parts.push(n.tag);
    if (n.style?.['font-size']) parts.push(n.style['font-size']);
    if (n.style?.color) parts.push(n.style.color);
    if (hasText) text = clip(runsText(n.runs!));
  }
  let out = parts.join(' ');
  if (text !== null) out += ` — "${text}"`;
  if (n.locked?.length) out += ` (locked: ${n.locked.join(', ')})`;
  return out;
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
  design.pages.forEach((page, i) => {
    out.push(`page ${page.id} (${i + 1} of ${design.pages.length})${page.footerNote ? ` footerNote "${page.footerNote}"` : ''}`);
    const visit = (n: Node, depth: number) => {
      if (n === footerOf(page.root)) {
        // drawn by code from the brand kit, the sources and footerNote: listed so its area never looks empty, never edited
        out.push(`${'  '.repeat(depth)}${n.id} "Footer (code)" locked: brand, source line and call to action, drawn by code in y 1206–1286`);
        return;
      }
      const l = line(n);
      if (l) out.push('  '.repeat(depth) + l + (note?.(n.id) ?? ''));
      for (const it of itemLines(n)) out.push('  '.repeat(depth + 1) + it);
      if (n.type === undefined || n.type === 'element') for (const c of n.children ?? []) visit(c, l ? depth + 1 : depth);
    };
    visit(page.root, 0);
  });
  return out.join('\n');
}

export const partLabel = (n: Node | null | undefined, id: string) => n?.name ?? (n?.role ? n.role.charAt(0).toUpperCase() + n.role.slice(1) : id);
