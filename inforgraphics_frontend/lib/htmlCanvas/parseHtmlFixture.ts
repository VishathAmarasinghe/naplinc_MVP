/** If a file accidentally contains multiple HTML documents, keep only the first. */
function takeFirstHtmlDocument(raw: string): string {
  const trimmed = raw.trim();
  const firstClose = trimmed.search(/<\/html>\s*/i);
  if (firstClose === -1) return trimmed;

  const afterFirst = trimmed.slice(firstClose).replace(/^<\/html>\s*/i, "");
  if (/<!DOCTYPE\s+html/i.test(afterFirst)) {
    return trimmed.slice(0, firstClose).trimEnd() + "\n</html>";
  }

  return trimmed;
}

/**
 * Parses a single HTML fixture file into body markup and CSS.
 * Supports embedded <style> blocks (fragment or full document).
 */
export function parseHtmlFixture(raw: string): { html: string; css: string } {
  const trimmed = takeFirstHtmlDocument(raw.trim());
  const doc = new DOMParser().parseFromString(trimmed, "text/html");

  const css = Array.from(doc.querySelectorAll("style"))
    .map((node) => node.textContent ?? "")
    .join("\n")
    .trim();

  const clone = doc.body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("style").forEach((node) => node.remove());

  const html = clone.innerHTML.trim();

  if (!html) {
    throw new Error("Fixture has no HTML content after extracting <style> blocks");
  }

  return { html, css };
}
