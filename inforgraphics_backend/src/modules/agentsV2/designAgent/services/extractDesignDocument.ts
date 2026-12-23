import { stripProcessAnswerTags } from "../../shared/streaming/processAnswerStreamParser";

export type ExtractedDesignDocument = {
  html: string;
  css: string;
  rawHtml: string;
};

function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(
    /^```(?:html)?\s*\n?([\s\S]*?)```\s*$/i
  );
  if (fenceMatch) return fenceMatch[1]!.trim();
  return trimmed;
}

function extractStyleBlocks(doc: string): { css: string; htmlWithoutStyle: string } {
  const styles: string[] = [];
  const htmlWithoutStyle = doc.replace(
    /<style[^>]*>([\s\S]*?)<\/style>/gi,
    (_match, css: string) => {
      styles.push(css.trim());
      return "";
    }
  );
  return { css: styles.join("\n\n"), htmlWithoutStyle: htmlWithoutStyle.trim() };
}

function normalizeBodyHtml(doc: string): string {
  const bodyMatch = doc.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1]!.trim();

  const canvasMatch = doc.match(/<div[^>]*class=["'][^"']*canvas[^"']*["'][^>]*>[\s\S]*<\/div>/i);
  if (canvasMatch) return canvasMatch[0]!;

  return doc.trim();
}

/**
 * Extract HTML/CSS from model output (prefer `<answer>` content).
 */
export function extractDesignDocument(raw: string): ExtractedDesignDocument {
  const stripped = stripProcessAnswerTags(raw).trim();
  const unfenced = stripMarkdownFences(stripped);
  const { css, htmlWithoutStyle } = extractStyleBlocks(unfenced);
  const bodyHtml = normalizeBodyHtml(htmlWithoutStyle);

  const html =
    bodyHtml.includes('class="canvas"') || bodyHtml.includes("class='canvas'")
      ? bodyHtml
      : `<div class="canvas">${bodyHtml}</div>`;

  return {
    html,
    css: css || "/* no styles extracted */",
    rawHtml: unfenced,
  };
}
