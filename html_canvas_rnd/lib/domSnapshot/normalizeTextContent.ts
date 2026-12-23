/**
 * Preserve DOM text for snapshot → scene graph (P3.2).
 * Collapses whitespace for equality checks only; keeps punctuation and parentheses.
 */
export function captureTextContent(el: HTMLElement): string | undefined {
  const raw = el.textContent ?? "";
  if (!raw.length) return undefined;
  return raw;
}

export function normalizeTextForCompare(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function textContentMatches(snapshotText: string, sceneText: string): boolean {
  return normalizeTextForCompare(snapshotText) === normalizeTextForCompare(sceneText);
}
