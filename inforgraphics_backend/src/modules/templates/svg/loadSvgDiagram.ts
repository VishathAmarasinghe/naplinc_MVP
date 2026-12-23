import fs from "fs";
import path from "path";
import { escapeHtml } from "../shared/escapeHtml";
import { resolveTemplatesRoot } from "../paths";
import { filterSvgDiagrams } from "../../agents/shared/services/templateCatalog.service";

/** Simplified SVG preview — wraps registry metadata + placeholder overlay text. */
export function previewSvgDiagramHtml(
  templateId: string,
  slots: Record<string, unknown>
) {
  const match = filterSvgDiagrams({ limit: 500 }).templates.find(
    (t) => t.id === templateId
  );
  if (!match) {
    throw new Error(`SVG diagram not found in registry: ${templateId}`);
  }

  const root = resolveTemplatesRoot();
  const svgPath = path.join(
    root,
    "svg-diagrams",
    "assets",
    `${templateId}.svg`
  );

  let svgInner = "";
  if (fs.existsSync(svgPath)) {
    svgInner = fs.readFileSync(svgPath, "utf-8");
  } else {
    svgInner = `<svg viewBox="0 0 ${match.minCount ? 400 : 400} 200" xmlns="http://www.w3.org/2000/svg"><text x="20" y="40" fill="currentColor">${escapeHtml(match.displayName)}</text></svg>`;
  }

  const textOverlays = Object.entries(slots)
    .filter(([k]) => k.startsWith("text_"))
    .map(
      ([k, v]) =>
        `<span class="svg-diagram__overlay" data-slot="${k}" data-type="text">${escapeHtml(String(v))}</span>`
    )
    .join("");

  const html = `
<div class="svg-diagram" data-type="container">
  <div class="svg-diagram__stage">
    <div class="svg-diagram__svg">${svgInner}</div>
    ${textOverlays}
  </div>
</div>`.trim();

  const css = `
.svg-diagram { width: 100%; }
.svg-diagram__svg svg { display: block; width: 100%; height: auto; }
.svg-diagram__overlay { display: block; font-size: 12px; margin-top: 4px; }
`.trim();

  return {
    templateId,
    html,
    css,
    slots,
    validation: { valid: true, errors: [] as string[] },
  };
}
