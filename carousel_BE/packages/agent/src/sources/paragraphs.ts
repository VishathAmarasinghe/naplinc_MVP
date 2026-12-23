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

/** The first paragraphs up to `max` characters, and whether some were left out. */
export function limitParagraphs(paragraphs: { id: string; text: string }[], max: number): { paragraphs: { id: string; text: string }[]; truncated: boolean } {
  let size = 0;
  const end = paragraphs.findIndex((p) => (size += p.text.length) > max);
  // One endless paragraph is cut inside: it is better than nothing.
  if (end === 0) return { paragraphs: [{ ...paragraphs[0]!, text: paragraphs[0]!.text.slice(0, max) }], truncated: true };
  return end < 0 ? { paragraphs, truncated: false } : { paragraphs: paragraphs.slice(0, end), truncated: true };
}
