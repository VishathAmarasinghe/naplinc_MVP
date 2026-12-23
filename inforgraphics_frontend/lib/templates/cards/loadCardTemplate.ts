import type {
  BuildCardPreviewInput,
  CardPreviewDocument,
  CardTemplateBundle,
  CardTemplateCatalog,
  CardTemplateManifest,
} from "./types";
import { renderCardTemplate } from "./renderCardTemplate";
import { getSampleSlotsForCard } from "./sampleSlots";

const CATALOG_URL = "/templates/cards/catalog.json";
const SHARED_CSS_FILES = [
  "/templates/shared/tokens.css",
  "/templates/shared/card-base.css",
  "/templates/shared/card-v2.css",
  "/templates/shared/card-v3.css",
  "/templates/shared/card-v4.css",
  "/templates/shared/card-v5.css",
  "/templates/shared/card-v6.css",
  "/templates/shared/card-v7.css",
  "/templates/shared/card-v8.css",
  "/templates/shared/card-v9.css",
  "/templates/shared/card-v10.css",
  "/templates/shared/card-v11.css",
] as const;

let catalogCache: CardTemplateCatalog | null = null;
let sharedCssCache: string | null = null;

export async function loadCardCatalog(): Promise<CardTemplateCatalog> {
  if (catalogCache) return catalogCache;

  const res = await fetch(CATALOG_URL);
  if (!res.ok) {
    throw new Error(`Failed to load card catalog (${CATALOG_URL})`);
  }

  catalogCache = (await res.json()) as CardTemplateCatalog;
  return catalogCache;
}

export async function loadSharedCardCss(): Promise<string> {
  if (sharedCssCache) return sharedCssCache;

  const parts = await Promise.all(
    SHARED_CSS_FILES.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to load ${url}`);
      return res.text();
    })
  );

  sharedCssCache = parts.join("\n\n");
  return sharedCssCache;
}

export async function loadCardTemplateManifest(
  templateId: string
): Promise<CardTemplateManifest> {
  const res = await fetch(`/templates/cards/${templateId}/manifest.json`);
  if (!res.ok) {
    throw new Error(`Failed to load manifest for ${templateId}`);
  }
  return (await res.json()) as CardTemplateManifest;
}

export async function loadCardTemplateBundle(
  templateId: string
): Promise<CardTemplateBundle> {
  const manifest = await loadCardTemplateManifest(templateId);
  const base = `/templates/cards/${templateId}`;

  const [htmlRes, cssRes] = await Promise.all([
    fetch(`${base}/${manifest.files.html}`),
    fetch(`${base}/${manifest.files.css}`),
  ]);

  if (!htmlRes.ok || !cssRes.ok) {
    throw new Error(`Failed to load template files for ${templateId}`);
  }

  const [html, css] = await Promise.all([htmlRes.text(), cssRes.text()]);
  return { manifest, html, css };
}

export async function buildCardPreviewDocument(
  input: BuildCardPreviewInput
): Promise<CardPreviewDocument> {
  const bundle = await loadCardTemplateBundle(input.templateId);
  const sharedCss = await loadSharedCardCss();

  const slots =
    Object.keys(input.slots).length > 0
      ? input.slots
      : getSampleSlotsForCard(
          input.templateId,
          bundle.manifest.slots.required,
          bundle.manifest.slots.optional
        );

  const rendered = renderCardTemplate(bundle.manifest, bundle.html, slots);

  const html = `<div class="crd-preview-wrap" data-type="container">${rendered.html}</div>`;
  const css = `${sharedCss}\n\n${bundle.css}`;

  return {
    html,
    css,
    templateId: input.templateId,
    validation: rendered.validation,
  };
}

export function clearCardTemplateCaches(): void {
  catalogCache = null;
  sharedCssCache = null;
}
