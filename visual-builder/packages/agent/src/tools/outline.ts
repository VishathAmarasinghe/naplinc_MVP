import type { Design, Node } from '@vb/schema';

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

/** A compact outline of the design for the agent: one line per named or text-bearing part, indented by depth. */
export function outlineDesign(design: Design): string {
  const out: string[] = [];
  design.pages.forEach((page, i) => {
    out.push(`page ${page.id} (${i + 1} of ${design.pages.length})`);
    const visit = (n: Node, depth: number) => {
      const l = line(n);
      if (l) out.push('  '.repeat(depth) + l);
      if (n.type === undefined || n.type === 'element') for (const c of n.children ?? []) visit(c, l ? depth + 1 : depth);
    };
    visit(page.root, 0);
  });
  return out.join('\n');
}

export const partLabel = (n: Node | null | undefined, id: string) => n?.name ?? (n?.role ? n.role.charAt(0).toUpperCase() + n.role.slice(1) : id);
