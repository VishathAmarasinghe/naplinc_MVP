import path from "path";
import {
  readTemplateFile,
  resolveTemplateDir,
  resolveTemplatesRoot,
} from "../paths";
import type { CardManifest } from "./renderCard";
import { renderCardHtml } from "./renderCard";

const SHARED_CSS = [
  "shared/tokens.css",
  "shared/card-base.css",
  "shared/card-v2.css",
  "shared/card-v3.css",
  "shared/card-v4.css",
  "shared/card-v5.css",
  "shared/card-v6.css",
  "shared/card-v7.css",
  "shared/card-v8.css",
  "shared/card-v9.css",
  "shared/card-v10.css",
  "shared/card-v11.css",
];

export function loadSharedCardCss(): string {
  const root = resolveTemplatesRoot();
  return SHARED_CSS.map((rel) => readTemplateFile(path.join(root, rel))).join(
    "\n\n"
  );
}

export function loadCardBundle(templateId: string) {
  const dir = resolveTemplateDir("cards", templateId);
  const manifest = JSON.parse(
    readTemplateFile(path.join(dir, "manifest.json"))
  ) as CardManifest;
  const html = readTemplateFile(path.join(dir, manifest.files.html));
  const css = readTemplateFile(path.join(dir, manifest.files.css));
  return { manifest, html, css };
}

export function previewCardHtml(
  templateId: string,
  slots: Record<string, unknown>
) {
  const bundle = loadCardBundle(templateId);
  const sharedCss = loadSharedCardCss();
  const rendered = renderCardHtml(bundle.manifest, bundle.html, slots);
  return {
    templateId,
    html: `<div class="crd-preview-wrap" data-type="container">${rendered.html}</div>`,
    css: `${sharedCss}\n\n${bundle.css}`,
    slots,
    validation: rendered.validation,
  };
}
