import { attr, isElement, isText, parseHtml, type P5Element, type P5Node } from './parse.ts';

/** The headline a page's HTML shows (its data-role="headline" part, else its first h1 or title) with its fact ids, or null. */
export function headlineOf(html: string): { text: string; factIds: string[] } | null {
  const all: P5Element[] = [];
  const walk = (n: P5Node) => {
    if (isElement(n)) all.push(n);
    if ('childNodes' in n) (n.childNodes as P5Node[]).forEach(walk);
  };
  walk(parseHtml(html) as unknown as P5Node);
  const el = all.find((e) => attr(e, 'data-role') === 'headline') ?? all.find((e) => e.tagName === 'h1') ?? all.find((e) => attr(e, 'data-role') === 'title');
  if (!el) return null;
  const words = (n: P5Node): string => {
    if (isText(n)) return n.value;
    if (isElement(n) && n.tagName === 'br') return ' ';
    return 'childNodes' in n ? (n.childNodes as P5Node[]).map(words).join('') : '';
  };
  const text = words(el as unknown as P5Node).replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const inside = all.slice(all.indexOf(el));
  const own = new Set<P5Node>([el as unknown as P5Node]);
  const facts: string[] = [];
  for (const e of inside) {
    if (e !== el && !own.has(e.parentNode as unknown as P5Node)) continue;
    own.add(e as unknown as P5Node);
    facts.push(...(attr(e, 'data-fact') ?? '').split(',').map((f) => f.trim()).filter(Boolean));
  }
  return { text, factIds: [...new Set(facts)] };
}
