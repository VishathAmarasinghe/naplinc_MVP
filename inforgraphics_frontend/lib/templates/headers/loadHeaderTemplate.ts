import type {
  BuildHeaderPreviewInput,
  HeaderTemplateBundle,
  HeaderTemplateCatalog,
  HeaderTemplateManifest,
  MergedArtboardDocument,
} from "./types";
import { mergeIntoArtboard } from "./mergeIntoArtboard";
import { renderHeaderTemplate } from "./renderHeaderTemplate";
import { getSampleSlotsForTemplate } from "./sampleSlots";

const CATALOG_URL = "/templates/headers/catalog.json";
const SHARED_CSS_FILES = [
  "/templates/shared/tokens.css",
  "/templates/shared/typography.css",
  "/templates/shared/emphasis.css",
  "/templates/shared/split-layouts.css",
  "/templates/shared/metrics.css",
  "/templates/shared/questions.css",
  "/templates/shared/creator.css",
  "/templates/shared/premium.css",
] as const;

let catalogCache: HeaderTemplateCatalog | null = null;
let sharedCssCache: string | null = null;

export async function loadHeaderCatalog(): Promise<HeaderTemplateCatalog> {
  if (catalogCache) return catalogCache;

  const res = await fetch(CATALOG_URL);
  if (!res.ok) {
    throw new Error(`Failed to load header catalog (${CATALOG_URL})`);
  }

  catalogCache = (await res.json()) as HeaderTemplateCatalog;
  return catalogCache;
}

export async function loadSharedHeaderCss(): Promise<string> {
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

export async function loadHeaderTemplateManifest(
  templateId: string
): Promise<HeaderTemplateManifest> {
  const res = await fetch(`/templates/headers/${templateId}/manifest.json`);
  if (!res.ok) {
    throw new Error(`Failed to load manifest for ${templateId}`);
  }
  return (await res.json()) as HeaderTemplateManifest;
}

export async function loadHeaderTemplateBundle(
  templateId: string
): Promise<HeaderTemplateBundle> {
  const manifest = await loadHeaderTemplateManifest(templateId);
  const base = `/templates/headers/${templateId}`;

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

export async function buildHeaderPreviewDocument(
  input: BuildHeaderPreviewInput
): Promise<MergedArtboardDocument & { templateId: string; validation: ReturnType<typeof renderHeaderTemplate>["validation"] }> {
  const bundle = await loadHeaderTemplateBundle(input.templateId);
  const sharedCss = await loadSharedHeaderCss();

  const slots =
    Object.keys(input.slots).length > 0
      ? input.slots
      : getSampleSlotsForTemplate(
          input.templateId,
          bundle.manifest.slots.required,
          bundle.manifest.slots.optional
        );

  const rendered = renderHeaderTemplate(bundle.manifest, bundle.html, slots);

  const merged = mergeIntoArtboard({
    headerHtml: rendered.html,
    templateCss: bundle.css,
    sharedCss,
    preset: input.preset,
  });

  return {
    ...merged,
    templateId: input.templateId,
    validation: rendered.validation,
  };
}

/** Clear in-memory caches (useful in dev hot reload). */
export function clearHeaderTemplateCaches(): void {
  catalogCache = null;
  sharedCssCache = null;
}
