import { getAgentCanvasContext } from "../../../../config/agentCanvasContext";
import type { CanvasPreset } from "../../../../types/canvas";

export type BodyValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

const REQUIRED_THEME_VARS = [
  "--bg",
  "--ink",
  "--muted",
  "--coral",
  "--stroke",
] as const;

const PX_FONT_SIZE = /font-size:\s*(\d+(?:\.\d+)?)px/gi;
const MAX_BODY_HTML_CHARS = 120_000;

/** Phase R5 body HTML/CSS lint for Agent 2 finalize. */
export function validateBodyHtml(params: {
  html: string;
  css: string;
  preset: CanvasPreset;
}): BodyValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const html = params.html.trim();
  const css = params.css.trim();

  if (!html) errors.push("body.html is empty");
  if (!css) errors.push("body.css is empty");

  if (!html.includes("infographic-body")) {
    errors.push('body.html must include root .infographic-body wrapper');
  }

  if (!html.includes('data-type="container"') && !html.includes("data-type='container'")) {
    warnings.push('Layout wrappers should use data-type="container"');
  }

  const bodyRows = html.match(/body-row/g) ?? [];
  if (bodyRows.length < 1) {
    errors.push("body.html must include at least one .body-row layout wrapper");
  }

  if (html.includes("<script")) {
    errors.push("Scripts are not allowed in body HTML");
  }

  if (html.length > MAX_BODY_HTML_CHARS) {
    errors.push("body.html exceeds size limit");
  }

  for (const v of REQUIRED_THEME_VARS) {
    if (!css.includes(v) && !css.includes(`var(${v}`)) {
      warnings.push(`body.css should reference theme variable ${v}`);
    }
  }

  if (!/var\(--/.test(css)) {
    errors.push("body.css must use theme CSS variables (var(--*))");
  }

  let pxMatch: RegExpExecArray | null;
  while ((pxMatch = PX_FONT_SIZE.exec(css)) !== null) {
    const px = Number(pxMatch[1]);
    if (px > 0 && (px < 10 || px > 96)) {
      errors.push(
        `font-size: ${px}px is outside allowed scale (10–96px); use clamp/rem or theme tokens`
      );
    } else if (px > 0) {
      warnings.push(
        `font-size: ${px}px in body.css — prefer rem/clamp or header/footer token vars`
      );
    }
  }

  const slotNodes = (html.match(/data-slot="/g) ?? []).length;
  if (slotNodes < 1) {
    warnings.push("No data-slot attributes found in template cell HTML");
  }

  const fixedWidthPx = css.match(/width:\s*\d+px/gi) ?? [];
  if (fixedWidthPx.length > 4) {
    warnings.push(
      "Many fixed px widths in body.css — prefer fr/%/minmax for responsive columns"
    );
  }

  if (/overflow:\s*visible/i.test(css) && bodyRows.length > 2) {
    warnings.push("overflow:visible on multi-row body may clip on short canvases");
  }

  const ctx = getAgentCanvasContext(params.preset);
  const estimatedRows = bodyRows.length;
  if (estimatedRows > 8) {
    warnings.push(
      `Many body rows (${estimatedRows}) may overflow ${ctx.heightPx}px canvas — tighten layout`
    );
  }

  return { ok: errors.length === 0, errors, warnings };
}
