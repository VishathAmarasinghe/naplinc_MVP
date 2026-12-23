import type { Design, Node } from '@vb/schema';

const FOOTER_ROLES = new Set(['brand', 'source']);
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Text parts with their names, in page order (footer, brand and source lines left out). */
export function textParts(design: Design): { id: string; name: string | undefined; role: string | undefined; text: string }[] {
  const out: { id: string; name: string | undefined; role: string | undefined; text: string }[] = [];
  const walk = (n: Node) => {
    if (n.name === 'Footer' || (n.role && FOOTER_ROLES.has(n.role))) return;
    if ('runs' in n && Array.isArray(n.runs)) {
      const text = norm(n.runs.map((r) => r.text).join(''));
      if (text) out.push({ id: n.id, name: n.name, role: n.role, text });
    }
    if ('children' in n && Array.isArray(n.children)) (n.children as Node[]).forEach(walk);
  };
  for (const p of design.pages) walk(p.root);
  return out;
}

/** Every text of the design, one entry per text part, whitespace-normalised and sorted: what a restyle must keep. */
export function textInventory(design: Design): string[] {
  return textParts(design).map((p) => p.text).sort();
}
