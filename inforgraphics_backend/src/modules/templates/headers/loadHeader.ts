import path from "path";
import { renderFlatSlots } from "../shared/renderFlatSlots";
import {
  readTemplateFile,
  resolveTemplateDir,
  resolveTemplatesRoot,
} from "../paths";

export type HeaderManifest = {
  id: string;
  files: { html: string; css: string };
  slots: { required: string[]; optional?: string[] };
};

const SHARED_HEADER_CSS = [
  "shared/tokens.css",
  "shared/typography.css",
  "shared/emphasis.css",
  "shared/split-layouts.css",
  "shared/metrics.css",
  "shared/questions.css",
  "shared/creator.css",
  "shared/premium.css",
];

export function loadSharedHeaderCss(): string {
  const root = resolveTemplatesRoot();
  return SHARED_HEADER_CSS.map((rel) => readTemplateFile(path.join(root, rel))).join(
    "\n\n"
  );
}

export function loadHeaderBundle(templateId: string) {
  const dir = resolveTemplateDir("headers", templateId);
  const manifest = JSON.parse(
    readTemplateFile(path.join(dir, "manifest.json"))
  ) as HeaderManifest;
  const html = readTemplateFile(path.join(dir, manifest.files.html));
  const css = readTemplateFile(path.join(dir, manifest.files.css));
  return { manifest, html, css };
}

export function previewHeaderHtml(
  templateId: string,
  slots: Record<string, unknown>
) {
  const bundle = loadHeaderBundle(templateId);
  const html = renderFlatSlots(bundle.html, slots);
  const sharedCss = loadSharedHeaderCss();
  return {
    templateId,
    html: `<div data-section="header" data-type="container">${html}</div>`,
    css: `${sharedCss}\n\n${bundle.css}`,
    slots,
    validation: { valid: true, errors: [] as string[] },
  };
}
