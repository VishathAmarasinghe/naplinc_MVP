import { escapeHtml } from "@/lib/templates/shared/escapeHtml";
import { parsePlaceholderBounds } from "./parsePlaceholderBounds";
import { sanitizeSvgEditorChrome } from "./sanitizeSvgEditorChrome";
import type {
  PlaceholderBounds,
  RenderSvgDiagramResult,
  SvgDiagramCompanionMeta,
  SvgDiagramSlotPayload,
  SvgDiagramTemplateBundle,
} from "./types";

const SECTION_CSS = `
.svg-diagram {
  width: 100%;
  padding-block: 12px;
}

.svg-diagram__stage {
  position: relative;
  margin-inline: auto;
  max-width: 100%;
}

.svg-diagram__svg svg {
  display: block;
  width: 100%;
  height: auto;
}

.svg-diagram__overlay {
  margin: 0;
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--ink);
  overflow: hidden;
  word-break: break-word;
  padding: 2px 4px;
  box-sizing: border-box;
}

.svg-diagram__overlay--icon {
  font-size: 22px;
  line-height: 1;
}

.svg-diagram__overlay--title {
  font-size: clamp(16px, 2.2vw, 22px);
  font-weight: 800;
  justify-content: flex-start;
  text-align: left;
}
`.trim();

function overlayClass(bounds: PlaceholderBounds): string {
  if (bounds.kind === "icon") return "svg-diagram__overlay svg-diagram__overlay--icon";
  if (bounds.key.includes("title")) return "svg-diagram__overlay svg-diagram__overlay--title";
  return "svg-diagram__overlay";
}

function resolveOverlayText(
  bounds: PlaceholderBounds,
  slots: SvgDiagramSlotPayload
): string {
  if (bounds.kind === "icon") {
    return slots.icons?.[bounds.key] ?? slots.placeholders[bounds.key] ?? "●";
  }
  if (bounds.key.includes("title") && slots.title) {
    return slots.title;
  }
  return slots.placeholders[bounds.key] ?? "";
}

export function renderSvgDiagramPreview(
  bundle: SvgDiagramTemplateBundle,
  slots: SvgDiagramSlotPayload
): RenderSvgDiagramResult {
  const { entry, svg, meta } = bundle;
  const bounds = parsePlaceholderBounds(meta);
  const cleanSvg = sanitizeSvgEditorChrome(svg);
  const width = entry.width || meta.dimensions?.width || 648;
  const height = entry.height || meta.dimensions?.height || 540;

  const overlays = bounds
    .map((b) => {
      const text = resolveOverlayText(b, slots);
      if (!text.trim()) return "";
      const cls = overlayClass(b);
      return `<p class="${cls}" data-slot="${escapeHtml(b.key)}" data-type="text" style="left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;">${escapeHtml(text).replace(/\n/g, "<br/>")}</p>`;
    })
    .filter(Boolean)
    .join("\n");

  const html = `
<section class="svg-diagram" data-section="svg-diagram" data-template-id="${escapeHtml(entry.id)}" data-type="container">
  <div class="svg-diagram__stage" data-type="container" style="width:${width}px;height:${height}px;">
    <div class="svg-diagram__svg" aria-hidden="false">${cleanSvg}</div>
    ${overlays}
  </div>
</section>`.trim();

  return {
    html,
    css: `${SECTION_CSS}\n\n/* ${entry.id} */\n.svg-diagram[data-template-id="${entry.id}"] .svg-diagram__stage { max-width: ${width}px; }`,
    width,
    height,
  };
}

export function buildSvgDiagramArtboardDocument(
  rendered: RenderSvgDiagramResult,
  sharedCss = ""
): { html: string; css: string } {
  const html = `
<div class="artboard svg-diagram-artboard" data-type="container">
  <div class="layout svg-diagram-layout" data-type="container">
    ${rendered.html}
  </div>
</div>`.trim();

  const css = `
:root {
  --bg: #f6efe5;
  --ink: #1f2328;
  --muted: rgba(31, 35, 40, 0.78);
  --accent: #2563eb;
}

.svg-diagram-artboard {
  position: absolute;
  inset: 0;
  background: var(--bg);
  color: var(--ink);
  padding: 34px 38px;
  overflow: hidden;
}

.svg-diagram-layout {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
}

${sharedCss}

${rendered.css}
`.trim();

  return { html, css };
}
