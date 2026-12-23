const HTML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const ATTR: Record<string, string> = { ...HTML, "'": '&#39;' };

/** Escapes text content so it is shown literally, never parsed as markup. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => HTML[c]!);
}

/** Escapes a value for a double- or single-quoted attribute. */
export function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ATTR[c]!);
}
