import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import type { CanvasPreset } from "@/types/infographic";
import {
  buildIframeEditScript,
  buildIframeEditStyles,
} from "./inspector/iframeEditScript";
import { presetLayoutCss } from "./presetLayoutCss";

function getCanvasSize(preset: CanvasPreset) {
  return CANVAS_DISPLAY[preset];
}

const CANVAS_ROOT_ID = "rnd-canvas";

const BASE_FONT_STACK =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export function getCanvasRootId(): string {
  return CANVAS_ROOT_ID;
}

function sanitizeCssForSrcdoc(css: string): string {
  return css.replace(/<\/style/gi, "<\\/style");
}

export function buildIframeSrcdoc(
  html: string,
  css: string,
  preset: CanvasPreset,
  options?: {
    editableText?: boolean;
    designOverrideCss?: string;
    fontLinkHref?: string;
  }
): string {
  const { widthPx, heightPx } = getCanvasSize(preset);
  const editableText = Boolean(options?.editableText);
  const designOverrideCss = options?.designOverrideCss?.trim() ?? "";
  const fontLinkHref = options?.fontLinkHref?.trim() ?? "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${widthPx}, height=${heightPx}, initial-scale=1" />
  ${fontLinkHref ? `<link rel="stylesheet" href="${fontLinkHref}" />` : ""}
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: ${widthPx}px;
      height: ${heightPx}px;
      overflow: hidden;
      background: transparent;
      font-family: ${BASE_FONT_STACK};
    }
    #${CANVAS_ROOT_ID} {
      position: relative;
      width: ${widthPx}px;
      height: ${heightPx}px;
      overflow: hidden;
      margin: 0;
      padding: 0;
      font-family: inherit;
    }
    #${CANVAS_ROOT_ID} .canvas {
      width: 100% !important;
      height: 100% !important;
      min-width: 100% !important;
      min-height: 100% !important;
      max-width: 100% !important;
      max-height: 100% !important;
      margin: 0 !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
    }
  </style>
  ${editableText ? `<style>${buildIframeEditStyles(CANVAS_ROOT_ID)}</style>` : ""}
  <style>${sanitizeCssForSrcdoc(css)}</style>
  ${designOverrideCss ? `<style>${sanitizeCssForSrcdoc(designOverrideCss)}</style>` : ""}
  <style>${presetLayoutCss(preset)}</style>
</head>
<body>
  <div id="${CANVAS_ROOT_ID}" data-preset="${preset}">${html}</div>
  ${editableText ? `<script>${buildIframeEditScript(CANVAS_ROOT_ID)}</script>` : ""}
</body>
</html>`;
}
