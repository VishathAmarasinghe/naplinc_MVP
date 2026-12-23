import type {
  BuildFooterPreviewInput,
  FooterTemplateBundle,
  FooterTemplateCatalog,
  FooterTemplateManifest,
  MergedArtboardDocument,
} from "./types";
import { mergeIntoArtboard } from "./mergeIntoArtboard";
import { renderFooterTemplate } from "./renderFooterTemplate";
import { getSampleSlotsForTemplate } from "./sampleSlots";

const CATALOG_URL = "/templates/footers/catalog.json";
const SHARED_CSS_FILES = [
  "/templates/shared/tokens.css",
  "/templates/shared/footer-tokens.css",
  "/templates/shared/footer-base.css",
  "/templates/shared/footer-metrics.css",
  "/templates/shared/footer-premium.css",
] as const;

let catalogCache: FooterTemplateCatalog | null = null;
let sharedCssCache: string | null = null;

export async function loadFooterCatalog(): Promise<FooterTemplateCatalog> {
  if (catalogCache) return catalogCache;

  const res = await fetch(CATALOG_URL);
  if (!res.ok) {
    throw new Error(`Failed to load footer catalog (${CATALOG_URL})`);
  }

  catalogCache = (await res.json()) as FooterTemplateCatalog;
  return catalogCache;
}

export async function loadSharedFooterCss(): Promise<string> {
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

export async function loadFooterTemplateManifest(
  templateId: string
): Promise<FooterTemplateManifest> {
  const res = await fetch(`/templates/footers/${templateId}/manifest.json`);
  if (!res.ok) {
    throw new Error(`Failed to load manifest for ${templateId}`);
  }
  return (await res.json()) as FooterTemplateManifest;
}

export async function loadFooterTemplateBundle(
  templateId: string
): Promise<FooterTemplateBundle> {
  const manifest = await loadFooterTemplateManifest(templateId);
  const base = `/templates/footers/${templateId}`;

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

export async function buildFooterPreviewDocument(
  input: BuildFooterPreviewInput
): Promise<
  MergedArtboardDocument & {
    templateId: string;
    validation: ReturnType<typeof renderFooterTemplate>["validation"];
  }
> {
  const bundle = await loadFooterTemplateBundle(input.templateId);
  const sharedCss = await loadSharedFooterCss();

  const slots =
    Object.keys(input.slots).length > 0
      ? input.slots
      : getSampleSlotsForTemplate(
          input.templateId,
          bundle.manifest.slots.required,
          bundle.manifest.slots.optional
        );

  const rendered = renderFooterTemplate(bundle.manifest, bundle.html, slots);

  const merged = mergeIntoArtboard({
    footerHtml: rendered.html,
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

export function clearFooterTemplateCaches(): void {
  catalogCache = null;
  sharedCssCache = null;
}
