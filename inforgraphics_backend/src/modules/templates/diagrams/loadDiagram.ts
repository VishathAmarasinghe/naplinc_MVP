import path from "path";
import { expandRepeatBlocks } from "../shared/expandRepeatBlocks";
import { renderFlatSlots } from "../shared/renderFlatSlots";
import {
  readTemplateFile,
  resolveTemplateDir,
  resolveTemplatesRoot,
} from "../paths";

export type DiagramManifest = {
  id: string;
  files: { html: string; css?: string };
  slots: { required: string[]; optional?: string[] };
  repeatable?: Record<string, unknown>;
};

export function loadDiagramBundle(templateId: string) {
  const dir = resolveTemplateDir("diagrams", templateId);
  const manifest = JSON.parse(
    readTemplateFile(path.join(dir, "manifest.json"))
  ) as DiagramManifest;
  const html = readTemplateFile(path.join(dir, manifest.files.html));
  const css = manifest.files.css
    ? readTemplateFile(path.join(dir, manifest.files.css))
    : "";
  return { manifest, html, css };
}

export function previewDiagramHtml(
  templateId: string,
  slots: Record<string, unknown>
) {
  const bundle = loadDiagramBundle(templateId);
  const withRepeats = expandRepeatBlocks(bundle.html, slots);
  const html = renderFlatSlots(withRepeats, slots);
  let diagramBaseCss = "";
  try {
    diagramBaseCss = readTemplateFile(
      path.join(resolveTemplatesRoot(), "shared/diagram-base.css")
    );
  } catch {
    diagramBaseCss = "";
  }

  return {
    templateId,
    html: `<div class="diag-preview-wrap" data-type="container">${html}</div>`,
    css: [diagramBaseCss, bundle.css].filter(Boolean).join("\n\n"),
    slots,
    validation: { valid: true, errors: [] as string[] },
  };
}
