import path from "path";
import { renderFlatSlots } from "../shared/renderFlatSlots";
import {
  readTemplateFile,
  resolveTemplateDir,
  resolveTemplatesRoot,
} from "../paths";

export type FooterManifest = {
  id: string;
  files: { html: string; css: string };
  slots: { required: string[]; optional?: string[] };
};

const SHARED_FOOTER_CSS = [
  "shared/tokens.css",
  "shared/footer-tokens.css",
  "shared/footer-base.css",
  "shared/footer-metrics.css",
  "shared/footer-premium.css",
];

export function loadSharedFooterCss(): string {
  const root = resolveTemplatesRoot();
  return SHARED_FOOTER_CSS.map((rel) => readTemplateFile(path.join(root, rel))).join(
    "\n\n"
  );
}

export function loadFooterBundle(templateId: string) {
  const dir = resolveTemplateDir("footers", templateId);
  const manifest = JSON.parse(
    readTemplateFile(path.join(dir, "manifest.json"))
  ) as FooterManifest;
  const html = readTemplateFile(path.join(dir, manifest.files.html));
  const css = readTemplateFile(path.join(dir, manifest.files.css));
  return { manifest, html, css };
}

export function previewFooterHtml(
  templateId: string,
  slots: Record<string, unknown>
) {
  const bundle = loadFooterBundle(templateId);
  const html = renderFlatSlots(bundle.html, slots);
  const sharedCss = loadSharedFooterCss();
  return {
    templateId,
    html: `<div data-section="footer" data-type="container">${html}</div>`,
    css: `${sharedCss}\n\n${bundle.css}`,
    slots,
    validation: { valid: true, errors: [] as string[] },
  };
}
