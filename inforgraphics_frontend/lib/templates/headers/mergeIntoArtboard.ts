import type { CanvasPreset } from "@/types/infographic";
import type { MergedArtboardDocument } from "./types";

const BODY_PLACEHOLDER_HTML = `
  <div class="hdr-body-seam" data-section="body" data-type="container">
    <div class="hdr-body-divider" data-type="container" aria-hidden="true"></div>
    <p class="hdr-body-placeholder hdr-caption" data-type="text">
      Body sections attach below the header seam (Phase 2).
    </p>
  </div>
`.trim();

const ARTBOARD_SHELL_CSS = `
  .hdr-artboard {
    position: absolute;
    inset: 0;
    background: var(--bg);
    color: var(--ink);
    padding: var(--hdr-artboard-padding, 34px 38px 28px);
    overflow: hidden;
  }

  .hdr-layout {
    display: flex;
    flex-direction: column;
    gap: var(--hdr-section-gap, 24px);
    height: 100%;
  }

  .hdr-body-seam {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .hdr-body-divider {
    height: 2px;
    border-radius: 2px;
    background: var(--stroke-soft, color-mix(in srgb, var(--ink) 12%, transparent));
  }

  .hdr-body-placeholder {
    margin: 0;
    opacity: 0.55;
  }
`.trim();

export type MergeIntoArtboardInput = {
  headerHtml: string;
  templateCss: string;
  sharedCss: string;
  preset: CanvasPreset;
  /** Inner HTML placed inside `[data-section="body"]`. */
  bodyHtml?: string;
  includeBodyPlaceholder?: boolean;
};

export function mergeIntoArtboard(input: MergeIntoArtboardInput): MergedArtboardDocument {
  const {
    headerHtml,
    templateCss,
    sharedCss,
    preset,
    bodyHtml,
    includeBodyPlaceholder = true,
  } = input;

  const bodyInner = bodyHtml?.trim();
  const bodyBlock = bodyInner
    ? `<div class="hdr-body-seam" data-section="body" data-type="container">${bodyInner}</div>`
    : includeBodyPlaceholder
      ? BODY_PLACEHOLDER_HTML
      : "";
  const presetPadding =
    preset === "linkedin_4_5"
      ? "--hdr-artboard-padding: 40px 42px 32px;"
      : "--hdr-artboard-padding: 34px 38px 28px;";

  const html = `
<div class="artboard hdr-artboard" data-type="container" data-preset="${preset}">
  <div class="layout hdr-layout" data-type="container">
    ${headerHtml}
    ${bodyBlock}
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
