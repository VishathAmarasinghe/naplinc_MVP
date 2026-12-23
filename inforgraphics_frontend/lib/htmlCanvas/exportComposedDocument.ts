import { buildIframeSrcdoc } from "./buildIframeSrcdoc";
import type { CanvasPreset } from "@/types/infographic";

export type ExportComposedDocumentInput = {
  html: string;
  css: string;
  preset: CanvasPreset;
  designOverrideCss?: string;
  fontLinkHref?: string;
  title?: string;
  headerTemplateId?: string | null;
};

/** Builds a standalone HTML file (header + body) for download or downstream pipelines. */
export function buildExportedHtmlFile(input: ExportComposedDocumentInput): string {
  return buildIframeSrcdoc(input.html, input.css, input.preset, {
    editableText: false,
    designOverrideCss: input.designOverrideCss,
    fontLinkHref: input.fontLinkHref,
  });
}

export function downloadHtmlFile(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
