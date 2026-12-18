/** `a:b; c:d` → [['a','b'], ['c','d']]: splits on ';' outside parentheses and quotes; property names lowercased; comments dropped. */
export function parseStyle(s: string): [string, string][] {
  const out: [string, string][] = [];
  const text = s.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  const push = (decl: string) => {
    const i = decl.indexOf(':');
    if (i <= 0) return;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const value = decl.slice(i + 1).trim();
    if (prop && value) out.push([prop, value]);
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) { push(text.slice(start, i)); start = i + 1; }
  }
  push(text.slice(start));
  return out;
}

export const styleString = (decls: [string, string][]) => decls.map(([p, v]) => `${p}:${v}`).join(';');
