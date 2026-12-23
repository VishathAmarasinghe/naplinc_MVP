import type { CanvasPreset } from "@/types/infographic";
import type { MergedArtboardDocument } from "./types";

const BODY_PLACEHOLDER_HTML = `
  <div class="ftr-body-seam" data-section="body" data-type="container">
    <div class="ftr-body-spacer" data-type="container" aria-hidden="true"></div>
    <p class="ftr-body-placeholder ftr-body" data-type="text">
      Body sections sit above the footer (Phase 2 composition).
    </p>
  </div>
`.trim();

const ARTBOARD_SHELL_CSS = `
  .ftr-artboard {
    position: absolute;
    inset: 0;
    background: var(--bg);
    color: var(--ink);
    padding: var(--ftr-artboard-padding, 34px 38px 28px);
    overflow: hidden;
  }

  .ftr-layout {
    display: flex;
    flex-direction: column;
    gap: var(--ftr-section-gap, 20px);
    height: 100%;
    min-height: 100%;
  }

  .ftr-body-seam {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 12px;
  }

  .ftr-body-spacer {
    flex: 1;
    min-height: 40px;
  }

  .ftr-body-placeholder {
    margin: 0;
    opacity: 0.45;
    text-align: center;
  }
`.trim();

export type MergeIntoArtboardInput = {
  footerHtml: string;
  templateCss: string;
  sharedCss: string;
  preset: CanvasPreset;
  bodyHtml?: string;
  includeBodyPlaceholder?: boolean;
};

export function mergeIntoArtboard(
  input: MergeIntoArtboardInput
): MergedArtboardDocument {
  const {
    footerHtml,
    templateCss,
    sharedCss,
    preset,
    bodyHtml,
    includeBodyPlaceholder = true,
  } = input;

  const bodyInner = bodyHtml?.trim();
  const bodyBlock = bodyInner
    ? `<div class="ftr-body-seam" data-section="body" data-type="container">${bodyInner}</div>`
    : includeBodyPlaceholder
      ? BODY_PLACEHOLDER_HTML
      : "";

  const presetPadding =
    preset === "linkedin_4_5"
      ? "--ftr-artboard-padding: 40px 42px 32px;"
      : "--ftr-artboard-padding: 34px 38px 28px;";

  const html = `
<div class="artboard ftr-artboard" data-type="container" data-preset="${preset}">
  <div class="layout ftr-layout" data-type="container">
    ${bodyBlock}
    ${footerHtml}
  </div>
</div>
`.trim();

  const css = `
:root {
  ${presetPadding}
}

${sharedCss}

${ARTBOARD_SHELL_CSS}

${templateCss}
`.trim();

  return { html, css };
}
