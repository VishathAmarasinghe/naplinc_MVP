import { composeHeaderDocument } from "@/lib/templates/headers/composeHeaderDocument";
import type { HeaderSlotPayload } from "@/lib/templates/headers/types";
import { composeFooterDocument } from "./composeFooterDocument";
import type { InfographicCompositionInput } from "./types";

export type ComposedInfographicDocument = {
  html: string;
  css: string;
  templateIds: {
    header?: string;
    footer?: string;
  };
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

function extractInner(html: string, selector: string): string {
  const doc = new DOMParser().parseFromString(
    `<div id="__root">${html}</div>`,
    "text/html"
  );
  const el = doc.querySelector(selector);
  return el?.outerHTML.trim() ?? "";
}

export async function composeInfographicDocument(
  input: InfographicCompositionInput
): Promise<ComposedInfographicDocument> {
  const preset = input.preset;
  let headerHtml = "";
  let footerHtml = "";
  let bodyHtml = input.bodyHtml?.trim() ?? "";
  const cssParts: string[] = [];

  if (input.header) {
    const headerDoc = await composeHeaderDocument({
      templateId: input.header.templateId,
      preset,
      slots: input.header.slots as HeaderSlotPayload,
      bodyHtml: " ",
      preserveBody: false,
    });
    headerHtml = extractInner(headerDoc.html, '[data-section="header"]');
    cssParts.push(headerDoc.css);
  }

  if (input.footer) {
    const footerDoc = await composeFooterDocument({
      templateId: input.footer.templateId,
      preset,
      slots: input.footer.slots,
      bodyHtml: "",
      preserveBody: false,
    });
    footerHtml = extractInner(footerDoc.html, '[data-section="footer"]');
    cssParts.push(footerDoc.css);
  }

  if (!bodyHtml) {
    bodyHtml = `<p class="ftr-body-placeholder ftr-body" data-type="text">Body sections render here.</p>`;
  }

  const presetPadding =
    preset === "linkedin_4_5"
      ? "--ftr-artboard-padding: 40px 42px 32px;"
      : "--ftr-artboard-padding: 34px 38px 28px;";

  const html = `
<div class="artboard infographic-artboard" data-type="container" data-preset="${preset}">
  <div class="layout infographic-layout" data-type="container">
    ${headerHtml}
    <div class="infographic-body-seam" data-section="body" data-type="container">${bodyHtml}</div>
    ${footerHtml}
  </div>
</div>`.trim();

  const bodyCss = input.bodyCss?.trim() ?? "";
  const css = `
:root { ${presetPadding} }
${FULL_ARTBOARD_CSS}
${cssParts.join("\n\n")}
${bodyCss ? `/* body */\n${bodyCss}` : ""}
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
