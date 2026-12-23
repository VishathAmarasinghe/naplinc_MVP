import type { CanvasPreset } from "../../types/canvas";
import { loadCardBundle, loadSharedCardCss } from "./cards/loadCard";
import { previewFooterHtml } from "./footers/loadFooter";
import { previewHeaderHtml } from "./headers/loadHeader";

export type ComposePostInput = {
  preset: CanvasPreset;
  header?: { templateId: string; slots: Record<string, unknown> };
  footer?: { templateId: string; slots: Record<string, unknown> };
  bodyHtml: string;
  bodyCss: string;
};

export type ComposedPostDocument = {
  html: string;
  css: string;
  templateIds: { header?: string; footer?: string };
};

const FULL_ARTBOARD_CSS = `
.infographic-artboard {
  position: absolute;
  inset: 0;
  background: var(--bg);
  color: var(--ink);
  padding: var(--ftr-artboard-padding, 34px 38px 28px);
  overflow: hidden;
}
.infographic-layout {
  display: flex;
  flex-direction: column;
  gap: var(--ftr-section-gap, 20px);
  height: 100%;
  min-height: 100%;
}
.infographic-body-seam {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
`.trim();

/** Pull `<header>` / `<footer>` from preview wrappers (non-greedy wrapper regex breaks on inner `</div>`). */
function extractSemanticSectionHtml(
  fragment: string,
  tag: "header" | "footer"
): string {
  const trimmed = fragment.trim();
  const semantic = new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`, "i").exec(trimmed);
  if (semantic) return semantic[0];

  const wrapper = new RegExp(
    `<div[^>]+data-section="${tag}"[^>]*>([\\s\\S]*)</div>\\s*$`,
    "i"
  ).exec(trimmed);
  if (wrapper) return wrapper[1].trim();

  return trimmed;
}

/** Merge shared + per-template card CSS for every `data-template-id` in the body HTML. */
export function collectCardCssFromBodyHtml(bodyHtml: string): string {
  const templateIds = new Set<string>();
  const idRe = /data-template-id="(crd-[^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = idRe.exec(bodyHtml)) !== null) {
    templateIds.add(match[1]);
  }
  if (templateIds.size === 0) return "";

  const parts: string[] = [loadSharedCardCss()];
  for (const id of templateIds) {
    try {
      parts.push(loadCardBundle(id).css);
    } catch {
      // Skip unknown template ids referenced in stale HTML.
    }
  }
  return parts.join("\n\n");
}

export function composePostDocument(input: ComposePostInput): ComposedPostDocument {
  const cssParts: string[] = [];
  let headerHtml = "";
  let footerHtml = "";

  if (input.header) {
    const header = previewHeaderHtml(input.header.templateId, input.header.slots);
    headerHtml = extractSemanticSectionHtml(header.html, "header");
    cssParts.push(header.css);
  }

  if (input.footer) {
    const footer = previewFooterHtml(input.footer.templateId, input.footer.slots);
    footerHtml = extractSemanticSectionHtml(footer.html, "footer");
    cssParts.push(footer.css);
  }

  const bodyHtml = input.bodyHtml.trim();
  const cardCss = collectCardCssFromBodyHtml(bodyHtml);
  if (cardCss) cssParts.push(cardCss);
  const presetPadding =
    input.preset === "linkedin_4_5"
      ? "--ftr-artboard-padding: 40px 42px 32px;"
      : "--ftr-artboard-padding: 34px 38px 28px;";

  const html = `
<div class="artboard infographic-artboard" data-type="container" data-preset="${input.preset}">
  <div class="layout infographic-layout" data-type="container">
    ${headerHtml}
    <div class="infographic-body-seam" data-section="body" data-type="container">${bodyHtml}</div>
    ${footerHtml}
  </div>
</div>`.trim();

  const css = `
:root { ${presetPadding} }
${FULL_ARTBOARD_CSS}
${cssParts.join("\n\n")}
${input.bodyCss.trim() ? `/* body */\n${input.bodyCss.trim()}` : ""}
`.trim();

  return {
    html,
    css,
    templateIds: {
      header: input.header?.templateId,
      footer: input.footer?.templateId,
    },
  };
}
