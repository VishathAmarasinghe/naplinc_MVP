const BULLET = /^\s*(?:[-*•–]|\d{1,3}[.)])\s+/;

/**
 * Number the paragraphs of plain text: blank lines split, every bullet or numbered line is its own paragraph,
 * other wrapped lines join their paragraph, and whitespace collapses. Ids are p1, p2, …
 */
export function splitParagraphs(text: string): { id: string; text: string }[] {
  const out: string[] = [];
  let current: string[] = [];
  const flush = () => {
    const t = current.join(' ').replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
    current = [];
  };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) { flush(); continue; }
    if (BULLET.test(line)) { flush(); current.push(line); flush(); continue; }
    current.push(line);
  }
  flush();
  return out.map((t, i) => ({ id: `p${i + 1}`, text: t }));
}
